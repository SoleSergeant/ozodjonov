import type { APIRoute } from 'astro';
import { ipOf, json, rateLimited, redis, redisEnabled } from '../../lib/server';
import { addWish, cleanWish, sewnWishes } from '../../lib/wishes';
import { tellOwner } from '../../lib/notify';

// The wishes on the New Year cloth (/new-year).
export const prerender = false;

/** GET  ->  { wishes }, only the approved ones, in the order they were approved. */
export const GET: APIRoute = async () => {
  if (!redisEnabled) return json({ wishes: [] });
  try {
    const wishes = (await sewnWishes(redis)).map(({ id, name, wish, motif, drawing }) => ({ id, name, wish, motif, drawing }));
    return json({ wishes }, 200, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300' });
  } catch {
    return json({ error: 'The cloth can’t be reached.' }, 503);
  }
};

/** POST { name, wish, motif, drawing? }  ->  { id }, saved to wait for approval. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!redisEnabled) return json({ error: 'The cloth can’t take wishes right now. Try again later.' }, 503);
  const body = await request.json().catch(() => null);
  // A field people never see. Bots fill it in; pretend it worked.
  if (body?.website) return json({ id: '' });
  const wish = cleanWish(body);
  if ('error' in wish) return json(wish, 400);
  try {
    // A whole family may write from one address on New Year's Eve, so this is generous.
    if (await rateLimited('wishes', ipOf(request, clientAddress), 12, 3600)) return json({ error: 'That’s a lot of wishes from one place. Try again in an hour.' }, 429);
    const id = await addWish(redis, wish);
    if (!id) return json({ error: 'So many wishes are waiting that there is no room. Try again tomorrow.' }, 503);
    await tellOwner(redis);
    return json({ id });
  } catch {
    return json({ error: 'Your wish wasn’t saved. Try again in a moment.' }, 503);
  }
};
