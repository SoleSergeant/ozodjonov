// Where things lie on the New Year cloth, and which places are free. Used by the page, the server and the app.
// The cloth is measured in its own units: the table is 1440 by 900, and the cloth gets longer to the right of it.
export type Place = { x: number; y: number };
export const HIGH = 900;
const EDGE = 70; // from the middle of a piece to the edge of the cloth
export const APART = 122; // between the middles of two pieces
const ROOM = 56; // from the middle of a piece to the rim of a dish

/** What the host already set out, measured on the photograph (art/cloth.webp). */
export const DISHES = [
  { x: 326, y: 417, r: 186, what: 'plov' }, { x: 120, y: 199, r: 113, what: 'somsa' }, { x: 330, y: 139, r: 88, what: 'bread' }, { x: 607, y: 211, r: 118, what: 'salad' },
  { x: 124, y: 641, r: 104, what: 'bread' }, { x: 366, y: 745, r: 119, what: 'nuts and raisins' }, { x: 616, y: 744, r: 114, what: 'mandarins' }, { x: 634, y: 469, r: 88, what: 'tea' },
];
const CUPS = [[503, 57], [710, 369], [541, 557], [707, 609], [190, 851], [232, 582], [481, 626]].map(([x, y]) => ({ x, y, r: 37 }));
const TABLE = [...DISHES, ...CUPS];

/** How long the cloth is: always with room for more guests than it has. */
export const longFor = (taken: Place[]) => Math.max(1480, 742 + Math.ceil((taken.length + 10) / 5) * 146, ...taken.map((p) => p.x + 95));

export function fits(p: Place, taken: Place[], long = longFor(taken)): boolean {
  return p.x >= EDGE && p.x <= long - EDGE && p.y >= EDGE && p.y <= HIGH - EDGE
    && TABLE.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= t.r + ROOM) && taken.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= APART);
}
/** The closest free place, or null on a cloth with none. */
export function near(p: Place, taken: Place[], long = longFor(taken)): Place | null {
  const from = { x: Math.round(Math.max(EDGE, Math.min(long - EDGE, p.x))), y: Math.round(Math.max(EDGE, Math.min(HIGH - EDGE, p.y))) };
  if (fits(from, taken, long)) return from;
  for (let r = 6; r < long; r += 6) for (let i = 0, n = Math.ceil(r / 1.5) + 8; i < n; i++) {
    const at = { x: Math.round(from.x + r * Math.cos((i / n) * Math.PI * 2)), y: Math.round(from.y + r * Math.sin((i / n) * Math.PI * 2)) };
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
  const taken = all.filter((w): w is T & Place => w.x !== undefined && w.y !== undefined).map(({ x, y }) => ({ x, y }));
  return all.map((w) => {
    if (w.x !== undefined && w.y !== undefined) return w as T & Place;
    const at = firstFree(taken);
    taken.push(at);
    return { ...w, ...at };
  });
}
