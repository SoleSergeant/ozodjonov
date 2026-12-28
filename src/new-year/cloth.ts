// The cloth: everyone's flowers, the form, and what happens at midnight.
import type { Motif } from '../lib/wishes';
import { motifs } from './motifs';
import { sew } from './sew';
import { pourTea } from './tea';

type Flower = { id: string; name: string; wish: string; motif: Motif; mine?: boolean };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const MIDNIGHT = new Date(2027, 0, 1); // where the visitor is
const KEY = 'new-year-wishes';

// ---- where each flower goes on a wide screen, in the units of the drawing (1440 wide)
const FIRST: [number, number, Motif][] = [
  [800, 95, 'anor'], [925, 85, 'lola'], [868, 222, 'bodom'], [990, 232, 'gul'], [795, 340, 'kalampir'], [915, 365, 'anor'],
  [1000, 480, 'gul'], [812, 478, 'lola'], [905, 575, 'gul'], [812, 690, 'bodom'], [990, 680, 'kalampir'], [905, 790, 'anor'],
];
const KINDS = Object.keys(motifs) as Motif[];
/** After the first twelve: rows of six and five below the table, for as long as wishes keep coming. */
function place(i: number): { x: number; y: number; row: number; motif: Motif } {
  if (i < FIRST.length) return { x: FIRST[i][0], y: FIRST[i][1], row: 0, motif: FIRST[i][2] };
  const n = i - FIRST.length, pair = Math.floor(n / 11), k = n % 11, odd = k >= 6;
  const row = pair * 2 + (odd ? 2 : 1);
  return { x: odd ? 180 + (k - 6) * 175 : 92 + k * 175, y: 865 + row * 175, row, motif: KINDS[(i * 3) % 5] };
}

let flowers: Flower[] = [];
let picked: Motif = 'anor';
let busy = false;
const list = $('flowers'), slot = $('slot'), card = $('card'), form = $<HTMLFormElement>('wish-form'), thanks = $('thanks'), problem = $('problem');

const saved = (): Flower[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const save = (f: Flower[]) => { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* private window */ } };

const picture = (src: string) => Object.assign(new Image(), { src, alt: '', width: 110, height: 110, draggable: false });
const owner = (f: Flower) => `${f.name}${/s$/i.test(f.name) ? '’' : '’s'} ${motifs[f.motif].name}`;
const spot = (el: HTMLElement, i: number) => {
  const p = place(i);
  el.style.setProperty('--x', String(p.x)); el.style.setProperty('--y', String(p.y));
  el.style.setProperty('--turn', `${((i * 47) % 25) - 12}deg`); el.style.setProperty('--i', String(i % 40));
};

function draw() {
  const next = flowers.length;
  const items = flowers.map((f, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', owner(f));
    b.append(picture(motifs[f.motif].sewn));
    b.addEventListener('click', () => open(f, li));
    li.className = 'flower';
    li.append(b);
    spot(li, i);
    return li;
  });
  // Chalk outlines for the guests still to come: the rest of the first twelve, or of the last pair of rows.
  let end = Math.max(FIRST.length, next + 1);
  while (end > FIRST.length && (end - FIRST.length) % 11) end++;
  for (let i = next; i < end; i++) {
    const li = document.createElement('li');
    li.className = i === next ? 'chalk next' : 'chalk';
    li.setAttribute('aria-hidden', 'true');
    li.append(picture(motifs[place(i).motif].chalk));
    spot(li, i);
    items.push(li);
  }
  list.replaceChildren(...items);
  root.style.setProperty('--rows', String(place(end - 1).row));
  root.classList.toggle('long', end > FIRST.length);
  root.style.setProperty('--long', end > FIRST.length ? '1' : '0');
  $('count').textContent = next === 0 ? 'Nobody has sewn here yet. Yours would be the first flower.' : `${next} ${next === 1 ? 'flower' : 'flowers'} so far. Touch one to read its wish.`;
  setSlot();
}
function setSlot() {
  spot(slot, flowers.length);
  slot.style.setProperty('--turn', '0deg');
  slot.querySelector<HTMLImageElement>('.outline')!.src = motifs[picked].chalk;
  const canvas = slot.querySelector('canvas')!;
  canvas.width = canvas.width; // wipes it
}

// ---- reading a wish
let opened: HTMLElement | null = null;
function open(f: Flower, li: HTMLElement) {
  close();
  $('card-wish').textContent = f.wish;
  $('card-name').textContent = owner(f);
  $('card-note').hidden = !f.mine;
  li.append(card);
  card.hidden = false;
  // Above the flower, unless there is no room there.
  card.classList.toggle('below', li.getBoundingClientRect().top < card.offsetHeight + 20);
  card.classList.toggle('to-left', innerWidth - li.getBoundingClientRect().right < 120);
  opened = li;
  li.classList.add('read');
}
function close() {
  if (!opened) return;
  opened.classList.remove('read');
  opened = null;
  card.hidden = true;
  $('scene').append(card); // kept out of the list, which is drawn again later
}
document.addEventListener('click', (e) => { if (opened && !opened.contains(e.target as Node)) close(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && opened) { const b = opened.querySelector('button'); close(); b?.focus(); } });
$('card-close').addEventListener('click', close);

