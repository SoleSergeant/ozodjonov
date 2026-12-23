import type { APIRoute } from 'astro';
import { adminPath, finishSignIn, type Attempt } from '../../../lib/google';
import { ATTEMPT, callbackUrl, googleConfig } from '../../../lib/google-config';
import { isOwner } from '../../../lib/owner';
import { env } from '../../../lib/server';

// Google sends the owner back here. Only their own address gets the admin's GitHub key.
export const prerender = false;

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const google = googleConfig();
  if (!google) return redirect('/keystatic', 302);
  let attempt: Partial<Attempt> | null = null;
  try { attempt = JSON.parse(cookies.get(ATTEMPT)?.value ?? 'null'); } catch { /* treated as missing */ }
  cookies.delete(ATTEMPT, { path: '/api/google' });
  const back = (problem: string) => redirect(`/keystatic?problem=${problem}`, 302);
  try {
    if (url.searchParams.has('error')) return back('cancelled');
    if (!(await finishSignIn(google, callbackUrl(url), url.searchParams, attempt))) return back('google');
    const token = env('GITHUB_TOKEN')!;
    if (!(await isOwner(token))) return back('github');
    // The cookie Keystatic itself uses. Its screens read it in the browser, so it can't be httpOnly.
    cookies.set('keystatic-gh-access-token', token, { path: '/', sameSite: 'lax', secure: import.meta.env.PROD, maxAge: 60 * 60 * 24 * 7 });
    return redirect(adminPath(attempt?.from), 302);
  } catch {
    return back('down');
  }
};
