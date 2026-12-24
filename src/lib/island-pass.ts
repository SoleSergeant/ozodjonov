// The private app's pass to /island: its own sign-in, in a cookie that scripts can't read, sent only
// to the island and only from this site. It stops working when the app signs out or its password changes.
// Kept free of other imports so tests/ can run it directly.
import { signedIn, type Redis } from './vault.ts';

const NAME = 'island-pass';
const SECONDS = 2 * 60 * 60; // the app renews it while the island is open

export const passCookies = (token: string | null, secure: boolean) => ['/island', '/api/island'].map((path) =>
  `${NAME}=${token ?? ''}; Path=${path}; Max-Age=${token ? SECONDS : 0}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`);

export async function hasPass(redis: Redis, cookies: string | null): Promise<boolean> {
  const token = new RegExp(`(?:^|;\\s*)${NAME}=([0-9a-f]{64})(?:;|$)`).exec(cookies ?? '')?.[1];
  return !!token && signedIn(redis, `Bearer ${token}`);
}
