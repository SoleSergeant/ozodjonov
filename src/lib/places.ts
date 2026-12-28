// Where things lie on the New Year cloth, and which places are free. Used by the page, the server and the app.
// The cloth is measured in its own units: the table is 1440 by 900, and the cloth gets longer to the right of it.
export type Place = { x: number; y: number; size?: number }; // size in hundredths of the usual one
export const SMALL = 60, LARGE = 200;
const scale = (p: Partial<Place>) => (p.size ?? 100) / 100;
export const spot = ({ x, y, size }: Place): Place => ({ x, y, size });
export const HIGH = 900;
const EDGE = 70; // from the middle of a piece to the edge of the cloth
export const APART = 122; // between the middles of two pieces of the usual size
const ROOM = 56; // from the middle of a piece to the rim of a dish

/** What the host set out, measured on the photograph (art/cloth.webp). The rest of the table is for the guests. */
export const DISHES = [{ x: 326, y: 417, r: 186, what: 'plov' }];

/** How long the cloth is: always with room for more guests than it has. A large piece counts for as many as it covers. */
export const longFor = (taken: Place[]) => Math.max(1480, 742 + Math.ceil((taken.reduce((n, p) => n + Math.max(1, scale(p) ** 2), 0) + 10) / 5) * 146, ...taken.map((p) => p.x + 95 * scale(p)));

export function fits(p: Place, taken: Place[], long = longFor(taken)): boolean {
  const k = scale(p), edge = EDGE * k;
  return p.x >= edge && p.x <= long - edge && p.y >= edge && p.y <= HIGH - edge
    && DISHES.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= t.r + ROOM * k) && taken.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= (APART * (k + scale(t))) / 2);
}
/** The closest place that is free for something of this size, no further than `reach`, or null if there is none. */
export function near(p: Place, taken: Place[], long = longFor(taken), reach = long): Place | null {
  const { size } = p, edge = EDGE * scale(p);
  const from = { x: Math.round(Math.max(edge, Math.min(long - edge, p.x))), y: Math.round(Math.max(edge, Math.min(HIGH - edge, p.y))), size };
  if (fits(from, taken, long)) return from;
  for (let r = 6; r < reach; r += 6) for (let i = 0, n = Math.ceil(r / 1.5) + 8; i < n; i++) {
    const at = { x: Math.round(from.x + r * Math.cos((i / n) * Math.PI * 2)), y: Math.round(from.y + r * Math.sin((i / n) * Math.PI * 2)), size };
    if (fits(at, taken, long)) return at;
  }
  return null;
}
/** Rows beside the table, a little uneven: where the chalk outlines wait, and where a piece goes by itself. */
export function rows(taken: Place[], long = longFor(taken)): Place[] {
  const free: Place[] = [];
  for (let i = 0; 805 + Math.floor(i / 6) * 146 <= long - EDGE; i++) {
    const at = { x: 805 + Math.floor(i / 6) * 146 + ((i * 31) % 15) - 7, y: 92 + (i % 6) * 143 + ((i * 53) % 17) - 8 };
    if (fits(at, taken, long)) free.push(at);
  }
  return free;
}
export const firstFree = (taken: Place[]): Place => rows(taken)[0] ?? near({ x: 805, y: 92 }, taken)!;

/** Gives a place to those from before guests could choose one. The others keep theirs. */
export function settle<T extends Partial<Place>>(all: T[]): (T & Place)[] {
  const taken = all.filter((w): w is T & Place => w.x !== undefined && w.y !== undefined).map(spot);
  return all.map((w) => {
    if (w.x !== undefined && w.y !== undefined) return w as T & Place;
    const at = firstFree(taken);
    taken.push(at);
    return { ...w, ...at };
  });
}
