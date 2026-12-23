import type { APIRoute } from 'astro';
import { startSignIn } from '../../../lib/google';
import { ATTEMPT, callbackUrl, googleConfig } from '../../../lib/google-config';

// Sends the owner to Google. See src/lib/google.ts.
export const prerender = false;

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const google = googleConfig();
  if (!google) return redirect('/keystatic', 302);
  const { url: to, attempt } = await startSignIn(google, callbackUrl(url), url.searchParams.get('from'));
  cookies.set(ATTEMPT, JSON.stringify(attempt), { path: '/api/google', httpOnly: true, sameSite: 'lax', secure: import.meta.env.PROD, maxAge: 600 });
  return redirect(to, 302);
};
