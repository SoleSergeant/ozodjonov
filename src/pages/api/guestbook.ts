import type { APIRoute } from 'astro';
import { ipOf, json, rateLimited, redisEnabled } from '../../lib/server';
import { addEntry, listEntries } from '../../lib/guestbook';

// Runs on the server (Vercel), not at build time.
export const prerender = false;

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** GET /api/guestbook  ->  approved entries, newest first. */
export const GET: APIRoute = async () => {
  if (!redisEnabled) return json({ entries: [] });
  try {
    const entries = (await listEntries('approved')).map(({ name, place, message, at }) => ({ name, place, message, at }));
    return json({ entries }, 200, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' });
  } catch {
    return json({ entries: [] });
  }
};

/** POST /api/guestbook  { name, place?, message, website? }  ->  saved for approval. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!redisEnabled) return json({ error: 'The guestbook is not set up yet.' }, 503);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'That didn’t look right. Try again.' }, 400);
  }
  // Honeypot: a field people never see. Bots fill it in; pretend it worked.
  if (clean(body.website, 200)) return json({ status: 'pending' });

  const name = clean(body.name, 40);
  const place = clean(body.place, 40);
  const message = clean(body.message, 280);
  if (name.length < 2) return json({ error: 'Add your name, so I know who stopped by.' }, 400);
  if (message.length < 2) return json({ error: 'Write a line first.' }, 400);
  if (/https?:\/\/|www\./i.test(message)) return json({ error: 'No links, please. Just a line.' }, 400);

  try {
    // At most 3 entries per hour from one IP.
    if (await rateLimited('guestbook', ipOf(request, clientAddress), 3, 3600)) {
      return json({ error: 'You’ve signed already. Thank you!' }, 429);
    }
    await addEntry(name, place, message);
    return json({ status: 'pending' });
  } catch {
    return json({ error: 'Couldn’t save that. Try again in a moment.' }, 502);
  }
};
