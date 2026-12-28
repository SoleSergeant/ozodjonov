// The page: the guests, the form, sending a wish to the place its guest chose, names, and what happens at midnight.
import type { Place } from '../lib/places';
import { MEALS, unsaid, type Motif } from '../lib/wishes';
import { look } from './motifs';
import { openPad } from './pad';
import { serve, sew } from './sew';
import { pourTea } from './tea';
import { arrive, calm, close, doneSewing, lay, moveOn, openGuest, placeNow, startPlacing, startSewing, stopPlacing, type Guest } from './world';
import needle from './art/needle.webp';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const MIDNIGHT = new Date(2027, 0, 1); // where the visitor is
const KEY = 'new-year-wishes';

let guests: Guest[] = [], held: Place[] = [];
let picked: Motif = 'anor';
let drawing: string | undefined; // the visitor's own naqsh
const chosen = () => look({ motif: picked, drawing })!;
let busy = false;
const isMeal = (m: Motif) => (MEALS as readonly string[]).includes(m);
const panel = $<HTMLDialogElement>('panel'), names = $<HTMLDialogElement>('names'), form = $<HTMLFormElement>('wish-form'), problem = $('problem');

const saved = (): Guest[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const save = (f: Guest[]) => { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* private window */ } };
const same = (a: Place, b: Place) => a.x === b.x && a.y === b.y;

// ---- who is on the cloth
type Answer = { wishes: Guest[]; held: [number, number][] };
const ask = () => fetch('/api/wishes').then((r) => (r.ok ? (r.json() as Promise<Answer>) : Promise.reject()));
function take(answer: Answer) {
  const known = new Set(answer.wishes.map((f) => f.id)), places = (answer.held ?? []).map(([x, y]) => ({ x, y }));
  // The visitor's own wishes, for as long as they wait. The answer may be a minute old, so a new one is kept anyway.
  const mine = saved().filter((f) => f.id && f.x !== undefined && look(f) && !known.has(f.id) && (places.some((p) => same(p, f)) || Date.now() - (f.at ?? 0) < 120_000));
  save(mine);
  guests = [...answer.wishes.filter((f) => look(f)), ...mine];
  held = places.filter((p) => !mine.some((f) => same(p, f)));
}

// ---- the form
const own = $<HTMLButtonElement>('draw-own');
const kinds = { naqsh: $('pick-naqsh'), meal: $('pick-meal') };
/** Shows the naqsh or the meals, and what is picked there. */
function pick(m: Motif) {
  picked = m;
  const kind = isMeal(m) ? 'meal' : 'naqsh';
  kinds.naqsh.hidden = kind !== 'naqsh'; kinds.meal.hidden = kind !== 'meal';
  form.querySelector<HTMLInputElement>(`[name=kind][value=${kind}]`)!.checked = true;
  for (const i of form.querySelectorAll<HTMLInputElement>('[name=motif]')) i.checked = i.value === m;
  own.classList.toggle('picked', m === 'own');
  own.querySelector('img')!.src = drawing ? look({ motif: 'own', drawing })!.picture : needle.src;
  own.querySelector('span')!.textContent = drawing ? 'Change your drawing' : 'Draw your own';
  own.hidden = kind === 'meal';
  $('about').textContent = chosen().about;
}
const last: Record<string, Motif> = { naqsh: 'anor', meal: 'somsa' }; // so that going back and forth keeps the choice
for (const i of form.querySelectorAll<HTMLInputElement>('[name=motif]')) i.addEventListener('change', () => { const m = i.value as Motif; last[isMeal(m) ? 'meal' : 'naqsh'] = m; pick(m); });
for (const i of form.querySelectorAll<HTMLInputElement>('[name=kind]')) i.addEventListener('change', () => pick(last[i.value]));
own.addEventListener('click', () => openPad(drawing ?? null, (d) => { drawing = d; pick((last.naqsh = 'own')); }));
$('add').addEventListener('click', () => { problem.textContent = ''; panel.showModal(); });
$('panel-close').addEventListener('click', () => panel.close());

