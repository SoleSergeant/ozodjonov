// The whole cloth, seen from above: the camera, tapping a piece to see whose it is, and choosing a place for a new one.
import { DISHES, fits, LARGE, longFor, near, rows, SMALL, spot, type Place } from '../lib/places';
import type { Motif } from '../lib/wishes';
import { look, motifs } from './motifs';

export type Guest = Place & { id: string; name: string; wish?: string; motif: Motif; drawing?: string; mine?: boolean; at?: number };
type Piece = Place & { el: HTMLElement; d: number; name: string; did: string; wish?: string; colour: string; guest?: Guest };
type Camera = { x: number; y: number; s: number };
type Point = [number, number];

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const world = $('world'), view = $('view'), slot = $('slot'), who = $('who');
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIZE = 126, OUT = 48, ACROSS = 900 + 2 * OUT; // a piece; the border around the cloth; its height with both borders
const CHALK = [motifs.anor, motifs.shox, motifs.bodom, motifs.somsa, motifs.oy, motifs.kalampir].map((m) => m.chalk);
const HELD = motifs.somsa.chalk;

let pieces: Piece[] = [], taken: Place[] = [], long = longFor([]), on: Piece | null = null, cam: Camera = { x: 0, y: 0, s: 1 }, turned = false, atWhole = true;
let mode: 'look' | 'place' | 'sew' = 'look';
let hand: Place = { x: 805, y: 92 }, wanted = hand; // where it is, and where the guest last put it
const wide = (p: Place) => (SIZE * (p.size ?? 100)) / 100;

export const deed = (g: { motif: Motif; drawing?: string }) => { const l = look(g)!; return g.motif === 'own' ? 'drew this naqsh' : `${l.thread ? 'sewed' : 'brought'} this ${l.name}`; };
const turnOf = (p: Place) => ((p.x * 47 + p.y * 13) % 21) - 10;

// ---- laying the cloth
function put(tag: string, p: Place, d: number, src?: string) {
  const el = document.createElement(tag);
  el.className = 'piece';
  el.style.cssText = `left:${p.x}px;top:${p.y}px;--x:${p.x}px;--y:${p.y}px;--d:${d}px;--turn:0deg`;
  if (src) el.append(Object.assign(new Image(), { src, alt: '', draggable: false }));
  world.append(el);
  return el;
}
/** Draws everything: the host's dishes, the guests, the places where others wait, and chalk for those still to come. */
export function lay(guests: Guest[], held: Place[], arriving = false) {
  const was = on;
  for (const el of world.querySelectorAll('.piece')) el.remove();
  taken = [...guests, ...held].map(spot);
  long = longFor(taken);
  world.style.setProperty('--long', String(long));
  pieces = DISHES.map((t) => ({ x: t.x, y: t.y, d: t.r * 2, name: 'Muhammadjon', did: `set out the ${t.what}`, wish: 'Oshdan oling. O‘tgan yil qanday o‘tdi?', colour: '#4c7cc4', el: put('button', t, t.r * 2) }));
  for (const p of pieces) p.el.classList.add('host');
  for (const g of guests) {
    const l = look(g)!, el = put('button', g, wide(g), l.picture);
    el.classList.add('guest');
    if (arriving) el.classList.add('arriving');
    el.style.setProperty('--turn', `${turnOf(g)}deg`);
    el.style.setProperty('--i', String((pieces.length - DISHES.length) % 40));
    el.style.zIndex = String(850 - Math.round(g.y / 2)); // a name is never covered by the piece below it
    el.append(Object.assign(document.createElement('span'), { className: 'label', textContent: g.name }));
    pieces.push({ x: g.x, y: g.y, d: wide(g), name: g.name, did: deed(g), wish: g.wish, colour: l.thread ?? '#e2a32f', guest: g, el });
  }
  for (const p of pieces) {
    p.el.setAttribute('aria-label', `${p.name} ${p.did}`);
    (p.el as HTMLButtonElement).type = 'button';
    p.el.addEventListener('click', (e) => { e.stopPropagation(); if (mode === 'look') { if (!dragged) open(p); } else tapPlace(e); });
  }
  for (const p of held) put('span', p, wide(p), HELD).classList.add('held');
  rows(taken, long).forEach((p, i) => put('span', p, SIZE - 6, CHALK[(i + taken.length) % 6]).classList.add('empty'));
  for (const el of world.querySelectorAll('span.piece')) el.setAttribute('aria-hidden', 'true');
  const again = was && pieces.find((p) => p.x === was.x && p.y === was.y);
  if (again) { on = again; again.el.classList.add('on'); }
}

