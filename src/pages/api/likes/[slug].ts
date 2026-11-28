import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getLikes, toggleLike } from '../../../lib/likes';
import { ipOf, json, rateLimited, readerId, redisEnabled } from '../../../lib/server';

// Runs on the server (Vercel), not at build time.
export const prerender = false;

// Only real, published posts can be liked.
async function isPost(slug: string | undefined) {
  if (!slug || !/^[a-z0-9-]{1,100}$/.test(slug)) return false;
  const posts = await getCollection('blog', ({ data }) => !data.draft || import.meta.env.DEV);
  return posts.some((p) => p.id === slug);
}

export const GET: APIRoute = async ({ params, cookies }) => {
  if (!redisEnabled) return json({ error: 'Likes are not set up yet.' }, 503);
  if (!(await isPost(params.slug))) return json({ error: 'Not found' }, 404);
  try {
    return json(await getLikes(params.slug!, await readerId(cookies)));
  } catch {
    return json({ error: 'Could not load likes.' }, 502);
  }
};

export const POST: APIRoute = async ({ params, request, clientAddress, cookies }) => {
  if (!redisEnabled) return json({ error: 'Likes are not set up yet.' }, 503);
  if (!(await isPost(params.slug))) return json({ error: 'Not found' }, 404);
  try {
    const ip = ipOf(request, clientAddress);
    // At most 20 like clicks per minute from one IP, to stop scripted spam.
    if (await rateLimited('likes', ip, 20, 60)) {
      return json({ error: 'Too many likes. Try again in a minute.' }, 429);
    }
    // A fresh cookie makes a fresh reader, so also cap new likes per post per IP per day
    // (a few, for people sharing a network); otherwise a script could pile up likes.
    const result = await toggleLike(params.slug!, await readerId(cookies), async () => {
      return !(await rateLimited(`likecap:${params.slug}`, ip, 5, 60 * 60 * 24));
    });
    if (!result) return json({ error: 'This post has had a lot of likes from your network today.' }, 429);
    return json(result);
  } catch {
    return json({ error: 'Could not save your like.' }, 502);
  }
};
