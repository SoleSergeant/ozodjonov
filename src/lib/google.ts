// "Continue with Google" for the website admin. Google only proves who is signing in; Keystatic
// still saves through GitHub, with the GITHUB_TOKEN kept in Vercel.
// Kept free of imports so tests/ can run it directly.
export type Google = { id: string; secret: string; email: string };
/** What the browser holds (in a cookie scripts can't read) while the visitor is at Google. */
export type Attempt = { state: string; nonce: string; verifier: string; from: string };

const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/** The admin page to return to. Anything that isn't one becomes the dashboard. */
export const adminPath = (from: unknown) =>
  typeof from === 'string' && from.length < 500 && /^\/keystatic(?:\/[\w\-/.%]*)?$/.test(from) ? from : '/keystatic';

export async function startSignIn(google: Google, redirectUri: string, from: unknown): Promise<{ url: string; attempt: Attempt }> {
  const attempt = { state: random(), nonce: random(), verifier: random(), from: adminPath(from) };
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(attempt.verifier));
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: google.id, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email',
    state: attempt.state, nonce: attempt.nonce, prompt: 'select_account',
    code_challenge: base64url(new Uint8Array(hash)), code_challenge_method: 'S256',
  }).toString();
  return { url: url.href, attempt };
}

/** True only when Google says this is the owner's own, verified address. */
export async function finishSignIn(google: Google, redirectUri: string, params: URLSearchParams, attempt: Partial<Attempt> | null): Promise<boolean> {
  const code = params.get('code');
  if (!code || !attempt?.state || !attempt.nonce || !attempt.verifier || params.get('state') !== attempt.state) return false;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      code, client_id: google.id, client_secret: google.secret, redirect_uri: redirectUri,
      grant_type: 'authorization_code', code_verifier: attempt.verifier,
    }),
  });
  if (!res.ok) return false;
  // This comes straight from Google over HTTPS, so its signature needs no separate check
  // (OpenID Connect Core 3.1.3.7). What it says does.
  const claims = readClaims((await res.json())?.id_token);
  return Boolean(claims)
    && ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)
    && claims.aud === google.id && claims.nonce === attempt.nonce && claims.exp * 1000 > Date.now()
    && claims.email_verified === true && typeof claims.email === 'string'
    && claims.email.toLowerCase() === google.email.trim().toLowerCase();
}

function readClaims(token: unknown): any {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}
