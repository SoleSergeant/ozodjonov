import type { APIRoute } from 'astro';
import { ipOf, json, rateLimited, redis, redisEnabled } from '../../../lib/server';
import { isOwner } from '../../../lib/owner';
import { createVault, openVault, resetPassword, signOut, vaultInfo } from '../../../lib/vault';

// Unlocking the private app at /app. See src/lib/vault.ts.
export const prerender = false;

const down = () => json({ error: 'The database can’t be reached. Try again in a moment.' }, 503);

export const GET: APIRoute = async ({ cookies }) => {
  if (!redisEnabled) return down();
  try {
    const info = await vaultInfo(redis);
    // Only the owner's GitHub account may set the first password, so tell the page whether it can.
    return json(info.exists ? info : { ...info, owner: await isOwner(cookies.get('keystatic-gh-access-token')?.value) });
  } catch {
    return down();
  }
};

/** POST { action: 'create' | 'open' | 'reset' | 'close', ... } */
export const POST: APIRoute = async ({ request, url, cookies, clientAddress }) => {
  if (!redisEnabled) return down();
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({}, 400);
    if (body.action === 'close') {
      await signOut(redis, request.headers.get('authorization'));
      return json({ done: true });
    }
    if (await rateLimited('vault', ipOf(request, clientAddress), 20, 15 * 60)) {
      return json({ error: 'Too many tries. Wait 15 minutes, then try again.' }, 429);
    }
    if (body.action === 'create') {
      const own = request.headers.get('origin') === url.origin && (await isOwner(cookies.get('keystatic-gh-access-token')?.value));
      if (!own) return json({ error: 'Sign in to your website admin with GitHub first, then come back here.' }, 403);
      const made = await createVault(redis, body);
      if (made === 'exists') return json({ error: 'A password has already been set. Reload the page and use it.' }, 409);
      return made === 'bad' ? json({}, 400) : json(made);
    }
    if (body.action === 'open') {
      const opened = await openVault(redis, body);
      return opened ? json(opened) : json({ error: 'wrong' }, 401);
    }
    if (body.action === 'reset') {
      const done = await resetPassword(redis, body, body.next);
      if (done === 'bad') return json({}, 400);
      return done ? json(done) : json({ error: 'wrong' }, 401);
    }
    return json({}, 400);
  } catch {
    return down();
  }
};
