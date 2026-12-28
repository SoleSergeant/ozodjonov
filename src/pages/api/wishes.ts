import type { APIRoute } from 'astro';
import { ipOf, json, rateLimited, redis, redisEnabled } from '../../lib/server';
import { addWish, cleanWish, clothNow, shown } from '../../lib/wishes';
import type { Place } from '../../lib/places';
import { tellOwner } from '../../lib/notify';

// The wishes on the New Year cloth (/new-year).
export const prerender = false;
const spots = (all: Place[]) => all.map(({ x, y, size }) => (size ? [x, y, size] : [x, y]));

/** GET  ->  { wishes, held }: the approved ones, without their messages, in the order they were approved, and the places where others wait (nothing else about those). */
export const GET: APIRoute = async () => {
  if (!redisEnabled) return json({ wishes: [], held: [] });
  try {
    const { sewn, pending } = await clothNow(redis);
    return json({ wishes: sewn.map(shown), held: spots(pending) }, 200, { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30' });
  } catch {
    return json({ error: 'The cloth can’t be reached.' }, 503);
  }
};

/** POST { name, wish, motif, drawing?, x?, y?, size? }  ->  { id, x, y }, saved to wait for approval; or 409 with every place that is taken now. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!redisEnabled) return json({ error: 'The cloth can’t take wishes right now. Try again later.' }, 503);
  const body = await request.json().catch(() => null);
  // A field people never see. Bots fill it in; pretend it worked.
  if (body?.website) return json({ id: '' });
  const wish = cleanWish(body);
  if ('error' in wish) return json(wish, 400);
  try {
    // A whole family may write from one address on New Year's Eve, so this is generous.
    if (await rateLimited('wishes', ipOf(request, clientAddress), 30, 3600)) return json({ error: 'That’s a lot of wishes from one place. Try again in an hour.' }, 429);
    const added = await addWish(redis, wish);
    if (added === 'taken') {
      const { sewn, pending } = await clothNow(redis);
      return json({ error: 'Someone just took that place.', taken: spots([...sewn, ...pending]) }, 409);
    }
    if (added === 'full') return json({ error: 'So many wishes are waiting that there is no room. Try again tomorrow.' }, 503);
    await tellOwner(redis);
    return json(added);
  } catch {
    return json({ error: 'Your wish wasn’t saved. Try again in a moment.' }, 503);
  }
};
