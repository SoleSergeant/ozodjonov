// The cloth: every guest's naqsh or meal, the form, and what happens at midnight.
import { MEALS, NAQSH, type Motif } from '../lib/wishes';
import { look, motifs } from './motifs';
import { openPad } from './pad';
import { serve, sew } from './sew';
import { pourTea } from './tea';
import needle from './art/needle.webp';

type Guest = { id: string; name: string; wish: string; motif: Motif; drawing?: string; mine?: boolean };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const MIDNIGHT = new Date(2027, 0, 1); // where the visitor is
const KEY = 'new-year-wishes';

// ---- where each wish goes on a wide screen, in the units of the drawing (1440 wide), and the chalk that waits there
type Ready = keyof typeof motifs;
const FIRST: [number, number, Ready][] = [
  [800, 95, 'anor'], [925, 85, 'somsa'], [868, 222, 'bodom'], [990, 232, 'shox'], [795, 340, 'kalampir'], [915, 365, 'oy'],
  [1000, 480, 'anor'], [812, 478, 'shox'], [905, 575, 'manti'], [812, 690, 'bodom'], [990, 680, 'kalampir'], [905, 790, 'oy'],
];
const CHALK: Ready[] = [...NAQSH, 'somsa'];
/** After the first twelve: rows of six and five below the table, for as long as wishes keep coming. */
function place(i: number): { x: number; y: number; row: number; motif: Ready } {
  if (i < FIRST.length) return { x: FIRST[i][0], y: FIRST[i][1], row: 0, motif: FIRST[i][2] };
  const n = i - FIRST.length, pair = Math.floor(n / 11), k = n % 11, odd = k >= 6;
  const row = pair * 2 + (odd ? 2 : 1);
  return { x: odd ? 180 + (k - 6) * 175 : 92 + k * 175, y: 865 + row * 175, row, motif: CHALK[(i * 5) % 6] };
}

let guests: Guest[] = [];
let arriving = false; // the wishes come in one after another, once
let picked: Motif = 'anor';
let drawing: string | undefined; // the visitor's own naqsh
const chosen = () => look({ motif: picked, drawing })!;
let busy = false;
const isMeal = (m: Motif) => (MEALS as readonly string[]).includes(m);
const list = $('places'), slot = $('slot'), card = $('card'), form = $<HTMLFormElement>('wish-form'), thanks = $('thanks'), problem = $('problem');

const saved = (): Guest[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const save = (f: Guest[]) => { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* private window */ } };

const picture = (src: string) => Object.assign(new Image(), { src, alt: '', width: 110, height: 110, draggable: false });
const owner = (f: Guest) => `${f.name}${/s$/i.test(f.name) ? '’' : '’s'} ${look(f)!.name}`;
const spot = (el: HTMLElement, i: number) => {
  const p = place(i);
  el.style.setProperty('--x', String(p.x)); el.style.setProperty('--y', String(p.y));
  el.style.setProperty('--turn', `${((i * 47) % 25) - 12}deg`); el.style.setProperty('--i', String(i % 40));
};

