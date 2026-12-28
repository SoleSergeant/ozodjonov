// New Year wishes for the cloth at /new-year. A new wish waits until the owner approves it.
//   wishes:pending / wishes:approved   hashes: id -> JSON
// Kept free of imports so tests/ can run it directly.
import type { Redis } from './vault.ts';

export const MOTIFS = ['anor', 'bodom', 'lola', 'kalampir', 'gul'] as const;
export type Motif = (typeof MOTIFS)[number];
export type Wish = { id: string; name: string; wish: string; motif: Motif; at: number; sewn?: number };
export const WISH_ID = /^[0-9a-f]{12}$/;
export const NAME_MAX = 40;
export const WISH_MAX = 160;
const MAX_WAITING = 1000; // so a flood can't fill the database

const words = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\p{Cc}\s\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim().slice(0, max).trim() : '';

/** The wish as it is saved, or what to tell the person who wrote it. */
export function cleanWish(body: any): Pick<Wish, 'name' | 'wish' | 'motif'> | { error: string } {
  const name = words(body?.name, NAME_MAX);
  const wish = words(body?.wish, WISH_MAX);
  if (!MOTIFS.includes(body?.motif)) return { error: 'Choose a flower first.' };
  if (!name) return { error: 'Add your name, so people know whose flower it is.' };
  if (wish.length < 2) return { error: 'Write your wish first.' };
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ru|uz|xyz)\b/i.test(`${name} ${wish}`)) return { error: 'No links, please. Just your wish.' };
  return { name, wish, motif: body.motif };
}

/** Saves a wish to wait for approval. Null when too many are waiting already. */
export async function addWish(redis: Redis, w: Pick<Wish, 'name' | 'wish' | 'motif'>): Promise<string | null> {
  const [waiting] = await redis([['HLEN', 'wishes:pending']]);
  if (Number(waiting) >= MAX_WAITING) return null;
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
  await redis([['HSET', 'wishes:pending', id, JSON.stringify({ id, name: w.name, wish: w.wish, motif: w.motif, at: Date.now() })]]);
  return id;
}

const read = (flat: unknown) => ((flat as string[] | null) ?? []).filter((_, i) => i % 2).map((t) => JSON.parse(t) as Wish);

/** Newest first. */
export async function pendingWishes(redis: Redis): Promise<Wish[]> {
  return read((await redis([['HGETALL', 'wishes:pending']]))[0]).sort((a, b) => b.at - a.at);
}
/** In the order they were sewn in, so every flower keeps its place on the cloth. */
export async function sewnWishes(redis: Redis): Promise<Wish[]> {
  return read((await redis([['HGETALL', 'wishes:approved']]))[0]).sort((a, b) => a.sewn! - b.sewn! || a.at - b.at);
}

// One script, so a wish is never in both places or in neither.
const APPROVE = `
local w = redis.call('HGET', KEYS[1], ARGV[1])
if not w then return 0 end
redis.call('HSET', KEYS[2], ARGV[1], string.sub(w, 1, -2) .. ',"sewn":' .. ARGV[2] .. '}')
redis.call('HDEL', KEYS[1], ARGV[1])
return 1`;
export const approveWish = (redis: Redis, id: string) => redis([['EVAL', APPROVE, 2, 'wishes:pending', 'wishes:approved', id, Date.now()]]);
export const deleteWish = (redis: Redis, id: string) => redis([['HDEL', 'wishes:pending', id], ['HDEL', 'wishes:approved', id]]);
