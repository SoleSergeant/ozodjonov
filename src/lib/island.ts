// "My 2027", the private island at /island, stored in Upstash Redis:
//   island:2027:<month>      hash: "2027-03-14" -> JSON of that day (one hash a month)
//   island:2027:seed         JSON of the line planted at the summit
//   island:2027:photo:<id>   the photo, base64 WebP
//   island:2027:photos       hash: photo id -> stored size, to know how much space is used
// Everything here needs a password, photos included: ISLAND_PASSWORD in Vercel, or
// SUGGESTIONS_PASSWORD while that isn't set. The unlocked private app opens it too (island-pass.ts).
import { hasPass } from './island-pass';
import { askPassword, env, json, redis, redisEnabled } from './server';

const KEY = 'island:2027';
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
// Likes, suggestions and the guestbook share this database (256 MB on the free plan),
// so the photos stop well before it is full.
export const MAX_BYTES = 150 * 1024 * 1024;
const MAX_FILES = 3000;
export const PHOTO_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A response to send instead when the visitor may not go on, or null when it's the owner. */
export async function guard(request: Request, url: URL, clientAddress: string): Promise<Response | null> {
  const headers = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };
  // Only on www (and localhost), not on the blog., movie. or cv. subdomains.
  if (/^(blog|movie|cv)\./.test(url.hostname)) return new Response('Not found', { status: 404, headers });
  const password = env('ISLAND_PASSWORD') || env('SUGGESTIONS_PASSWORD');
  if (!password) return new Response('Set ISLAND_PASSWORD in Vercel and redeploy to open this page.', { status: 503, headers });
  // The private app at /app shows the island too, with its own sign-in instead of this password.
  const fromApp = redisEnabled && (await hasPass(redis, request.headers.get('cookie')).catch(() => false));
  const blocked = fromApp ? null : await askPassword(request, clientAddress, password, 'My 2027');
  if (blocked) return blocked;
  // The browser resends the password on its own, so only accept changes made from this site's own page.
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('origin') !== url.origin) {
    return new Response('Forbidden', { status: 403, headers });
  }
  return null;
}

/** guard(), plus a plain answer when the database is missing. */
export const guardApi = async (request: Request, url: URL, clientAddress: string) =>
  (await guard(request, url, clientAddress)) ?? (redisEnabled ? null : json({ error: 'The database isn’t connected.' }, 503));

export function isDay(id: string) {
  const at = new Date(`${id}T00:00:00Z`);
  return /^2027-\d\d-\d\d$/.test(id) && !Number.isNaN(+at) && at.toISOString().slice(0, 10) === id;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Keeps only the fields a day has. Returns null when there is nothing worth saving. */
export function cleanDoc(id: string, body: Record<string, unknown>) {
  const line = text(body.line, 400);
  const at = new Date().toISOString();
  if (id === 'seed') return line ? { line, at } : null;
  const photos = (Array.isArray(body.photos) ? body.photos : [])
    .filter((p) => p && PHOTO_ID.test(p.id) && typeof p.thumb === 'string' && p.thumb.length < 20000 && /^data:image\/jpeg;base64,[\w+/=]+$/.test(p.thumb))
    .slice(0, 8)
    .map((p) => ({ id: p.id as string, thumb: p.thumb as string }));
  if (!line && !photos.length) return null;
  const kind = ['win', 'moment', 'mood'].includes(body.kind as string) ? (body.kind as string) : 'moment';
  const mood = kind === 'mood' && /^[a-z]{1,20}$/.test(String(body.mood)) ? { mood: String(body.mood) } : {};
  return { line, kind, at, ...mood, ...(photos.length ? { photos } : {}) };
}

export async function loadDocs() {
  // One request a month keeps each answer small, even in a year full of photos.
  const [seed, ...months] = await Promise.all([
    redis([['GET', `${KEY}:seed`]]),
    ...MONTHS.map((m) => redis([['HGETALL', `${KEY}:${m}`]])),
  ]);
  const docs: Record<string, unknown> = {};
  if (seed[0]) docs.seed = JSON.parse(seed[0] as string);
  for (const [flat] of months as string[][][]) {
    for (let i = 0; i < (flat ?? []).length; i += 2) docs[flat[i]] = JSON.parse(flat[i + 1]);
  }
  return docs;
}

export const saveDoc = (id: string, doc: object) =>
  redis([id === 'seed' ? ['SET', `${KEY}:seed`, JSON.stringify(doc)] : ['HSET', `${KEY}:${id.slice(5, 7)}`, id, JSON.stringify(doc)]]);

export const removeDoc = (id: string) => redis([id === 'seed' ? ['DEL', `${KEY}:seed`] : ['HDEL', `${KEY}:${id.slice(5, 7)}`, id]]);

export async function usage() {
  const [sizes] = (await redis([['HVALS', `${KEY}:photos`]])) as string[][];
  return { bytes: sizes.reduce((n, s) => n + Number(s), 0), maxBytes: MAX_BYTES, files: sizes.length, maxFiles: MAX_FILES };
}

export async function savePhoto(image: string) {
  const id = crypto.randomUUID();
  await redis([['SET', `${KEY}:photo:${id}`, image], ['HSET', `${KEY}:photos`, id, image.length]]);
  return id;
}

export const loadPhoto = async (id: string) => (await redis([['GET', `${KEY}:photo:${id}`]]))[0] as string | null;

export const removePhoto = (id: string) => redis([['DEL', `${KEY}:photo:${id}`], ['HDEL', `${KEY}:photos`, id]]);
