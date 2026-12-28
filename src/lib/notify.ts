// Tells the owner's devices that a wish is waiting. A notification never carries the wish itself:
// it only says that there is one, so no visitor's words pass through Google, Apple or Mozilla.
//   push:key       the site's own signing key (VAPID), made the first time it's needed
//   push:devices   hash: address -> 1, the browsers that asked to be told
//   phone:<hash>   an Android app that may ask how many wishes wait, and nothing else
// Kept free of imports so tests/ can run it directly.
import type { Redis } from './vault.ts';

const SITE = 'https://www.ozodjonov.com';
const PHONE_SECONDS = 60 * 60 * 24 * 400;
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

const b64url = (b: ArrayBuffer | Uint8Array | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function signingKey(redis: Redis): Promise<JsonWebKey> {
  const [saved] = await redis([['GET', 'push:key']]);
  if (saved) return JSON.parse(String(saved));
  const pair = (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
  // Two requests at once must end up with the same key.
  const [, kept] = await redis([['SET', 'push:key', jwk, 'NX'], ['GET', 'push:key']]);
  return JSON.parse(String(kept));
}
/** What a browser needs to subscribe. */
export async function publicKey(redis: Redis): Promise<string> {
  const { x, y } = await signingKey(redis);
  return b64url(Uint8Array.of(4, ...raw(x!), ...raw(y!)));
}

// Browsers only ever hand out addresses at these companies; nothing else may be called from here.
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export function goodDevice(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000 || !URL.canParse(v)) return false;
  const u = new URL(v);
  return u.protocol === 'https:' && !u.port && PUSH_HOST.test(u.hostname);
}
export const addDevice = (redis: Redis, address: string) => redis([['HSET', 'push:devices', address, 1]]);
export const removeDevice = (redis: Redis, address: string) => redis([['HDEL', 'push:devices', address]]);

/** Wakes every device that asked. Never throws: the wish is already saved. */
export async function tellOwner(redis: Redis, http: typeof fetch = fetch): Promise<number> {
  try {
    const [flat] = (await redis([['HKEYS', 'push:devices']])) as string[][];
    if (!flat?.length) return 0;
    const jwk = await signingKey(redis);
    const key = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']);
    const k = await publicKey(redis);
    const sent = await Promise.all(flat.map(async (address) => {
      try {
        const body = `${b64url('{"typ":"JWT","alg":"ES256"}')}.${b64url(JSON.stringify({ aud: new URL(address).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE }))}`;
        const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body));
        const res = await http(address, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
          headers: { Authorization: `vapid t=${body}.${b64url(signature)}, k=${k}`, TTL: String(3 * 86400), Urgency: 'high', Topic: 'wish' },
        });
        // The browser was removed or stopped listening.
        if (res.status === 404 || res.status === 410) await removeDevice(redis, address);
        return res.ok;
      } catch {
        return false;
      }
    }));
    return sent.filter(Boolean).length;
  } catch {
    return 0;
  }
}

// ---- the Android app, which has no push: it asks now and then

const sha = async (t: string) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export async function newPhone(redis: Redis): Promise<string> {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  await redis([['SET', `phone:${await sha(token)}`, 1, 'EX', PHONE_SECONDS]]);
  return token;
}
export async function knownPhone(redis: Redis, header: string | null): Promise<boolean> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(header ?? '')?.[1];
  if (!token) return false;
  const [known] = await redis([['EXPIRE', `phone:${await sha(token)}`, PHONE_SECONDS]]);
  return Number(known) === 1;
}
