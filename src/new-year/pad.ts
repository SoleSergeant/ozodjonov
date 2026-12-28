// The drawing pad: a guest's own naqsh, drawn with thread.
import { marks, pack, SIZE, unpack, type Drawing, type Fold, type Line } from './own';

const $ = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;
const MOST_POINTS = 400, MOST_LINES = 60; // DRAWING_MAX in src/lib/wishes.ts has room for this
const STEP = 1.6, EDGE = 51; // units between two points, and how far from the middle a line may go

/** Opens the pad with an earlier drawing or an empty cloth. `done` gets the new one; closing the pad changes nothing. */
export function openPad(before: string | null, done: (drawing: string) => void) {
  const pad = $<HTMLDialogElement>('pad'), sheet = $<SVGSVGElement>('pad-sheet'), art = $<SVGGElement>('pad-art');
  const use = $<HTMLButtonElement>('pad-use'), undo = $<HTMLButtonElement>('pad-undo'), clear = $<HTMLButtonElement>('pad-clear'), note = $<HTMLElement>('pad-note');
  const drawing: Drawing = (before && unpack(before)) || { fold: 'r', lines: [] };
  const gone = new AbortController(), on = { signal: gone.signal };
  let line: Line | null = null, finger = -1, waiting = false;
  const points = () => drawing.lines.reduce((sum, l) => sum + l.points.length, 0);
  const full = () => points() >= MOST_POINTS || drawing.lines.length >= MOST_LINES;
  const show = () => {
    waiting = false;
    art.innerHTML = drawing.lines.length ? marks(drawing) : '';
    sheet.dataset.fold = drawing.fold;
    use.disabled = undo.disabled = clear.disabled = !drawing.lines.length;
    note.textContent = full() ? 'The thread has run out. Undo a line to draw more.' : drawing.lines.length ? '' : 'Draw here with your finger or mouse.';
  };
  const later = () => { if (!waiting) { waiting = true; requestAnimationFrame(show); } };
  const add = (e: PointerEvent) => {
    const box = sheet.getBoundingClientRect();
    let x = ((e.clientX - box.left) / box.width) * SIZE - SIZE / 2, y = ((e.clientY - box.top) / box.height) * SIZE - SIZE / 2;
    const far = Math.hypot(x, y);
    if (far > EDGE) { x *= EDGE / far; y *= EDGE / far; }
    x += SIZE / 2; y += SIZE / 2;
    const last = line!.points.at(-1);
    if (points() < MOST_POINTS && (!last || Math.hypot(x - last[0], y - last[1]) >= STEP)) line!.points.push([x, y]);
  };

  sheet.addEventListener('pointerdown', (e) => {
    if (line || e.button || full()) return;
    e.preventDefault();
    finger = e.pointerId;
    sheet.setPointerCapture(finger);
    line = { thread: Number(pad.querySelector<HTMLInputElement>('[name=thread]:checked')!.value), points: [] };
    drawing.lines.push(line);
    add(e); later();
  }, on);
  sheet.addEventListener('pointermove', (e) => {
    if (!line || e.pointerId !== finger) return;
    const all = e.getCoalescedEvents?.() ?? [];
    for (const one of all.length ? all : [e]) add(one);
    later();
  }, on);
  const lift = (e: PointerEvent) => { if (e.pointerId === finger) { line = null; finger = -1; } };
  sheet.addEventListener('pointerup', lift, on);
  sheet.addEventListener('pointercancel', lift, on);
  undo.addEventListener('click', () => { drawing.lines.pop(); show(); }, on);
  clear.addEventListener('click', () => { drawing.lines = []; show(); }, on);
  for (const i of pad.querySelectorAll<HTMLInputElement>('[name=fold]')) {
    i.checked = i.value === drawing.fold;
    i.addEventListener('change', () => { drawing.fold = i.value as Fold; show(); }, on);
  }
  use.addEventListener('click', () => { const text = pack(drawing); pad.close(); done(text); }, on);
  $('pad-cancel').addEventListener('click', () => pad.close(), on);
  pad.addEventListener('close', () => gone.abort(), on);
  show();
  pad.showModal();
}
