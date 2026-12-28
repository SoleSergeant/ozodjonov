import type { APIRoute, AstroCookies } from 'astro';
import { getCollection } from 'astro:content';
import { env, json, redis, redisEnabled } from '../../../lib/server';
import { signedIn } from '../../../lib/vault';
import { addFilm, addPost, cleanFilm, cleanPost, PublishError } from '../../../lib/publish';
import { deleteSuggestion, inDiary, listSuggestions, searchFilms, tmdbEnabled } from '../../../lib/suggestions';
import { pendingWishes, sewnWishes } from '../../../lib/wishes';
import { posterUrl } from '../../../lib/films.js';
import { allEntries } from '../../../data/movies.js';

// The Website part of the private app: movies, suggestions and blog posts.
export const prerender = false;

// Saving needs a GitHub sign-in: GITHUB_TOKEN from Vercel, or the one Keystatic leaves in this browser.
const githubToken = (cookies: AstroCookies) => env('GITHUB_TOKEN') || cookies.get('keystatic-gh-access-token')?.value;

const handle = (work: (c: Parameters<APIRoute>[0]) => Promise<Response>): APIRoute => async (c) => {
  try {
    if (!redisEnabled) throw new Error('no database');
    if (!(await signedIn(redis, c.request.headers.get('authorization')))) return json({ error: 'signed out' }, 401);
    return await work(c);
  } catch (e) {
    if (e instanceof PublishError) return json({ error: e.message }, 409);
    return json({ error: 'That can’t be reached. Try again in a moment.' }, 503);
  }
};

/** GET ?q=dune  ->  matching films.  GET  ->  everything the Website screens show. */
export const GET = handle(async ({ url, cookies }) => {
  const q = url.searchParams.get('q')?.trim().slice(0, 80);
  if (q) {
    const results = tmdbEnabled ? await searchFilms(q) : [];
    return json({ results: results.map((r) => ({ ...r, seen: inDiary(r.title, r.year) })) });
  }
  const [suggestions, posts, pending, sewn] = await Promise.all([listSuggestions(), getCollection('blog'), pendingWishes(redis), sewnWishes(redis)]);
  const films = (allEntries as any[]).filter((f) => f.watched).sort((a, b) => b.watched.localeCompare(a.watched)).slice(0, 12)
    .map((f) => ({ title: f.title, watched: f.watched, rating: f.rating ?? 0, poster: posterUrl(f) }));
  return json({
    films, suggestions, wishes: { pending, sewn: sewn.reverse() }, canPublish: Boolean(githubToken(cookies)),
    posts: posts.sort((a, b) => +b.data.date - +a.data.date).map((p) => ({ slug: p.id, title: p.data.title, date: p.data.date.toISOString().slice(0, 10), draft: p.data.draft })),
  });
});

const SUGGESTION = /^(movie|tv|text)-[a-z0-9-]{1,60}$/;

/** POST { action: 'film' | 'post' | 'delete-suggestion', ... } */
export const POST = handle(async ({ request, cookies }) => {
  const body = await request.json().catch(() => null);
  const suggestion = typeof body?.suggestion === 'string' && SUGGESTION.test(body.suggestion) ? body.suggestion : null;
  if (body?.action === 'delete-suggestion') {
    if (!suggestion) return json({}, 400);
    await deleteSuggestion(suggestion);
    return json({ done: true });
  }
  const token = githubToken(cookies);
  if (!token) return json({ error: 'Sign in to the website admin on this device first, then try again.' }, 409);
  if (body?.action === 'film') {
    const film = cleanFilm(body.film);
    if (!film) return json({ error: 'Check the title and the date.' }, 400);
    const result = await addFilm(token, film);
    if (suggestion) await deleteSuggestion(suggestion).catch(() => {}); // the film is saved either way
    return json({ result });
  }
  if (body?.action === 'post') {
    const post = cleanPost(body.post);
    return post ? json({ slug: await addPost(token, post) }) : json({ error: 'A post needs a title, a date and some text.' }, 400);
  }
  return json({}, 400);
});
