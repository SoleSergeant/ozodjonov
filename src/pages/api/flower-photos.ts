import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { ipOf, json, rateLimited, redis, redisEnabled } from '../../lib/server';

export const prerender = false;
const index = 'flowers:photos';
const ttl = 30 * 86400;
const unavailable = () => json({ error: 'Photo inbox unavailable. Please try again later.' }, 503);
const invalid = () => json({ error: 'Choose a different picture and try again.' }, 400);

// This inbox is private even when the repository is public. Never include
// submitted data in Keystatic's file-backed content or in static builds.
async function owner(token?: string) {
  if (!token) return false;
  const res = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'ozodjonov-photo-inbox' },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  return res.ok && (await res.json()).id === 155448668;
}

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  if (request.headers.get('origin') !== url.origin || request.headers.get('x-share-photo') !== 'yes')
    return json({ error: 'Please confirm sharing.' }, 403);
  const length = Number(request.headers.get('content-length'));
  if (request.headers.get('content-type') !== 'image/jpeg' || !length || length > 900000) return invalid();
  if (!redisEnabled) return unavailable();
  try {
    if (await rateLimited('flowers', ipOf(request, clientAddress), 6, 3600) ||
        await rateLimited('flowers-total', 'all', 40, 86400))
      return json({ error: 'Too many submissions. Try again later.' }, 429);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== length || bytes[0] !== 255 || bytes[1] !== 216) return invalid();
    const photo = await sharp(bytes, { limitInputPixels: 2_000_000 })
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer().catch(() => null);
    if (!photo) return invalid();
    const id = crypto.randomUUID();
    const now = Date.now();
    await redis([
      ['SET', index + ':' + id, photo.toString('base64'), 'EX', ttl],
      ['ZREMRANGEBYSCORE', index, '-inf', now - ttl * 1000],
      ['ZADD', index, now, id],
      ['EXPIRE', index, ttl],
    ]);
    return json({ saved: true }, 201);
  } catch { return unavailable(); }
};

export const GET: APIRoute = async ({ cookies, url }) => {
  try {
    if (!await owner(cookies.get('keystatic-gh-access-token')?.value)) return json({}, 403);
    if (!redisEnabled) return unavailable();
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
    const [list] = await redis([
      ['ZREVRANGEBYSCORE', index, '+inf', Date.now() - ttl * 1000, 'WITHSCORES', 'LIMIT', offset, 5],
    ]) as string[][];
    const ids = list.filter((_, i) => i % 2 === 0).slice(0, 4);
    const photos = ids.length ? await redis(ids.map(id => ['GET', index + ':' + id])) : [];
    return json({ more: list.length > 8, photos: ids.map((id, i) =>
      ({ id, at: Number(list[i * 2 + 1]), image: photos[i] })).filter(item => item.image) });
  } catch { return unavailable(); }
};

export const DELETE: APIRoute = async ({ cookies, request, url }) => {
  try {
    if (request.headers.get('origin') !== url.origin ||
        !await owner(cookies.get('keystatic-gh-access-token')?.value)) return json({}, 403);
    const id = url.searchParams.get('id') || '';
    if (!/^[a-f0-9-]{36}$/.test(id)) return invalid();
    await redis([['DEL', index + ':' + id], ['ZREM', index, id]]);
    return json({ deleted: true });
  } catch { return unavailable(); }
};
