// Everything that is encrypted or unlocked, using the browser's own WebCrypto.
//
//   password      -> PBKDF2 -> HKDF -> `auth` (proves the password to the server) and a wrapping key
//   recovery code -> HKDF           -> the same pair, for a second copy
//   data key      random, encrypts every record; the server only holds it wrapped
//
// The server never receives the password, the recovery code, a wrapping key or the data key.

export const ROUNDS = 600_000;
const utf8 = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;

export const toB64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
export const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));

export type Secret = { auth: string; key: CryptoKey };

async function split(ikm: Bytes, label: string): Promise<Secret> {
  const base = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: utf8.encode(`${label} ${info}`) });
  const auth = await crypto.subtle.deriveBits(params('auth'), base, 256);
  const key = await crypto.subtle.deriveKey(params('wrap'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { auth: toB64(new Uint8Array(auth)), key };
}

export const newSalt = () => toB64(random(16));

export async function fromPassword(password: string, salt: string, rounds = ROUNDS): Promise<Secret> {
  const base = await crypto.subtle.importKey('raw', utf8.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: rounds }, base, 256);
  return split(new Uint8Array(bits), 'password');
}

// 32 letters and digits, without the ones that look alike (0 O 1 I).
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRecoveryCode() {
  const letters = Array.from(random(32), (b) => LETTERS[b % 32]).join(''); // 160 bits
  return letters.replace(/(.{4})(?=.)/g, '$1-');
}
export async function fromRecoveryCode(code: string): Promise<Secret> {
  return split(utf8.encode(code.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'recovery');
}

const seal = async (key: CryptoKey, data: Bytes, name: string) => {
  const iv = random(12);
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(name) }, key, data));
  const out = new Uint8Array(12 + box.length);
  out.set(iv);
  out.set(box, 12);
  return toB64(out);
};
const unseal = async (key: CryptoKey, box: string, name: string) => {
  const b = fromB64(box);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: utf8.encode(name) }, key, b.subarray(12)));
};

/** A new data key, wrapped for each secret. */
export async function newDataKey(...secrets: Secret[]) {
  const raw = random(32);
  const wrapped = await Promise.all(secrets.map((s) => seal(s.key, raw, 'data key')));
  return { key: await dataKey(raw), wrapped };
}
const dataKey = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
/** Throws when the secret is wrong. */
export const unwrap = async (secret: Secret, wrapped: string) => dataKey(await unseal(secret.key, wrapped, 'data key'));
export const rewrap = async (from: Secret, wrapped: string, to: Secret) => seal(to.key, await unseal(from.key, wrapped, 'data key'), 'data key');

/** A record, tied to its id so that the server can't swap two of them. */
export const encrypt = (key: CryptoKey, id: string, doc: unknown) => seal(key, utf8.encode(JSON.stringify(doc)), `record ${id}`);
export const decrypt = async <T>(key: CryptoKey, id: string, box: string): Promise<T> =>
  JSON.parse(new TextDecoder().decode(await unseal(key, box, `record ${id}`)));
