// The guestbook ("Sign the call sheet"), stored in Upstash Redis:
//   guestbook:entry:<id>   hash: name, place, message, at
//   guestbook:pending      sorted set of ids waiting for approval (score: time)
//   guestbook:approved     sorted set of ids shown on the site (score: time)
// Nothing is public until approved in /keystatic (or at /guestbook/admin).
import { redis } from './server';

export type Entry = { id: string; name: string; place: string; message: string; at: number };

const LIMIT = 200;

export async function addEntry(name: string, place: string, message: string) {
  const id = crypto.randomUUID().slice(0, 12);
  const at = Date.now();
  await redis([
    ['HSET', `guestbook:entry:${id}`, 'name', name, 'place', place, 'message', message, 'at', at],
    ['ZADD', 'guestbook:pending', at, id],
  ]);
}

export async function listEntries(which: 'pending' | 'approved'): Promise<Entry[]> {
  const [ids] = (await redis([['ZREVRANGE', `guestbook:${which}`, 0, LIMIT - 1]])) as string[][];
  if (!ids.length) return [];
  const rows = (await redis(ids.map((id) => ['HGETALL', `guestbook:entry:${id}`]))) as string[][];
  return rows
    .map((flat, i) => {
      const h: Record<string, string> = {};
      for (let j = 0; j < flat.length; j += 2) h[flat[j]] = flat[j + 1];
      return { id: ids[i], name: h.name ?? '', place: h.place ?? '', message: h.message ?? '', at: Number(h.at) || 0 };
    })
    .filter((e) => e.message);
}

export async function approveEntry(id: string) {
  const [at] = (await redis([['HGET', `guestbook:entry:${id}`, 'at']])) as string[];
  if (!at) return;
  await redis([
    ['ZREM', 'guestbook:pending', id],
    ['ZADD', 'guestbook:approved', Number(at), id],
  ]);
}

export async function deleteEntry(id: string) {
  await redis([
    ['ZREM', 'guestbook:pending', id],
    ['ZREM', 'guestbook:approved', id],
    ['DEL', `guestbook:entry:${id}`],
  ]);
}
