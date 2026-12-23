import type { APIRoute } from 'astro';
import { json, redisEnabled } from '../../lib/server';
import { isOwner } from '../../lib/owner';
import { approveEntry, deleteEntry, listEntries } from '../../lib/guestbook';
import { deleteSuggestion, listSuggestions } from '../../lib/suggestions';

// The guestbook and film suggestions, for the owner only. Shown inside /keystatic by
// src/components/Inbox.tsx. Visitors' words stay in the database, never in GitHub.
export const prerender = false;

const unavailable = () => json({ error: 'The inbox can’t be reached. Try again in a moment.' }, 503);
const token = (cookies: Parameters<APIRoute>[0]['cookies']) => cookies.get('keystatic-gh-access-token')?.value;

/** GET /api/inbox?box=guestbook|suggestions */
export const GET: APIRoute = async ({ cookies, url }) => {
  try {
    if (!(await isOwner(token(cookies)))) return json({}, 403);
    if (!redisEnabled) return unavailable();
    if (url.searchParams.get('box') === 'guestbook') {
      const [pending, approved] = await Promise.all([listEntries('pending'), listEntries('approved')]);
      return json({ pending, approved });
    }
    if (url.searchParams.get('box') === 'suggestions') return json({ suggestions: await listSuggestions() });
    return json({}, 400);
  } catch {
    return unavailable();
  }
};

/** POST /api/inbox  { box, action, id } */
export const POST: APIRoute = async ({ cookies, request, url }) => {
  try {
    // Only accept changes made from this site, never a form on another one.
    if (request.headers.get('origin') !== url.origin || !(await isOwner(token(cookies)))) return json({}, 403);
    if (!redisEnabled) return unavailable();
    const { box, action, id } = await request.json().catch(() => ({}));
    if (typeof id !== 'string') return json({}, 400);
    if (box === 'guestbook' && /^[0-9a-f-]{12}$/.test(id)) {
      if (action === 'approve') await approveEntry(id);
      else if (action === 'delete') await deleteEntry(id);
      else return json({}, 400);
    } else if (box === 'suggestions' && action === 'delete' && /^(movie|tv|text)-[a-z0-9-]{1,60}$/.test(id)) {
      await deleteSuggestion(id);
    } else return json({}, 400);
    return json({ done: true });
  } catch {
    return unavailable();
  }
};
