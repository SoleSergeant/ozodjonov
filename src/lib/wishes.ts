// New Year wishes for the cloth at /new-year. A new wish waits until the owner approves it.
// Then everybody sees who brought what; the message is never shown to anyone but the owner.
//   wishes:pending / wishes:approved   hashes: id -> JSON
// Each holds the place its guest chose on the cloth, from the moment it is sent.
// Imports only what tests/ can run directly.
import type { Redis } from './vault.ts';
import { APART, firstFree, fits, LARGE, settle, SMALL, spot, type Place } from './places.ts';

export const NAQSH = ['anor', 'bodom', 'kalampir', 'oy', 'shox'] as const;
export const MEALS = ['somsa', 'manti', 'kabob', 'lagmon', 'holva'] as const;
const MOTIFS = [...NAQSH, ...MEALS, 'own'] as const; // 'own' is one the guest drew
export type Motif = (typeof MOTIFS)[number];
export type Wish = { id: string; name: string; wish: string; motif: Motif; drawing?: string; at: number; sewn?: number } & Partial<Place>;
export const WISH_ID = /^[0-9a-f]{12}$/;
export const NAME_MAX = 40;
export const WISH_MAX = 160;
/** A guest's drawing as text; src/new-year/own.ts writes and reads it. */
export const DRAWING = /^[rmf][0-4](?:[\w-]{4})+(?:\.[0-4](?:[\w-]{4})+)*$/;
const DRAWING_MAX = 1800;
const MAX_WAITING = 1000; // so a flood can't fill the database

const words = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\p{Cc}\s\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim().slice(0, max).trim() : '';

/** What is wrong with a name or a wish, if anything. Dots alone are neither; a wish may be only a heart. */
export function unsaid(name: string, wish: string): string | null {
  if (!/\p{L}/u.test(name)) return 'Add your name, so people know whose wish it is.';
  if (wish.length < 2 || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(wish)) return 'Write your wish first.';
  return null;
}

type NewWish = Pick<Wish, 'name' | 'wish' | 'motif' | 'drawing' | 'x' | 'y' | 'size'>;
/** The wish as it is saved, or what to tell the person who wrote it. */
export function cleanWish(body: any): NewWish | { error: string } {
  const name = words(body?.name, NAME_MAX);
  const wish = words(body?.wish, WISH_MAX);
  if (!MOTIFS.includes(body?.motif)) return { error: 'Choose a naqsh or a meal first.' };
  const own = body.motif === 'own';
  if (own && !(typeof body.drawing === 'string' && body.drawing.length <= DRAWING_MAX && DRAWING.test(body.drawing))) return { error: 'Draw your naqsh first.' };
  const missing = unsaid(name, wish);
  if (missing) return { error: missing };
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ru|uz|xyz)\b/i.test(`${name} ${wish}`)) return { error: 'No links, please. Just your wish.' };
  const { x, y, size } = body, placed = x !== undefined || y !== undefined;
  if (placed && !(Number.isInteger(x) && Number.isInteger(y))) return { error: 'Choose a place on the cloth first.' };
  if (size !== undefined && !(Number.isInteger(size) && size >= SMALL && size <= LARGE)) return { error: 'Choose another size.' };
  return { name, wish, motif: body.motif, ...(own && { drawing: body.drawing }), ...(placed && { x, y, ...(size !== undefined && size !== 100 && { size }) }) };
}

// Saves the wish only if its place is still free at that very moment, so two guests can't both take it.
const ADD = `
if redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[6]) then return 'full' end
for _, key in ipairs(KEYS) do
  for _, text in ipairs(redis.call('HVALS', key)) do
    local w = cjson.decode(text)
    if w.x and (w.x - ARGV[3]) ^ 2 + (w.y - ARGV[4]) ^ 2 < (ARGV[5] * ((w.size or 100) + ARGV[7]) / 200) ^ 2 then return 'taken' end
  end
end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
return 'saved'`;

export type Added = ({ id: string } & Place) | 'full' | 'taken';
/** Saves a wish to wait for approval, at the place its guest chose, or at the first free one. */
export async function addWish(redis: Redis, w: NewWish): Promise<Added> {
  for (let tries = 0; ; tries++) {
    const { sewn, pending } = await clothNow(redis);
    const taken = [...sewn, ...pending].map(spot);
    const at = w.x === undefined ? firstFree(taken) : { x: w.x, y: w.y!, size: w.size };
    if (!fits(at, taken)) return 'taken';
    const id = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
    const [answer] = await redis([['EVAL', ADD, 2, 'wishes:pending', 'wishes:approved', id, JSON.stringify({ id, ...w, ...at, at: Date.now() }), at.x, at.y, APART, MAX_WAITING, at.size ?? 100]]);
    if (answer === 'saved') return { id, x: at.x, y: at.y };
    if (answer === 'full' || w.x !== undefined || tries > 4) return answer as 'full' | 'taken';
  }
}

/** What everybody may know about a wish: who brought what. The message itself is only for the owner, in the app. */
export const shown = ({ id, name, motif, drawing, x, y, size }: Wish) => ({ id, name, motif, drawing, x, y, size });

const read = (flat: unknown) => ((flat as string[] | null) ?? []).filter((_, i) => i % 2).map((t) => JSON.parse(t) as Wish);

/** Newest first. */
export async function pendingWishes(redis: Redis): Promise<Wish[]> {
  return read((await redis([['HGETALL', 'wishes:pending']]))[0]).sort((a, b) => b.at - a.at);
}
/** In the order they were approved, so everything keeps its place on the cloth. */
export async function sewnWishes(redis: Redis): Promise<Wish[]> {
  return read((await redis([['HGETALL', 'wishes:approved']]))[0]).sort((a, b) => a.sewn! - b.sewn! || a.at - b.at);
}
/** Everything on the cloth and everything waiting, each with its place. */
export async function clothNow(redis: Redis) {
  const [sewn, pending] = await Promise.all([sewnWishes(redis), pendingWishes(redis)]);
  const all = settle([...sewn, ...pending.reverse()]); // the oldest first, so nothing moves when another comes
  return { sewn: all.slice(0, sewn.length), pending: all.slice(sewn.length).reverse() };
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