// ---- leaving a wish
for (const input of form.querySelectorAll<HTMLInputElement>('[name=motif]')) {
  input.addEventListener('change', () => { picked = input.value as Motif; $('about').textContent = motifs[picked].about; if (!busy) setSlot(); });
  if (input.checked) { picked = input.value as Motif; $('about').textContent = motifs[picked].about; } // the browser may remember a choice
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  problem.textContent = '';
  const button = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  button.disabled = true;
  button.textContent = 'Threading the needle…';
  const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
  try {
    const res = await fetch('/api/wishes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    if (!res?.ok) { problem.textContent = answer?.error ?? 'Your wish wasn’t sent. Check your connection and try again.'; return; }
    const mine: Flower = { id: answer.id, name: data.name.trim(), wish: data.wish.trim(), motif: data.motif as Motif, mine: true };
    save([...saved(), mine]);
    button.textContent = 'Sewing…';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    slot.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    await sew(slot, motifs[mine.motif].sewn, motifs[mine.motif].thread);
    flowers.push(mine);
    draw();
    // On a phone the finished flower stays in the close-up.
    slot.querySelector<HTMLImageElement>('.outline')!.src = motifs[mine.motif].sewn;
    slot.classList.add('done');
    $('thanks-title').textContent = `Your ${motifs[mine.motif].name} is in the cloth`;
    form.hidden = $('cloth-title').hidden = true;
    thanks.hidden = false;
    $('thanks-title').focus({ preventScroll: true });
    (form.elements.namedItem('wish') as HTMLTextAreaElement).value = '';
  } catch {
    problem.textContent = 'Your wish was sent, but the flower couldn’t be drawn. Reload the page to see it.';
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent = 'Sew it into the cloth';
  }
});
$('again').addEventListener('click', () => { thanks.hidden = true; form.hidden = $('cloth-title').hidden = false; slot.classList.remove('done'); setSlot(); form.querySelector<HTMLInputElement>('[name=motif]:checked')?.focus(); });
$('share').addEventListener('click', async () => {
  const link = { title: 'Help finish the cloth', url: location.origin + '/new-year' };
  if (navigator.share) return void navigator.share(link).catch(() => {});
  try { await navigator.clipboard.writeText(link.url); $('share').textContent = 'Link copied'; } catch { $('share').textContent = link.url; }
});

// ---- midnight
function clock() {
  const left = +MIDNIGHT - Date.now(), line = $('midnight');
  if (left <= 0 || new URLSearchParams(location.search).has('midnight')) {
    root.classList.add('open');
    line.textContent = 'Yangi yilingiz muborak! It is 2027, and every flower is open.';
    return;
  }
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const h = left / 3_600_000;
  line.textContent = `Every flower opens at midnight on New Year’s Eve, in ${h >= 48 ? say(Math.floor(h / 24), 'day') : h >= 1 ? say(Math.floor(h), 'hour') : say(Math.ceil(h * 60), 'minute')}.`;
  setTimeout(clock, Math.min(left + 50, 20_000));
}

// ---- start
const loaded = fetch('/api/wishes').then((r) => (r.ok ? r.json() : Promise.reject())).then((d: { wishes: Flower[] }) => d.wishes);
draw();
clock();
loaded.then((all) => {
  const known = new Set(all.map((f) => f.id));
  // The visitor's own wishes, for as long as they are waiting (the owner may also decline one: forget it after a while).
  const waiting = saved().filter((f) => f.id && motifs[f.motif] && !known.has(f.id)).slice(-5);
  save(waiting);
  if (busy) return;
  flowers = [...all.filter((f) => motifs[f.motif]), ...waiting];
  draw();
}).catch(() => { $('count').textContent = 'The other wishes couldn’t be loaded. You can still leave yours.'; });

function toCloth() {
  try { sessionStorage.setItem('tea', '1'); } catch { /* private window */ }
  root.classList.remove('tea');
  $('cloth').inert = false;
  scrollTo(0, 0);
  $('cloth-title').focus({ preventScroll: true });
}
if (root.classList.contains('tea')) {
  $('cloth').inert = true;
  // A short one, so it fits on the floor of the bowl.
  const short = loaded.then((all) => all.filter((f) => f.wish.length <= 90)).then((all) => all[Math.floor(Math.random() * all.length)] ?? null).catch(() => null);
  pourTea(short, toCloth);
}
$('tea-again').addEventListener('click', () => { try { sessionStorage.removeItem('tea'); } catch { /* private window */ } location.reload(); });
