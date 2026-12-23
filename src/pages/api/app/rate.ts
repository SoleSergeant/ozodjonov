import type { APIRoute } from 'astro';
import { json, redis, redisEnabled } from '../../../lib/server';
import { dollarRate } from '../../../lib/rate';
import { signedIn } from '../../../lib/vault';

// Today's dollar rate for the private app. See src/lib/rate.ts.
export const prerender = false;

/** GET /api/app/rate  ->  { rate, date } */
export const GET: APIRoute = async ({ request }) => {
  try {
    if (!redisEnabled) throw new Error('no database');
    if (!(await signedIn(redis, request.headers.get('authorization')))) return json({ error: 'signed out' }, 401);
    const rate = await dollarRate(redis);
    return rate ? json(rate) : json({ error: 'The dollar rate can’t be reached.' }, 503);
  } catch {
    return json({ error: 'The dollar rate can’t be reached.' }, 503);
  }
};
