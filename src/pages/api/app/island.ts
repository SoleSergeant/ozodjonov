import type { APIRoute } from 'astro';
import { json, redis, redisEnabled } from '../../../lib/server';
import { passCookies } from '../../../lib/island-pass';
import { signedIn } from '../../../lib/vault';

// Lets the unlocked app show /island without its password. See src/lib/island-pass.ts.
export const prerender = false;

/** POST {} gives this browser the pass; POST { close: true } takes it away. */
export const POST: APIRoute = async ({ request, url }) => {
  if (request.headers.get('origin') !== url.origin) return json({}, 403);
  const body = await request.json().catch(() => null);
  const answer = (token: string | null) => {
    const res = json({ done: true });
    for (const c of passCookies(token, url.protocol === 'https:')) res.headers.append('Set-Cookie', c);
    return res;
  };
  if (body?.close) return answer(null);
  try {
    if (!redisEnabled) throw new Error('no database');
    const header = request.headers.get('authorization');
    if (!(await signedIn(redis, header))) return json({ error: 'signed out' }, 401);
    return answer(header!.slice('Bearer '.length));
  } catch {
    return json({ error: 'The island can’t be reached. Try again in a moment.' }, 503);
  }
};
