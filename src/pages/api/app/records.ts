import type { APIRoute } from 'astro';
import { json, redis, redisEnabled } from '../../../lib/server';
import { pull, push, signedIn } from '../../../lib/vault';

// The private app's encrypted records. The server can't read them. See src/lib/vault.ts.
export const prerender = false;

const handle = (work: (request: Request, url: URL) => Promise<Response>): APIRoute => async ({ request, url }) => {
  try {
    if (!redisEnabled) throw new Error('no database');
    if (!(await signedIn(redis, request.headers.get('authorization')))) return json({ error: 'signed out' }, 401);
    return await work(request, url);
  } catch {
    return json({ error: 'The database can’t be reached.' }, 503);
  }
};

/** GET /api/app/records?since=12  ->  { rows, next, more } */
export const GET = handle(async (_, url) => {
  const since = Number(url.searchParams.get('since') ?? 0);
  return Number.isInteger(since) && since >= 0 ? json(await pull(redis, since)) : json({}, 400);
});

/** POST { rows: [{ id, seq, box }] }  ->  { seqs } */
export const POST = handle(async (request) => {
  const body = await request.json().catch(() => null);
  const seqs = await push(redis, body?.rows);
  return seqs === 'bad' ? json({}, 400) : json({ seqs });
});
