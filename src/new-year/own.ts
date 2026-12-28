// A naqsh that a guest drew: how it travels (one short line of text) and how it looks (thread or chalk).
// The text is a letter for how it repeats, then the lines: a thread number and points of four characters.
// Its shape is checked by DRAWING in src/lib/wishes.ts, so nothing but numbers ever reaches the picture.
import { DRAWING } from '../lib/wishes';

export const THREADS = [
  { name: 'Red', colour: '#d8402a', dark: '#8c2413' }, { name: 'Yellow', colour: '#e2a32f', dark: '#94641a' }, { name: 'Teal', colour: '#3b958f', dark: '#1f5b57' },
  { name: 'Blue', colour: '#4c7cc4', dark: '#2a4a80' }, { name: 'White', colour: '#f2e4c8', dark: '#a8977a' },
];
export type Fold = 'r' | 'm' | 'f'; // round, mirrored, free
export type Line = { thread: number; points: [number, number][] };
export type Drawing = { fold: Fold; lines: Line[] };
export const SIZE = 110; // the drawing's own units, both ways

const SIGNS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const put = (v: number) => { const n = Math.round((Math.max(0, Math.min(SIZE, v)) / SIZE) * 4095); return SIGNS[n >> 6] + SIGNS[n & 63]; };
const get = (s: string, i: number) => ((SIGNS.indexOf(s[i]) * 64 + SIGNS.indexOf(s[i + 1])) / 4095) * SIZE;

export const pack = (d: Drawing) => d.fold + d.lines.map((l) => l.thread + l.points.map(([x, y]) => put(x) + put(y)).join('')).join('.');
export function unpack(text: unknown): Drawing | null {
  if (typeof text !== 'string' || !DRAWING.test(text)) return null;
  const lines = text.slice(1).split('.').map((l) => {
    const points: [number, number][] = [];
    for (let i = 1; i < l.length; i += 4) points.push([get(l, i), get(l, i + 2)]);
    return { thread: Number(l[0]), points };
  });
  return { fold: text[0] as Fold, lines };
}

const n = (v: number) => v.toFixed(1);
/** Through the middles between the points, which smooths a shaky hand. */
function path({ points: p }: Line): string {
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  if (p.length === 1) return `${d}h.1`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${n(p[i][0])} ${n(p[i][1])} ${n((p[i][0] + p[i + 1][0]) / 2)} ${n((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${n(p.at(-1)![0])} ${n(p.at(-1)![1])}`;
}
const MIRROR = `matrix(-1 0 0 1 ${SIZE} 0)`;
const COPIES: Record<Fold, string[]> = {
  f: [''], m: ['', MIRROR],
  r: [0, 60, 120, 180, 240, 300].flatMap((a) => [`rotate(${a} 55 55)`, `rotate(${a} 55 55) ${MIRROR}`]),
};
/** The inside of an <svg viewBox="0 0 110 110">. */
export function marks(d: Drawing, chalk = false): string {
  const lines = d.lines.map((l) => {
    const p = path(l), t = THREADS[l.thread];
    return chalk
      ? `<path d="${p}" stroke="#efe5d2" stroke-opacity=".75" stroke-width="1.5" stroke-dasharray="5 3.2"/>`
      : `<path d="${p}" stroke="#000" stroke-opacity=".4" stroke-width="5.4" transform="translate(.5 .9)"/><path d="${p}" stroke="${t.dark}" stroke-width="5"/><path d="${p}" stroke="${t.colour}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="2.6 .55"/><path d="${p}" stroke="#fff" stroke-opacity=".32" stroke-width="1.1" stroke-linecap="butt" stroke-dasharray="1.7 1.45" stroke-dashoffset="-.4" transform="translate(-.6 -.7)"/>${l.points.length === 1 ? `<path d="${p}" stroke="${t.colour}" stroke-width="4"/>` : ''}`;
  }).join('');
  return `<defs><g id="lines" fill="none" stroke-linecap="round" stroke-linejoin="round">${lines}</g></defs>${COPIES[d.fold].map((t) => `<use href="#lines" transform="${t}"/>`).join('')}`;
}
export const picture = (d: Drawing, chalk = false) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="330" height="330" viewBox="0 0 ${SIZE} ${SIZE}">${marks(d, chalk)}</svg>`)}`;