// ---- the camera. On a tall screen the cloth lies lengthways, so that all of it is as large as it can be.
const flat = ({ x, y }: Place): Point => (turned ? [-y, x] : [x, y]);
const back2 = ([a, b]: Point): Place => { const u = (a - cam.x) / cam.s, v = (b - cam.y) / cam.s; return turned ? { x: v, y: -u } : { x: u, y: v }; };
const tall = () => innerHeight > innerWidth;
function move(to: Camera, time = 0) {
  cam = to;
  world.classList.toggle('glide', time > 0 && !calm());
  world.style.setProperty('--time', `${time}s`);
  world.style.setProperty('--back', String(1 / cam.s));
  world.classList.toggle('near', cam.s * SIZE > 118);
  world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.s}) rotate(${turned ? 90 : 0}deg)`;
}
const bars = () => { const b = document.querySelector<HTMLElement>('.bar:not([hidden])'); return b && b.id !== 'step' ? b.offsetHeight : $('whole').offsetHeight || 84; };
function whole(): Camera {
  turned = tall();
  world.style.setProperty('--up', turned ? '-90deg' : '0deg');
  const low = bars(), top = turned ? 58 : 10, W = innerWidth - 16, H = innerHeight - low - top;
  const [w, h] = turned ? [ACROSS, long + 2 * OUT] : [long + 2 * OUT, ACROSS], s = Math.min(W / w, H / h), [cx, cy] = flat({ x: long / 2, y: 450 });
  return { s, x: innerWidth / 2 - cx * s, y: top + H / 2 - cy * s };
}
/** Keeps the cloth on the screen while it is moved by hand. */
function zoom(s: number, [mx, my]: Point, from = cam, [ox, oy]: Point = [mx, my], time = 0) {
  const w = whole();
  s = Math.max(w.s, Math.min(2.4, s));
  atWhole = s === w.s;
  if (atWhole) return move(w, time);
  const k = s / from.s, [bw, bh] = turned ? [ACROSS, long + 2 * OUT] : [long + 2 * OUT, ACROSS], left = turned ? OUT - ACROSS : -OUT, high = innerHeight - bars();
  const keep = (v: number, lo: number, size: number, room: number) => (size * s <= room ? (room - size * s) / 2 - lo * s : Math.max(room - (lo + size) * s, Math.min(-lo * s, v)));
  move({ s, x: keep(mx - (ox - from.x) * k, left, bw, innerWidth), y: keep(my - (oy - from.y) * k, -OUT, bh, high) }, time);
}
export function showWhole(time = 0.8) { atWhole = true; move(whole(), time); }
/** The page opens close to the plov, and then the whole cloth comes into view. */
export function arrive(wait = false) {
  if (calm()) return showWhole(0);
  const w = whole(), s = w.s * 2.6, [x, y] = flat(DISHES[0]);
  atWhole = true;
  move({ s, x: innerWidth / 2 - x * s, y: innerHeight / 2 - y * s });
  if (!wait) setTimeout(() => { if (atWhole && !on && mode === 'look') showWhole(1.7); }, 450);
}
/** Moves in on one place. Returns where it lands on the screen, and how large. */
function closeOn(p: Place, d: number, time = 0.8) {
  whole(); // the cloth may have to turn first
  atWhole = false;
  const size = tall() ? Math.min(innerWidth * 0.62, innerHeight * 0.33) : Math.min(innerWidth * 0.32, innerHeight * 0.56);
  const at: Point = tall() ? [innerWidth / 2, innerHeight * 0.07 + size / 2] : [innerWidth * 0.29, innerHeight * 0.46], s = size / d, [x, y] = flat(p);
  move({ s, x: at[0] - x * s, y: at[1] - y * s }, time);
  return { at, size };
}

// ---- whose is it?
export type Bar = 'whole' | 'step' | 'placing' | 'none';
export function bar(name: Bar) { for (const id of ['whole', 'step', 'placing']) $(id).hidden = id !== name; document.documentElement.classList.toggle('busy-cloth', name !== 'whole'); }

export function open(p: Piece, sent = false) {
  on?.el.classList.remove('on');
  on = p;
  p.el.classList.add('on'); world.classList.add('close');
  bar('step');
  const { at, size } = closeOn(p, p.d), up = tall();
  who.hidden = false;
  const line = (tag: string, id: string, text: string) => Object.assign(document.createElement(tag), { id, textContent: text });
  who.replaceChildren(line('h2', 'who-name', p.name), line('p', 'who-did', p.did), ...(p.wish ? [line('p', 'who-wish', p.wish)] : []), ...(p.guest?.mine ? [line('p', 'who-note', 'Only Muhammadjon can read your wish. Once it’s approved, everyone sees your name and what you brought.')] : []));
  who.classList.toggle('much', (p.wish?.length ?? 0) > 80);
  who.style.cssText = up ? `left:46px;right:24px;top:${at[1] + size / 2 + 32}px` : `left:${at[0] + size / 2 + 70}px;right:32px;top:50%`;
  if (!up) who.style.marginTop = `${-Math.min(who.offsetHeight / 2 + innerHeight * 0.04, innerHeight / 2 - 16)}px`;
  $('prev').hidden = $('next').hidden = sent || pieces.filter((q) => q.guest).length < 2;
  $('share').hidden = !sent;
  // The thread runs from the piece and underlines the name.
  const n = $('who-name'), r = who.getBoundingClientRect(), y2 = r.top + n.offsetHeight + 9, x1 = r.left, x2 = x1 + n.offsetWidth;
  const [fx, fy] = up ? [at[0] - size * 0.43, at[1] + size * 0.24] : [at[0] + size * 0.47, at[1] + size * 0.12];
  const thread = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  thread.setAttribute('d', up ? `M${fx} ${fy} C${fx - 40} ${fy + 50} ${x1 - 42} ${y2 - 16} ${x1} ${y2} S${x2 - 30} ${y2 + 4} ${x2} ${y2 - 1}` : `M${fx} ${fy} C${fx + 50} ${fy + 60} ${x1 - 50} ${y2 + 14} ${x1} ${y2} S${x2 - 60} ${y2 + 5} ${x2} ${y2 - 2}`);
  thread.setAttribute('pathLength', '1');
  thread.style.stroke = p.colour;
  $('thread').replaceChildren(thread);
  if (!calm()) thread.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: 0.05 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 750, delay: sent ? 100 : 420, easing: 'cubic-bezier(.77, 0, .175, 1)', fill: 'backwards' });
}
export const openGuest = (id: string, sent = false) => { const p = pieces.find((q) => q.guest?.id === id); if (p) open(p, sent); };
function unopen() {
  on?.el.classList.remove('on');
  on = null;
  world.classList.remove('close');
  who.hidden = true;
  $('thread').replaceChildren();
}
export function close(time = 0.8) {
  const was = on;
  unopen(); bar('whole'); showWhole(time);
  was?.el.focus({ preventScroll: true });
}
function step(by: number) {
  const all = pieces.filter((p) => p.guest), i = on ? all.indexOf(on) : -1;
  if (all.length) open(all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length]);
}
$('back').addEventListener('click', () => close());
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));

// ---- choosing a place for a new piece
const held = slot.querySelector<HTMLElement>('.in-hand')!;
const size = $<HTMLInputElement>('size');
const lift = (p: Place) => { hand = p; slot.style.left = `${p.x}px`; slot.style.top = `${p.y}px`; slot.style.setProperty('--k', String((p.size ?? 100) / 100)); size.value = String(p.size ?? 100); };
/** The closest free place; at the usual size if nothing has room for a larger one. */
const placeFor = (p: Place) => near(p, taken, long) ?? near({ ...p, size: 100 }, taken, long) ?? p;
/** Lets go of it at the closest free place. */
function settleAt(p: Place) {
  const from = hand, to = placeFor({ ...p, size: hand.size }), k = (to.size ?? 100) / 100;
  lift(wanted = to);
  slot.classList.remove('lifted', 'no-room');
  if (!calm()) { const [a, b] = turned ? [-(from.y - to.y), from.x - to.x] : [from.x - to.x, from.y - to.y]; held.animate([{ translate: `${a / k}px ${b / k}px`, scale: 1.12 }, { translate: '0 0', scale: 1 }], { duration: 320, easing: 'cubic-bezier(.23, 1, .32, 1)' }); }
}
export const placeNow = () => ({ ...hand });
let sized = (_ok: boolean) => {};
/** Is told whether the piece had room for the size its guest chose. */
export const onSize = (f: typeof sized) => { sized = f; };
/** Changes its size where it lies. It may slide aside a little, and comes back when it is made smaller again. */
function resize(to: number) {
  const at = near({ ...wanted, size: Math.round(Math.max(SMALL, Math.min(LARGE, to))) }, taken, long, 130);
  lift(at ?? hand);
  sized(!!at);
}
size.addEventListener('input', () => { if (mode === 'place') resize(+size.value); });
/** Puts a piece in the guest's hand. `keep` leaves it where they had it, if that is still free. */
export function startPlacing(picture: string, keep: boolean) {
  unopen();
  mode = 'place';
  held.querySelector('img')!.src = picture;
  slot.className = 'placing';
  slot.hidden = false;
  const at = placeFor(keep ? hand : rows(taken, long)[0] ?? { x: 805, y: 92 });
  lift(wanted = at);
  world.classList.add('choosing');
  bar('placing');
  // Close enough for a finger: on a small screen with many guests that is not the whole cloth.
  const w = whole(), s = Math.max(w.s, 58 / SIZE);
  if (s <= w.s) return showWhole();
  const [x, y] = flat(at), middle: Point = [innerWidth / 2, (innerHeight - bars()) / 2];
  zoom(s, middle, { s, x: middle[0] - x * s, y: middle[1] - y * s }, middle, 0.8);
}
/** The place was taken in the meantime. Moves on to the closest free one. */
export const moveOn = () => settleAt(hand);
export function stopPlacing() { mode = 'look'; slot.hidden = true; world.classList.remove('choosing'); bar('whole'); showWhole(); }
/** From here on the slot belongs to sew() or serve(). */
export async function startSewing(): Promise<HTMLElement> {
  mode = 'sew';
  slot.className = '';
  world.classList.remove('choosing');
  world.classList.add('close');
  bar('none');
  closeOn(hand, wide(hand));
  if (!calm()) await new Promise((r) => setTimeout(r, 820));
  return slot;
}
export function doneSewing() { mode = 'look'; slot.hidden = true; }
const tapPlace = (e: MouseEvent) => { if (mode === 'place' && !dragged) settleAt(back2([e.clientX, e.clientY])); };

// ---- moving the cloth, or the piece, by hand
const down = new Map<number, Point>();
let dragged = false, start: { cam: Camera; m: Point; gap: number; size: number }, pinch = false, grip: Point | null = null;
const middle = (a: Point[]): Point => (a.length > 1 ? [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] : a[0]);
const gap = (a: Point[]) => (a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0);
const hold = () => { const a = [...down.values()]; start = { cam: { ...cam }, m: middle(a), gap: gap(a), size: hand.size ?? 100 }; };
const free = () => !on && mode !== 'sew';
view.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  if (!down.size) dragged = false;
  down.set(e.pointerId, [e.clientX, e.clientY]);
  if (!free()) return;
  const [x, y] = flat(hand), sx = cam.x + x * cam.s, sy = cam.y + y * cam.s;
  pinch = down.size === 2 && !!grip; // a second finger, while the first one holds the piece
  if (pinch) settleAt(hand);
  grip = mode === 'place' && down.size === 1 && Math.hypot(sx - e.clientX, sy - e.clientY) < Math.max(30, (wide(hand) / 2) * cam.s) ? [sx - e.clientX, sy - e.clientY - (e.pointerType === 'touch' ? 34 : 0)] : null; // a finger must not cover it
  hold();
});
addEventListener('pointermove', (e) => {
  if (!down.has(e.pointerId)) return;
  down.set(e.pointerId, [e.clientX, e.clientY]);
  if (!free()) return;
  const a = [...down.values()], m = middle(a);
  if (!dragged && a.length < 2 && Math.hypot(m[0] - start.m[0], m[1] - start.m[1]) < 8) return;
  dragged = true;
  if (pinch && a.length > 1 && start.gap) return resize((start.size * gap(a)) / start.gap);
  if (pinch) return;
  if (grip) {
    const p = back2([e.clientX + grip[0], e.clientY + grip[1]]);
    lift({ x: Math.max(0, Math.min(long, p.x)), y: Math.max(0, Math.min(900, p.y)), size: hand.size });
    slot.classList.add('lifted');
    slot.classList.toggle('no-room', !fits(hand, taken, long));
    return;
  }
  view.classList.add('moving');
  zoom(a.length > 1 && start.gap ? (start.cam.s * gap(a)) / start.gap : start.cam.s, m, start.cam, start.m);
});
for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => {
  if (!down.delete(e.pointerId)) return;
  view.classList.remove('moving');
  if (grip && dragged) settleAt(hand);
  grip = null;
  if (!down.size) pinch = false;
  if (down.size && free()) hold();
});
view.addEventListener('wheel', (e) => { e.preventDefault(); if (free()) zoom(cam.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), [e.clientX, e.clientY]); }, { passive: false });
view.addEventListener('click', (e) => {
  if (dragged || mode === 'sew') return;
  if (mode === 'place') return tapPlace(e);
  if (on) return close();
  // A tap beside a small piece still counts.
  const far = (p: Piece) => { const [x, y] = flat(p); return Math.hypot(cam.x + x * cam.s - e.clientX, cam.y + y * cam.s - e.clientY) - (p.d * cam.s) / 2; };
  const best = pieces.reduce((a, b) => (far(b) < far(a) ? b : a));
  if (far(best) < 18) open(best);
});
view.addEventListener('scroll', () => view.scrollTo(0, 0)); // focus must not scroll it
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const way: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (mode === 'place' && way[e.key] && e.target !== size) {
    e.preventDefault();
    // To the next free place that way, as it looks on the screen.
    const [a, b] = way[e.key], [dx, dy] = turned ? [b, -a] : [a, b];
    for (let n = 1; n < 400; n++) { const p = { x: hand.x + dx * n * 12, y: hand.y + dy * n * 12, size: hand.size }; if (fits(p, taken, long)) return settleAt(p); }
  } else if (on && mode === 'look') {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  }
});
addEventListener('resize', () => {
  if (mode === 'sew') closeOn(hand, wide(hand), 0);
  else if (on) open(on, !$('share').hidden);
  else if (!document.documentElement.classList.contains('tea')) showWhole(0);
  else arrive(true);
});
