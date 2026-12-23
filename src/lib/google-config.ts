import type { Google } from './google';
import { env } from './server';

/** Google sign-in settings from Vercel, or null while any is missing (the button is then hidden). */
export function googleConfig(): Google | null {
  const id = env('GOOGLE_CLIENT_ID'), secret = env('GOOGLE_CLIENT_SECRET'), email = env('ADMIN_GOOGLE_EMAIL');
  return id && secret && email && env('GITHUB_TOKEN') ? { id, secret, email } : null;
}
export const ATTEMPT = 'google-sign-in';
export const callbackUrl = (url: URL) => `${url.origin}/api/google/callback`;
