// The private app's storage in Upstash Redis. Everything the owner writes is encrypted in the
// browser first (src/app/vault/crypto.ts), so nothing here can be read on the server:
//   money:vault         JSON: how to unlock (salt, wrapped keys, hashes of the two proofs)
//   money:token:<hash>  a signed-in device; the value is the vault's epoch
//   money:records       hash: id -> "<seq>:<encrypted record>"
//   money:order         sorted set of ids by seq, so a device can ask "what changed since?"
//   money:seq           the last seq given out
// Kept free of imports so tests/ can run it directly.

export type Redis = (commands: (string | number)[][]) => Promise<unknown[]>;
type Keys = { salt: string; rounds: number; auth: string; wrapped: string };
type Vault = Keys & { recoveryAuth: string; recoveryWrapped: string; epoch: string };
export type Proof = { auth?: unknown; recoveryAuth?: unknown };

const TOKEN_SECONDS = 60 * 60 * 24 * 90;
export const MAX_BOX = 400_000; // characters; a very long blog draft
export const MAX_PUSH = 100;
const MAX_RECORDS = 50_000;
const PAGE = 500;

const b64 = (v: unknown, min: number, max: number): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
export const RECORD_ID = /^[a-z0-9-]{1,80}$/;

async function sha(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

const read = async (redis: Redis): Promise<Vault | null> => {
  const [text] = await redis([['GET', 'money:vault']]);
  return text ? JSON.parse(text as string) : null;
};

export async function vaultInfo(redis: Redis) {
  const v = await read(redis);
  return v ? { exists: true, salt: v.salt, rounds: v.rounds } : { exists: false };
}

const goodKeys = (k: any): k is Keys =>
  !!k && b64(k.salt, 24, 24) && Number.isInteger(k.rounds) && k.rounds >= 600_000 && k.rounds <= 10_000_000 && b64(k.auth, 44, 44) && b64(k.wrapped, 80, 80);

async function newToken(redis: Redis, epoch: string) {
  const token = randomHex();
  await redis([['SET', `money:token:${await sha(token)}`, epoch, 'EX', TOKEN_SECONDS]]);
  return token;
}

/** The first set-up. The caller has already checked that this is the owner. */
export async function createVault(redis: Redis, body: any): Promise<{ token: string } | 'bad' | 'exists'> {
  if (!goodKeys(body) || !b64((body as any).recoveryAuth, 44, 44) || !b64((body as any).recoveryWrapped, 80, 80)) return 'bad';
  const b = body as any;
  const vault: Vault = {
    salt: b.salt, rounds: b.rounds, auth: await sha(b.auth), wrapped: b.wrapped,
    recoveryAuth: await sha(b.recoveryAuth), recoveryWrapped: b.recoveryWrapped, epoch: randomHex(),
  };
  const [done] = await redis([['SET', 'money:vault', JSON.stringify(vault), 'NX']]);
  return done ? { token: await newToken(redis, vault.epoch) } : 'exists';
}

async function proven(redis: Redis, proof: Proof) {
  const v = await read(redis);
  if (!v) return null;
  if (b64(proof.auth, 44, 44) && (await sha(proof.auth)) === v.auth) return { v, wrapped: v.wrapped };
  if (b64(proof.recoveryAuth, 44, 44) && (await sha(proof.recoveryAuth)) === v.recoveryAuth) return { v, wrapped: v.recoveryWrapped };
  return null;
}

/** Signs a device in: its token, and the data key wrapped for the secret it used. */
export async function openVault(redis: Redis, proof: Proof) {
  const ok = await proven(redis, proof);
  return ok && { token: await newToken(redis, ok.v.epoch), wrapped: ok.wrapped };
}

/** Sets a new password and signs every other device out. */
export async function resetPassword(redis: Redis, proof: Proof, next: unknown): Promise<{ token: string } | 'bad' | null> {
  if (!goodKeys(next)) return 'bad';
  const ok = await proven(redis, proof);
  if (!ok) return null;
  const vault: Vault = { ...ok.v, salt: next.salt, rounds: next.rounds, auth: await sha(next.auth), wrapped: next.wrapped, epoch: randomHex() };
  await redis([['SET', 'money:vault', JSON.stringify(vault), 'XX']]);
  return { token: await newToken(redis, vault.epoch) };
}

export async function signedIn(redis: Redis, header: string | null): Promise<boolean> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(header ?? '')?.[1];
  if (!token) return false;
  const key = `money:token:${await sha(token)}`;
  const [epoch, vault] = await redis([['GET', key], ['GET', 'money:vault'], ['EXPIRE', key, TOKEN_SECONDS]]);
  return !!epoch && !!vault && JSON.parse(vault as string).epoch === epoch;
}

export const signOut = async (redis: Redis, header: string | null) => {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(header ?? '')?.[1];
  if (token) await redis([['DEL', `money:token:${await sha(token)}`]]);
};

export type Row = { id: string; seq: number; box: string };

/** What changed after `since`, oldest first. Ask again from `next` while `more` is true. */
export async function pull(redis: Redis, since: number): Promise<{ rows: Row[]; next: number; more: boolean }> {
  const [flat] = (await redis([['ZRANGEBYSCORE', 'money:order', `(${since}`, '+inf', 'WITHSCORES', 'LIMIT', 0, PAGE]])) as (string | number)[][];
  const ids = flat.filter((_, i) => i % 2 === 0).map(String);
  if (!ids.length) return { rows: [], next: since, more: false };
  const [values] = (await redis([['HMGET', 'money:records', ...ids]])) as (string | null)[][];
  const rows = ids.flatMap((id, i) => {
    const cut = values[i]?.indexOf(':') ?? -1;
    return cut > 0 ? [{ id, seq: Number(values[i]!.slice(0, cut)), box: values[i]!.slice(cut + 1) }] : [];
  });
  return { rows, next: Number(flat.at(-1)), more: ids.length === PAGE };
}

// Saves a record only if the device had seen its latest version. One script, so nothing slips in between.
const PUSH = `
local old = redis.call('HGET', KEYS[1], ARGV[1])
local seen = old and string.match(old, '^(%d+):') or '0'
if seen ~= ARGV[2] then return 0 end
if not old and redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[4]) then return -1 end
local seq = redis.call('INCR', KEYS[3])
redis.call('HSET', KEYS[1], ARGV[1], seq .. ':' .. ARGV[3])
redis.call('ZADD', KEYS[2], seq, ARGV[1])
return seq`;

/** For each record: its new seq, 0 when another device changed it first, or -1 when storage is full. */
export async function push(redis: Redis, rows: unknown): Promise<number[] | 'bad'> {
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_PUSH) return 'bad';
  for (const r of rows) if (!r || !RECORD_ID.test(r.id) || !Number.isInteger(r.seq) || r.seq < 0 || !b64(r.box, 40, MAX_BOX)) return 'bad';
  const results = await redis(rows.map((r) => ['EVAL', PUSH, 3, 'money:records', 'money:order', 'money:seq', r.id, r.seq, r.box, MAX_RECORDS]));
  return results.map(Number);
}