function draw() {
  const next = guests.length;
  const items = guests.map((f, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', owner(f));
    b.append(picture(look(f)!.picture));
    b.addEventListener('click', () => open(f, li));
    li.className = arriving ? 'placed arriving' : 'placed';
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
  $('count').textContent = next === 0 ? 'Leave the first wish' : next === 1 ? '1 wish. Tap to read it.' : `${next} wishes. Tap one to read it.`;
  setSlot();
}
function setSlot() {
  spot(slot, guests.length);
  slot.style.setProperty('--turn', '0deg');
  slot.classList.toggle('meal', isMeal(picked));
  slot.querySelector<HTMLImageElement>('.outline')!.src = chosen().chalk;
  const canvas = slot.querySelector('canvas')!;
  canvas.width = canvas.width; // wipes it
}

// ---- reading a wish
let opened: HTMLElement | null = null;
function open(f: Guest, li: HTMLElement) {
  close();
  $('card-wish').textContent = f.wish;
  $('card-name').textContent = owner(f);
  $('card-note').hidden = !f.mine;
  li.append(card);
  card.hidden = false;
  // Above it, unless there is no room there.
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
const send = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const own = $<HTMLButtonElement>('draw-own');
const rows = { naqsh: $('pick-naqsh'), meal: $('pick-meal') };
/** Shows the naqsh or the meals, and what is picked there. */
function pick(m: Motif) {
  picked = m;
  const kind = isMeal(m) ? 'meal' : 'naqsh';
  rows.naqsh.hidden = kind !== 'naqsh'; rows.meal.hidden = kind !== 'meal';
  form.querySelector<HTMLInputElement>(`[name=kind][value=${kind}]`)!.checked = true;
  for (const i of form.querySelectorAll<HTMLInputElement>('[name=motif]')) i.checked = i.value === m;
  own.classList.toggle('picked', m === 'own');
  own.querySelector('img')!.src = drawing ? look({ motif: 'own', drawing })!.picture : needle.src;
  own.querySelector('span')!.textContent = drawing ? 'Change your drawing' : 'Draw your own';
  own.hidden = kind === 'meal';
  $('about').textContent = chosen().about;
  if (!busy) { send.textContent = ready(); setSlot(); }
}
const ready = () => (isMeal(picked) ? 'Bring it' : 'Sew it in');
const last: Record<string, Motif> = { naqsh: 'anor', meal: 'somsa' }; // so that going back and forth keeps the choice
for (const i of form.querySelectorAll<HTMLInputElement>('[name=motif]')) i.addEventListener('change', () => { const m = i.value as Motif; last[isMeal(m) ? 'meal' : 'naqsh'] = m; pick(m); });
for (const i of form.querySelectorAll<HTMLInputElement>('[name=kind]')) i.addEventListener('change', () => pick(last[i.value]));
own.addEventListener('click', () => openPad(drawing ?? null, (d) => { drawing = d; pick((last.naqsh = 'own')); }));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  problem.textContent = '';
  send.disabled = true;
  send.textContent = isMeal(picked) ? 'Bringing it…' : 'Threading…';
  const data: Record<string, string> = { ...(Object.fromEntries(new FormData(form)) as Record<string, string>), motif: picked, ...(picked === 'own' && { drawing: drawing! }) };
  try {
    const res = await fetch('/api/wishes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    if (!res?.ok) { problem.textContent = answer?.error ?? 'Your wish wasn’t sent. Check your connection and try again.'; return; }
    const mine: Guest = { id: answer.id, name: data.name.trim(), wish: data.wish.trim(), motif: data.motif as Motif, drawing: data.drawing, mine: true };
    save([...saved(), mine]);
    const { name, picture: src, thread } = look(mine)!;
    send.textContent = thread ? 'Sewing…' : 'Bringing it…';
    if (picked !== mine.motif || drawing !== data.drawing) { picked = mine.motif; drawing = mine.drawing ?? drawing; setSlot(); } // they went on choosing while it was sent
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    slot.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    await (thread ? sew(slot, src, thread) : serve(slot, src));
    guests.push(mine);
    draw();
    // On a phone the finished one stays in the close-up. On a wide screen the slot has moved on to the next place.
    if (matchMedia('(max-width: 860px)').matches) {
      slot.querySelector<HTMLImageElement>('.outline')!.src = src;
      slot.classList.add('done');
    }
    $('thanks-title').textContent = thread ? `Your ${name} is in the cloth` : `Your ${name} is on the table`;
    form.hidden = $('cloth-title').hidden = true;
    thanks.hidden = false;
    $('thanks-title').focus({ preventScroll: true });
    (form.elements.namedItem('wish') as HTMLTextAreaElement).value = '';
  } catch {
    problem.textContent = 'Your wish was sent, but it couldn’t be drawn. Reload the page to see it.';
  } finally {
    busy = false;
    send.disabled = false;
    send.textContent = ready();
  }
});
$('again').addEventListener('click', () => { thanks.hidden = true; form.hidden = $('cloth-title').hidden = false; slot.classList.remove('done'); pick(picked); form.querySelector<HTMLInputElement>('[name=kind]:checked')!.focus(); });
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
    line.textContent = 'Yangi yilingiz muborak! Happy 2027.';
    return;
  }
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const h = left / 3_600_000;
  line.textContent = `The cloth lights up in ${h >= 48 ? say(Math.floor(h / 24), 'day') : h >= 1 ? say(Math.floor(h), 'hour') : say(Math.ceil(h * 60), 'minute')}.`;
  setTimeout(clock, Math.min(left + 50, 20_000));
}

// ---- start
const loaded = fetch('/api/wishes').then((r) => (r.ok ? r.json() : Promise.reject())).then((d: { wishes: Guest[] }) => d.wishes);
draw();
pick((form.querySelector<HTMLInputElement>('[name=motif]:checked')?.value ?? 'anor') as Motif); // the browser may remember a choice
clock();
loaded.then((all) => {
  const known = new Set(all.map((f) => f.id));
  // The visitor's own wishes, for as long as they are waiting (the owner may also decline one: forget it after a while).
  const waiting = saved().filter((f) => f.id && look(f) && !known.has(f.id)).slice(-5);
  save(waiting);
  if (busy) return;
  guests = [...all.filter((f) => look(f)), ...waiting];
  arriving = true; draw(); arriving = false;
}).catch(() => { $('count').textContent = 'Couldn’t load the wishes. You can still leave yours.'; });

async function toCloth() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('cloth').classList.add('coming');
  // The guest looks up from the bowl: the tea table comes closer and clears, and the cloth is behind it.
  await $('tea').animate([{ opacity: 1 }, { opacity: 0, ...(!calm && { transform: 'scale(1.09)' }) }], { duration: calm ? 200 : 520, easing: 'cubic-bezier(.77, 0, .175, 1)', fill: 'forwards' }).finished;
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