// ---- choosing the place, then sending
const put = $<HTMLButtonElement>('put'), hint = $('place-hint'), again = $<HTMLButtonElement>('place-back');
const HINT = 'Drag it where you like, or tap a free place.';
let placed = false; // they had it in their hand before
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const said = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
  const missing = unsaid(said('name'), said('wish'));
  problem.textContent = missing ?? '';
  if (missing) return;
  panel.close();
  hint.textContent = HINT;
  put.textContent = isMeal(picked) ? 'Set it here' : 'Sew it here';
  // Others may have come while they wrote.
  await Promise.race([ask().then((a) => { take(a); lay(guests, held); }).catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);
  startPlacing(chosen().picture, placed);
  placed = true;
  put.focus({ preventScroll: true });
});
again.addEventListener('click', () => { stopPlacing(); panel.showModal(); });
put.addEventListener('click', async () => {
  if (busy) return;
  busy = put.disabled = again.disabled = true;
  $('cloth').classList.add('sending');
  const words = Object.fromEntries(new FormData(form)) as Record<string, string>, at = placeNow();
  const data = { name: words.name, wish: words.wish, website: words.website, motif: picked, ...(picked === 'own' && { drawing }), ...at };
  try {
    const res = await fetch('/api/wishes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    if (res?.status === 409 && answer?.taken) {
      const all = (answer.taken as [number, number][]).map(([x, y]) => ({ x, y }));
      held = all.filter((p) => !guests.some((g) => same(g, p)));
      lay(guests, held);
      moveOn();
      hint.textContent = 'Someone just took that place. This is the closest free one.';
      return;
    }
    if (!res?.ok) { hint.textContent = answer?.error ?? 'Your wish wasn’t sent. Check your connection and try again.'; return; }
    const mine: Guest = { ...at, id: answer.id, name: data.name.trim(), wish: data.wish.trim(), motif: picked, drawing: picked === 'own' ? drawing : undefined, mine: true, at: Date.now() };
    save([...saved(), mine]);
    const { picture, chalk, thread } = look(mine)!;
    const slot = await startSewing();
    slot.querySelector<HTMLImageElement>('.outline')!.src = chalk;
    slot.classList.toggle('meal', !thread);
    await (thread ? sew(slot, picture, thread) : serve(slot, picture)).catch(() => {}); // sent all the same
    doneSewing();
    guests.push(mine);
    lay(guests, held);
    openGuest(mine.id, true);
    $('share').focus({ preventScroll: true });
    placed = false;
    (form.elements.namedItem('wish') as HTMLTextAreaElement).value = '';
  } finally {
    busy = put.disabled = again.disabled = false;
    $('cloth').classList.remove('sending');
  }
});
$('share').addEventListener('click', async () => {
  const link = { title: 'Help finish the cloth', url: location.origin + '/new-year' }, b = $('share');
  if (navigator.share) return void navigator.share(link).catch(() => {});
  try { await navigator.clipboard.writeText(link.url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Send to a friend'; }, 3000); } catch { b.textContent = link.url; }
});

// ---- finding a guest
const plain = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[‘’'`ʻʼ\u0300-\u036f]/g, '');
const search = $<HTMLInputElement>('search');
function list() {
  const found = guests.filter((g) => plain(g.name).includes(plain(search.value.trim()))).sort((a, b) => a.name.localeCompare(b.name));
  $('list').replaceChildren(...found.map((g) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.append(Object.assign(new Image(), { src: look(g)!.picture, alt: '' }), g.name);
    b.addEventListener('click', () => { names.close(); openGuest(g.id); });
    li.append(b);
    return li;
  }));
  if (!found.length) $('list').append(Object.assign(document.createElement('li'), { textContent: guests.length ? 'No one by that name yet.' : 'No guests yet. Be the first.' }));
}
search.addEventListener('input', list);
$('find').addEventListener('click', () => { search.value = ''; list(); names.showModal(); });
$('names-close').addEventListener('click', () => names.close());
for (const d of [panel, names]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // a tap beside it

// ---- midnight
function clock() {
  const left = +MIDNIGHT - Date.now(), line = $('midnight');
  if (left <= 0 || new URLSearchParams(location.search).has('midnight')) {
    root.classList.add('open');
    line.textContent = '2027 keldi! Dasturxonga marhamat.';
    return;
  }
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const h = left / 3_600_000;
  line.textContent = `The cloth lights up in ${h >= 48 ? say(Math.floor(h / 24), 'day') : h >= 1 ? say(Math.floor(h), 'hour') : say(Math.ceil(h * 60), 'minute')}.`;
  setTimeout(clock, Math.min(left + 50, 20_000));
}

// ---- start
const loaded = ask();
lay([], []);
pick((form.querySelector<HTMLInputElement>('[name=motif]:checked')?.value ?? 'anor') as Motif); // the browser may remember a choice
clock();
loaded.then((a) => { if (busy) return; take(a); lay(guests, held, true); if (!root.classList.contains('tea') && !root.classList.contains('busy-cloth')) close(1.2); })
  .catch(() => { $('hint').textContent = 'Couldn’t load the wishes. You can still leave yours.'; });

async function toCloth() {
  $('cloth').classList.add('coming');
  // The guest looks up from the bowl: the tea table comes closer and clears, and the cloth is behind it.
  await $('tea').animate([{ opacity: 1 }, { opacity: 0, ...(!calm() && { transform: 'scale(1.09)' }) }], { duration: calm() ? 200 : 520, easing: 'cubic-bezier(.77, 0, .175, 1)', fill: 'forwards' }).finished;
  try { sessionStorage.setItem('tea', '1'); } catch { /* private window */ }
  root.classList.remove('tea');
  $('cloth').inert = false;
  $('cloth-title').focus({ preventScroll: true });
  arrive();
}
arrive(root.classList.contains('tea')); // behind the tea it waits, close to the plov
if (root.classList.contains('tea')) {
  $('cloth').inert = true;
  // A short one, so it fits on the floor of the bowl.
  const short = loaded.then((a) => a.wishes.filter((f) => f.wish.length <= 90)).then((all) => all[Math.floor(Math.random() * all.length)] ?? null).catch(() => null);
  pourTea(short, toCloth);
}
$('tea-again').addEventListener('click', () => { try { sessionStorage.removeItem('tea'); } catch { /* private window */ } location.reload(); });
