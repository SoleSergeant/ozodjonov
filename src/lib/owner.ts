// Is this the site's owner? Keystatic's GitHub sign-in leaves a token in a cookie; GitHub says
// whose it is. Used by the private inboxes inside /keystatic, so they need no password.
// Kept free of imports so tests/ can run it directly.
const OWNER_ID = 155448668; // github.com/SoleSergeant

export async function isOwner(token?: string): Promise<boolean> {
  if (!token) return false;
  const res = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'ozodjonov-inbox' },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  return res.ok && (await res.json()).id === OWNER_ID;
}
