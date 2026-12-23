// The password check for the private pages. Kept free of imports so tests/ can run it directly.

const bytes = (s: string) => new TextEncoder().encode(s);

/** The password in a browser's Basic-auth header (any username), or null when there isn't one. */
export function givenPassword(header: string | null): string | null {
  if (!header?.startsWith('Basic ')) return null;
  try {
    // atob gives one character per byte; decode those as UTF-8 so any alphabet works.
    const raw = Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0));
    const pair = new TextDecoder().decode(raw);
    return pair.includes(':') ? pair.slice(pair.indexOf(':') + 1) : null;
  } catch {
    return null;
  }
}

/** Compares without stopping at the first difference. */
export function samePassword(given: string, password: string | undefined): boolean {
  if (!password) return false;
  const a = bytes(given);
  const b = bytes(password);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export type Attempts = { failures: () => Promise<number>; addFailure: () => Promise<unknown> };
export const MAX_FAILURES = 10;

/**
 * 'ok', 'wrong' (ask for the password), 'locked' (too many wrong guesses) or 'down' (the guesses
 * can't be counted, so nobody gets in). `others` are the site's other private passwords: a browser
 * may send one of those by itself, which isn't a guess.
 */
export async function checkPassword(
  header: string | null,
  password: string,
  others: (string | undefined)[],
  attempts: Attempts | null,
): Promise<'ok' | 'wrong' | 'locked' | 'down'> {
  const given = givenPassword(header);
  if (given === null) return 'wrong';
  const right = samePassword(given, password);
  if (!attempts) return right ? 'ok' : 'wrong';
  try {
    // Checked for right passwords too; otherwise a guesser would still find out which one is right.
    if ((await attempts.failures()) >= MAX_FAILURES) return 'locked';
    if (right) return 'ok';
    if (!others.some((p) => samePassword(given, p))) await attempts.addFailure();
    return 'wrong';
  } catch {
    return 'down';
  }
}
