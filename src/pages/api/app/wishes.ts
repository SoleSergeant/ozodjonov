import type { APIRoute } from 'astro';
import { json, redis, redisEnabled } from '../../../lib/server';
import { signedIn } from '../../../lib/vault';
import { approveWish, deleteWish, pendingWishes, WISH_ID } from '../../../lib/wishes';
import { addDevice, goodDevice, knownPhone, newPhone, publicKey, removeDevice } from '../../../lib/notify';

// New Year wishes in the private app: approving them, and hearing about new ones. (They are read with
// the rest of the Website part, in site.ts.)
export const prerender = false;

const down = () => json({ error: 'The wishes can’t be reached. Try again in a moment.' }, 503);

/** GET, from the Android app's background check  ->  { waiting, newest } */
export const GET: APIRoute = async ({ request }) => {
  if (!redisEnabled) return down();
  try {
    if (!(await knownPhone(redis, request.headers.get('authorization')))) return json({}, 401);
    const pending = await pendingWishes(redis);
    return json({ waiting: pending.length, newest: pending[0]?.at ?? 0 });
  } catch {
    return down();
  }
};

/** POST { action: 'approve' | 'delete', id }, { action: 'key' }, { action: 'tell' | 'quiet', address }, { action: 'phone' } */
export const POST: APIRoute = async ({ request }) => {
  if (!redisEnabled) return down();
  try {
    if (!(await signedIn(redis, request.headers.get('authorization')))) return json({ error: 'signed out' }, 401);
    const { action, id, address } = (await request.json().catch(() => null)) ?? {};
    if (action === 'key') return json({ key: await publicKey(redis) });
    if (action === 'phone') return json({ token: await newPhone(redis) });
    if ((action === 'tell' || action === 'quiet') && goodDevice(address)) await (action === 'tell' ? addDevice : removeDevice)(redis, address);
    else if ((action === 'approve' || action === 'delete') && WISH_ID.test(id)) await (action === 'approve' ? approveWish : deleteWish)(redis, id);
    else return json({ error: 'That didn’t work. Reload the app and try again.' }, 400);
    return json({ done: true });
  } catch {
    return down();
  }
};
