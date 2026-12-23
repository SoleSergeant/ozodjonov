import type { APIRoute } from 'astro';
import { json } from '../../../lib/server';
import { cleanDoc, guardApi, isDay, loadDocs, removeDoc, saveDoc } from '../../../lib/island';

export const prerender = false;

const failed = () => json({ error: 'Couldn’t reach the database. Try again in a moment.' }, 502);
const idOf = (url: URL) => {
  const id = url.searchParams.get('id') ?? '';
  return id === 'seed' || isDay(id) ? id : null;
};

/** GET /api/island  ->  every saved day. */
export const GET: APIRoute = async ({ request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  try {
    return json({ docs: await loadDocs() });
  } catch {
    return failed();
  }
};

/** PUT /api/island?id=2027-03-14  { line, kind, mood?, photos? } */
export const PUT: APIRoute = async ({ request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  const id = idOf(url);
  const body = await request.json().catch(() => null);
  const doc = id && body && typeof body === 'object' ? cleanDoc(id, body) : null;
  if (!id || !doc) return json({ error: 'That didn’t look right.' }, 400);
  try {
    await saveDoc(id, doc);
    return json({ saved: true });
  } catch {
    return failed();
  }
};

/** DELETE /api/island?id=2027-03-14 */
export const DELETE: APIRoute = async ({ request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  const id = idOf(url);
  if (!id) return json({ error: 'That didn’t look right.' }, 400);
  try {
    await removeDoc(id);
    return json({ deleted: true });
  } catch {
    return failed();
  }
};
