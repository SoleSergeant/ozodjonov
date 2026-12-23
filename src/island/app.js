// Entries, saving and the controls around the world.
import { World } from './world.js';
import { MOODS, SAMPLE_LINES } from './sample.js';
import { store } from './store.js';

{
const $ = id => document.getElementById(id), show = (id, on) => { $(id).hidden = !on; };
const DAYS = 365, UTC0 = Date.UTC(2027, 0, 1);
const idOf = i => { const d = World.dateOf(i); return `2027-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const idxOf = id => { const m = /^2027-(\d\d)-(\d\d)$/.exec(id); if (!m) return -1; const i = Math.round((Date.UTC(2027, m[1] - 1, +m[2]) - UTC0) / 864e5); return i >= 0 && i < DAYS && idOf(i) === id ? i : -1; };
const todayIdx = () => { const d = new Date(); return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - UTC0) / 864e5); };
const nice = (i, o = { weekday: sample ? undefined : 'long', day: 'numeric', month: 'long' }) => World.dateOf(i).toLocaleDateString('en-GB', o);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let tried = false, col = null, assets = null, state = 'loading', mine = [], wish = '', sample = null, day = 0, editing = false, editSeed = false, pics = [], busy = false, selected = null, lastToday = todayIdx(), justSaved = null;
const entries = () => sample || mine;
const MAX = 8, src = p => p.url || '/api/island/photo/' + p.id, withPics = () => entries().filter(e => e.pics.length);
const put = (e, p) => { e.pics = p; e.thumb = p[0] && p[0].thumb; e.more = p.length > 1; return e; };

/* ---------- static bits ---------- */
$('months').innerHTML = 'JFMAMJJASOND'.split('').map(m => `<span>${m}</span>`).join('');
$('moods').innerHTML = Object.entries(MOODS).map(([k, [n, c]], i) => `<label><input type="radio" name="mood" id="m-${k}" value="${k}"${i ? '' : ' checked'}><span><i style="background:${c}"></i>${n}</span></label>`).join('');
const kind = () => document.querySelector('[name=kind]:checked').value, mood = () => document.querySelector('[name=mood]:checked').value;
const HINTS = { win: 'A win grows a tree', moment: 'A moment lights a lantern', mood: '' };
const kindUI = () => { show('moods', kind() === 'mood'); $('hint').textContent = HINTS[kind()]; measure(); };
document.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', kindUI));
const say = t => { $('msg').textContent = t || ''; measure(); };
function measure() { const h = ($('dock').offsetHeight || $('card').offsetHeight) + 28; document.documentElement.style.setProperty('--dock', h + 'px'); if (World.ok && measure.h !== h) { measure.h = h; World.dock(h); } }
const ro = new ResizeObserver(() => measure()); ro.observe($('dock'));

/* ---------- drawing the page from state ---------- */
function rebuild() { if (World.ok) World.build(entries(), sample ? 'sample' : wish, sample ? 365 : todayIdx()); list(); render(); }
function render() {
  const n = mine.length, td = todayIdx(), pre = td < 0;
  $('status').textContent = sample ? `${plural(sample.length, 'day')} grown` : state === 'loading' ? 'Opening your island…' : state === 'off' ? 'Not connected' :
    pre ? `${plural(-td, 'day')} until the first one` : n ? `${plural(n, 'day')} grown${td < DAYS ? `, ${plural(DAYS - 1 - td, 'day')} still to come` : ''}` : td < DAYS ? 'Nothing here yet. Today is a good start.' : 'The year is over, but you can still fill it in.';
  show('sample-bar', !!sample); show('sample', !sample && n < 3); show('fly', entries().length > 0); show('again', withPics().length > 0); $('sample-text').textContent = tried ? 'Your own photos, on the days you took them. They are only in this browser and will be gone when you leave.' : 'A sample year with made-up days. Try it with your own photos from any year. Nothing here is saved.';
  const live = !sample && state === 'ready', seedNow = live && (editSeed || (pre && !wish)), showDay = live && !pre && !editSeed, has = mine.find(e => e.i === day);
  show('seed-form', seedNow);
  let note = '', act = '', fn = null;
  if (!sample && state === 'off') note = 'Your island can’t be saved right now, because the site’s database isn’t connected.';
  else if (!sample && state === 'slow') note = 'Still trying to reach your saved days. Check your connection. The page will carry on by itself.';
  else if (live && pre && wish && !editSeed) { note = `“${wish}” is planted at the summit. It grows a little with every day you add, starting 1 January.`; act = 'Change it'; fn = () => { editSeed = true; $('seed').value = wish; render(); $('seed').focus(); }; }
  else if (showDay && has && !editing) { note = `${day === td ? 'Today' : nice(day)}: “${has.line || 'a photo'}”`; act = 'Edit'; fn = () => edit(day); }
  show('note', !!note); $('note-text').textContent = note; show('note-act', !!act); $('note-act').textContent = act; $('note-act').onclick = fn;
  const form = showDay && (!has || editing); show('day-form', form);
  // a day that already grew still lets you reach the others
  $('note').append(...(note && showDay && has && !editing ? [document.querySelector('.date')] : [])); if (form) document.querySelector('#day-form .top').append(document.querySelector('.date'));
  if (showDay) { $('day-label').textContent = day === td ? `Today, ${nice(day)}` : nice(day); $('date').value = idOf(day); $('date').max = idOf(Math.min(364, td)); }
  $('day-save').textContent = busy ? 'Saving…' : editing ? 'Save' : 'Grow it'; $('day-save').disabled = $('seed-save').disabled = busy;
  show('day-cancel', editing); show('photo-btn', !!assets); show('batch-btn', !!assets && !editing && !pics.length); strip();
  view(); kindUI();
}
function view() { const w = World.ok; show('home', w && !World.overview); $('year').hidden = !w; $('fly').textContent = w && World.mode === 'path' ? (World.playing ? 'Pause' : 'Fly on') : 'Fly through'; if (!w || World.mode !== 'path') show('caption', false); }

/* ---------- list ---------- */
function list() {
  const q = $('search').value.trim().toLowerCase(), rows = entries().filter(e => !q || (e.line + ' ' + e.kind + ' ' + nice(e.i)).toLowerCase().includes(q));
  $('list').replaceChildren(...rows.slice().reverse().map(e => { const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('b'), s = document.createElement('span'); d.textContent = nice(e.i, { day: 'numeric', month: 'short' }); s.textContent = e.line || 'A photo'; b.append(d, s); b.onclick = () => { if (innerWidth < 900) show('journal', false); open(e); }; li.append(b); return li; }));
  if (!rows.length) { const p = document.createElement('p'); p.textContent = q ? 'No day matches that.' : 'Each day you add will be listed here.'; $('list').append(p); }
}
$('search').addEventListener('input', list);
$('journal-open').onclick = () => { const on = $('journal').hidden; show('journal', on); if (on) space(); show('card', false); if (on) $('search').focus(); };
$('journal-close').onclick = () => { show('journal', false); $('journal-open').focus(); };

/* ---------- one day's card ---------- */
function open(o, quiet) {
  if (!o) { show('card', false); selected = null; return; }
  if (o.wish) { if (!sample && state === 'ready') { editSeed = true; $('seed').value = wish; render(); } World.focus(o); return; }
  const live = (World.ok && World.items().find(x => x.i === o.i)) || o; selected = o.i; if (!quiet && o.pics.length) return step1(live); if (World.ok && live.pos) World.focus(live);
  $('card-date').textContent = nice(o.i) + (o.kind === 'mood' && MOODS[o.mood] ? `, ${MOODS[o.mood][0].toLowerCase()}` : ''); $('card-line').textContent = o.line;
  const im = $('card-photo'); show('card-photo', !!o.thumb); if (o.thumb) { im.alt = `Step inside ${nice(o.i)}`; im.onerror = () => { im.onerror = null; im.src = o.thumb; }; im.src = src(o.pics[0]); im.onclick = () => step1(live); }
  const k = entries().findIndex(e => e.i === o.i); $('card-prev').disabled = k <= 0; $('card-next').disabled = k >= entries().length - 1;
  show('card-edit', !sample); show('card-del', !sample); $('card-del').textContent = 'Remove'; show('card', true); view();
}
const step = d => { const l = entries(), k = l.findIndex(e => e.i === selected); if (l[k + d]) open(l[k + d]); };
$('card-prev').onclick = () => step(-1); $('card-next').onclick = () => step(1); $('card-close').onclick = () => open(null);
$('card-edit').onclick = () => { const i = selected; open(null); edit(i); };
$('card-del').onclick = async () => {
  if ($('card-del').textContent === 'Remove') { $('card-del').textContent = 'Remove this day?'; return; }
  const e = mine.find(x => x.i === selected); if (!e || !col || busy) return; busy = true;
  try { await col.remove(idOf(e.i)); drop(e.pics); open(null); say(''); } catch (x) { say('That day could not be removed. Try again in a moment.'); }
  busy = false; render();
};
addEventListener('keydown', e => { if (!$('inside').hidden) { if (e.key === 'Escape') leave(); else if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); else return; return e.preventDefault(); } if (e.key === 'Escape') { if (!$('journal').hidden) show('journal', false); else open(null); } });

/* ---------- writing a day ---------- */
const clearForm = () => { $('line').value = ''; pics = []; editing = false; $('k-win').checked = true; };
function edit(i) { const e = mine.find(x => x.i === i); clearForm(); day = i; editSeed = false; if (e) { editing = true; pics = e.pics.slice(); $('line').value = e.line; $('k-' + e.kind).checked = true; if (e.mood && $('m-' + e.mood)) $('m-' + e.mood).checked = true; } say(''); render(); $('line').focus(); }
$('day-cancel').onclick = () => { clearForm(); say(''); render(); };
$('date').addEventListener('change', () => { const i = idxOf($('date').value); if (i < 0 || i > todayIdx()) { $('date').value = idOf(day); return; } if (editing) clearForm(); day = i; say(''); render(); });
const drop = l => { for (const p of l) if (p.id && assets) assets.delete(p.id).catch(() => {}); };
function strip() { show('strip', pics.length > 0); $('strip').replaceChildren(...pics.map((p, k) => { const b = document.createElement('button'), im = document.createElement('img'), x = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-label', `Remove photo ${k + 1}`); im.src = p.thumb; im.alt = ''; x.textContent = '×'; b.append(im, x); b.onclick = () => { pics.splice(k, 1); render(); }; return b; })); }
async function shrink(file) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); }
  const draw = (w, h, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h); return c; };
  const W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1, 1600 / Math.max(W, H)), s = Math.min(W, H);
  const blob = await new Promise(r => draw(Math.round(W * k), Math.round(H * k), 0, 0, W, H).toBlob(r, 'image/jpeg', .84)); if (!blob) throw 0;
  return { blob, thumb: draw(102, 102, (W - s) / 2, (H - s) / 2, s, s).toDataURL('image/jpeg', .72), url: URL.createObjectURL(blob) };
}
// An uploaded photo keeps its id, so trying again after a failed save doesn't upload it twice.
const discard = l => { drop(l); for (const p of l) delete p.id; };
const uploadAll = async list => { const out = [], fresh = []; try { for (const p of list) { if (!p.id) { p.id = (await assets.upload(p.blob)).id; fresh.push(p); } out.push({ id: p.id, thumb: p.thumb }); } } catch (e) { discard(fresh); throw e; } return { out, fresh }; };
$('photo').addEventListener('change', async () => { const files = [...$('photo').files]; $('photo').value = ''; let bad = 0; for (const f of files) { if (pics.length >= MAX) { say(`A day holds up to ${MAX} photos.`); break; } try { pics.push(await shrink(f)); } catch (e) { bad++; } strip(); } if (bad) say(`${plural(bad, 'picture')} could not be opened. Try JPEG or PNG.`); render(); });
const why = e => e && e.code === 'full' ? 'Your island’s storage is full. Remove a day or a photo to make room.' : 'That did not save. Your words are still here, so try again in a moment.';
$('day-form').addEventListener('submit', async ev => {
  ev.preventDefault(); if (busy || !col) return; const line = $('line').value.trim(), i = day, old = mine.find(e => e.i === i);
  if (!line && !pics.length) { say('Write one line first, or add a photo.'); $('line').focus(); return; }
  busy = true; say(''); render(); let up = [];
  try {
    const doc = { line, kind: kind(), at: new Date().toISOString() }; if (doc.kind === 'mood') doc.mood = mood();
    const r = await uploadAll(pics); up = r.fresh; if (r.out.length) doc.photos = r.out;
    justSaved = i; await col.set(idOf(i), doc);
    if (old) drop(old.pics.filter(p => !r.out.some(q => q.id === p.id)));
    clearForm(); const e = mine.find(x => x.i === i); if (e && World.ok) { const o = World.items().find(x => x.i === i); World.focus(o || e); World.grow(i); }
  } catch (e) { if (e.refused) discard(up); say(why(e)); }
  justSaved = null; busy = false; render();
});
$('seed-form').addEventListener('submit', async ev => { ev.preventDefault(); const v = $('seed').value.trim(); if (busy || !col) return; if (!v) { say('Write one line to plant.'); return; } busy = true; say(''); render();
  try { await col.set('seed', { line: v, at: new Date().toISOString() }); wish = v; editSeed = false; $('seed').value = ''; rebuild(); if (World.ok) World.focus({ pos: [0, 16.5, 0], wish: true }); } catch (e) { say(why(e)); } busy = false; render(); });

/* ---------- moving through the year ---------- */
let capAt = 0, capI = -1;
function caption(t, force) { const l = entries().filter(e => e.i <= t + .5 && e.i > t - 12); if (!l.length) { if (force) { capI = -1; show('caption', false); } return; } const e = l[l.length - 1]; if (e.i === capI && !$('caption').hidden) return; if (!force && performance.now() - capAt < 2300) return; capAt = performance.now(); capI = e.i; const ci = $('caption').querySelector('img'); ci.hidden = !e.pics.length; if (e.pics.length) ci.src = src(e.pics[0]); $('caption').querySelector('b').textContent = nice(e.i, { day: 'numeric', month: 'long' }); $('caption').lastChild.textContent = e.line; show('caption', true); }
if (World.ok) {
  World.on({ view, tap: o => open(o), t: t => { $('scrub').value = t; caption(t); }, end: () => { setTimeout(() => { if (World.mode === 'path' && !World.playing) World.home(); }, 2600); view(); } });
  $('fly').onclick = () => { open(null); if (World.playing) { World.pause(); return view(); } const l = entries(), last = l[l.length - 1].i, first = l[0].i; if (World.mode === 'path' && World.t < last - 1) World.fly(World.t, last); else World.fly(Math.max(-3, first - 6), last); capAt = 0; caption(World.t, true); };
  $('scrub').addEventListener('input', () => { open(null); World.scrub(+$('scrub').value); caption(+$('scrub').value, true); });
  $('home').onclick = () => { open(null); World.home(); };
  const time = n => { World.setTime(n); document.body.className = n; document.querySelectorAll('[data-time]').forEach(b => b.setAttribute('aria-pressed', b.dataset.time === n)); };
  document.querySelectorAll('[data-time]').forEach(b => b.onclick = () => time(b.dataset.time));
  const h = new Date().getHours(); time(h >= 8 && h < 17 ? 'day' : (h >= 6 && h < 8) || (h >= 17 && h < 20) ? 'dusk' : 'night');
} else { $('status').textContent = ''; show('journal', true); document.querySelector('header nav .seg').hidden = true; }

/* ---------- the made-up year ---------- */
// painted stand-ins for photos in the made-up year
function paintPic(m, seed) {
  const h = n => { const s = Math.sin((n + seed) * 91.7 + 4.2) * 9973.13; return s - Math.floor(s); }, SK = [['#33466f', '#d9b8b4', '#e9f0f4', '#9fb5c4', '#3a5567'], ['#7fb9dc', '#fbe3d6', '#e6a9bb', '#93b873', '#4a7550'], ['#2f7fb8', '#ffe6b0', '#79a95e', '#417b4c', '#1f4a3c'], ['#6b4a6e', '#ffb067', '#c96a37', '#8d3f2b', '#3d2329']][m < 2 || m === 11 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3];
  const big = document.createElement('canvas'), W = big.width = 1200, H = big.height = 800, x = big.getContext('2d'); let g = x.createLinearGradient(0, 0, 0, H * .7); g.addColorStop(0, SK[0]); g.addColorStop(1, SK[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const sx = W * (.2 + h(1) * .6), sy = H * (.25 + h(2) * .2); g = x.createRadialGradient(sx, sy, 0, sx, sy, 420); g.addColorStop(0, 'rgba(255,248,220,1)'); g.addColorStop(.1, 'rgba(255,240,205,.85)'); g.addColorStop(1, 'rgba(255,235,200,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let l = 0; l < 3; l++) { const y0 = H * (.52 + l * .15), f = q => y0 + Math.sin(q * .004 * (l + 1) + h(l + 5) * 9) * 60 + Math.sin(q * .013 + h(l + 8) * 9) * 18; x.fillStyle = SK[2 + l]; x.beginPath(); x.moveTo(0, H); for (let q = 0; q <= W; q += 8) x.lineTo(q, f(q)); x.lineTo(W, H); x.fill();
    for (let t = 0; t < 26 + l * 6; t++) { const q = h(l * 90 + t + 20) * W, s = (16 + h(l * 70 + t) * 26) * (1 + l * .9); x.fillStyle = SK[Math.min(4, 3 + l)]; x.globalAlpha = .55 + l * .2; x.beginPath(); if (m < 2 || m === 11) { x.moveTo(q - s * .4, f(q) + 6); x.lineTo(q, f(q) - s * 1.7); x.lineTo(q + s * .4, f(q) + 6); } else x.ellipse(q, f(q) - s * .5, s * .6, s * .75, 0, 0, 7); x.fill(); } x.globalAlpha = 1; }
  if (m < 2 || m === 11) { x.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 160; k++) { x.beginPath(); x.arc(h(k + 300) * W, h(k + 500) * H, 1 + h(k + 700) * 4, 0, 7); x.fill(); } }
  const sm = document.createElement('canvas'); sm.width = sm.height = 102; sm.getContext('2d').drawImage(big, 200, 0, 800, 800, 0, 0, 102, 102);
  const p = { thumb: sm.toDataURL('image/jpeg', .75), url: '' }; let u; Object.defineProperty(p, 'url', { get: () => u || (u = big.toDataURL('image/jpeg', .82)) }); return p;
}
function makeSample() {
  const h = n => { const s = Math.sin(n * 91.7 + 4.2) * 9973.13; return s - Math.floor(s); }, out = [], seen = Array(12).fill(0);
  for (let i = 0; i < DAYS; i++) { if (h(i) < .14) continue; const m = World.dateOf(i).getMonth(), pool = SAMPLE_LINES[m], [k, line, md] = pool[seen[m]++ % pool.length], e = { i, line, kind: k, mood: md };
    put(e, h(i + 777) < .13 ? Array.from({ length: 1 + Math.floor(h(i + 31) * 3) }, (_, k) => paintPic(m, i * 7 + k)) : []);
    out.push(e); }
  return out;
}
$('sample').onclick = () => { open(null); show('journal', false); show('back', false); tried = false; sample = makeSample(); say(''); rebuild(); if (World.ok) World.home(); };
$('sample-exit').onclick = () => { open(null); show('back', false); sample = null; tried = false; $('scrub').value = 0; rebuild(); if (World.ok) World.home(); };

/* ---------- stepping inside a day ---------- */
let at = 0, auto = 0, inDay = null, backTo = null; const seen = new Set(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = () => sample ? 365 : Math.min(todayIdx(), 365);
const ago = i => { const n = now() - i; if (n <= 0) return 'Today'; if (n === 1) return 'Yesterday'; const a = World.dateOf(i), b = World.dateOf(now()), m = b.getMonth() - a.getMonth() + (b.getFullYear() - a.getFullYear()) * 12; if (m && a.getDate() === b.getDate()) return `${plural(m, 'month')} ago today`; if (n < 14) return n === 7 ? 'A week ago today' : `${n} days ago`; return n < 60 ? `${Math.round(n / 7)} weeks ago` : `${Math.floor(n / 30.4)} months ago`; };
function step1(o) { show('card', false); show('back', false); show('journal', false); show('caption', false); if (World.ok) World.enter(o, () => inside(o)); else inside(o); }
// a soft wash of the photo's own colours, for screens it does not fill
function soften(thumb, el) { const im = new Image(); im.onload = () => { let prev = im; for (const s of [40, 12, 5, 12, 40, 160]) { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(prev, 0, 0, s, s); prev = c; } el.style.backgroundImage = `url("${prev.toDataURL('image/jpeg', .9)}")`; }; im.src = thumb; }
function inside(o) {
  const e = entries().find(x => x.i === o.i); if (!e || !e.pics.length) return; inDay = e; selected = e.i; seen.add(e.i); at = 0; const first = $('inside').hidden; if (first) backTo = document.activeElement;
  $('reel').replaceChildren(...e.pics.map((p, k) => { const f = document.createElement('figure'), b = document.createElement('i'), im = document.createElement('img'); soften(p.thumb, b); im.alt = `Photo ${k + 1} of ${e.pics.length}, ${nice(e.i)}`;
    im.onload = () => { const r = im.naturalWidth / im.naturalHeight / (innerWidth / innerHeight); f.classList.toggle('fit', r > 1.75 || r < .57); }; im.onerror = () => { im.onerror = null; im.src = p.thumb; }; im.src = src(p); f.append(b, im); return f; }));
  $('in-date').textContent = `${nice(e.i)}. ${ago(e.i)}`; $('in-line').textContent = e.line; show('in-another', withPics().length > 1); show('inside', true); $('reel').scrollLeft = 0; mark(); if (World.ok) World.hold(true); if (first) $('in-close').focus();
  clearInterval(auto); if (!calm && e.pics.length > 1) auto = setInterval(() => at < e.pics.length - 1 ? turn(1, true) : clearInterval(auto), 6500);
}
function mark() { [...$('reel').children].forEach((f, k) => f.classList.toggle('on', k === at)); const n = inDay.pics.length; $('in-count').textContent = n > 1 ? `${at + 1} of ${n}` : ''; $('in-prev').disabled = at === 0; $('in-next').disabled = at >= n - 1; }
function turn(d, byItself) { if (!byItself) clearInterval(auto); const f = $('reel').children[at + d]; if (f) $('reel').scrollTo({ left: f.offsetLeft, behavior: calm ? 'auto' : 'smooth' }); }
$('reel').addEventListener('scroll', () => { const k = Math.round($('reel').scrollLeft / $('reel').clientWidth); if (k !== at && inDay && inDay.pics[k]) { at = k; mark(); } });
for (const ev of ['pointerdown', 'wheel']) $('reel').addEventListener(ev, () => clearInterval(auto), { passive: true });
$('in-prev').onclick = () => turn(-1); $('in-next').onclick = () => turn(1);
function leave() { clearInterval(auto); show('inside', false); $('reel').replaceChildren(); if (World.ok) World.hold(false); const e = entries().find(x => x.i === inDay.i); if (e) open(e, true); if (backTo && backTo.isConnected) backTo.focus(); }
$('in-close').onclick = leave;
$('inside').addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = [...$('inside').querySelectorAll('button,#reel')].filter(b => !b.hidden && !b.disabled), k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); });

/* ---------- take me back ---------- */
function memory(exact) {
  const l = withPics(), t = World.dateOf(now()); if (!l.length) return null;
  const on = [6, 3, 1, 2, 4, 5, 9].map(m => idxOf(`2027-${String(t.getMonth() + 1 - m + (t.getFullYear() - 2027) * 12).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`)).concat(now() - 7);
  for (const i of on) { const e = l.find(x => x.i === i && !seen.has(i)); if (e) return e; }
  let pool = l.filter(e => !seen.has(e.i) && (!exact || now() - e.i > 13)); if (!pool.length && !exact) { seen.clear(); pool = l.filter(e => e !== inDay); } return pool[Math.floor(Math.random() * pool.length)] || null;
}
let invited = false;
function invite() { if (invited || sample || state !== 'ready') return; const e = memory(true); invited = true; if (!e) return; $('back-img').src = e.thumb; $('back-when').textContent = ago(e.i); $('back-line').textContent = e.line; $('back-go').onclick = () => step1((World.ok && World.items().find(x => x.i === e.i)) || e); show('back', true); }
$('back-x').onclick = () => show('back', false);
$('again').onclick = () => { const e = memory(); if (e) step1((World.ok && World.items().find(x => x.i === e.i)) || e); };
$('in-another').onclick = () => { const e = memory(); if (e) { $('inside').style.animation = 'none'; void $('inside').offsetWidth; $('inside').style.animation = ''; inside(e); if (World.ok) { World.hold(false); World.enter(World.items().find(x => x.i === e.i) || e, () => { if (!$('inside').hidden) World.hold(true); }); } } };

/* ---------- a batch of photos, sorted by the date they were taken ---------- */
// Cameras write the date as "2027:03:14 18:22:05" near the start of the file.
async function taken(file) { const s = new TextDecoder('latin1').decode(await file.slice(0, 524288).arrayBuffer()), l = (s.match(/(?:19|20)\d\d:(?:0[1-9]|1[0-2]):(?:0[1-9]|[12]\d|3[01]) [0-2]\d:[0-5]\d:[0-5]\d/g) || []).filter(d => d > '1995').sort(); return l[0] || ''; }
let batch = [], notes = {};
async function sortIn(input) {
  const files = [...input.files]; input.value = ''; if (!files.length) return; const own = !sample; batch = []; notes = {}; let bad = 0; open(null); show('back', false); show('sort', true); $('groups').replaceChildren(); $('sort-save').disabled = true; $('sort-save').textContent = 'Reading…'; $('sort-msg').textContent = ''; const run = sortIn.run = {};
  for (const [k, f] of files.entries()) { $('sort-note').textContent = `Reading photo ${k + 1} of ${files.length}`; try { const when = await taken(f), p = await shrink(f); if (sortIn.run !== run) return; const id = own ? when.slice(0, 10).replace(/:/g, '-') : when && '2027-' + when.slice(5, 10).replace(':', '-'); let i = idxOf(id || ''); if (own && i > todayIdx()) i = -1; batch.push({ ...p, when, i }); } catch (e) { bad++; } }
  if (sortIn.run !== run) return; batch.sort((a, b) => a.when < b.when ? -1 : 1); sorted(bad);
}
function sorted(bad) {
  const days = [...new Set(batch.filter(p => p.i >= 0).map(p => p.i))].sort((a, b) => a - b), lost = batch.filter(p => p.i < 0), over = days.some(i => batch.filter(p => p.i === i).length + (sample ? 0 : (mine.find(e => e.i === i) || put({}, [])).pics.length) > MAX);
  $('sort-note').textContent = [batch.length ? 'Each photo goes to the day it was taken. Add a line where you want one.' : 'None of those pictures could be opened. Try JPEG or PNG.', over ? `A day keeps its first ${MAX} photos.` : '', bad && batch.length ? `${plural(bad, 'picture')} could not be opened.` : ''].filter(Boolean).join(' ');
  const pic = p => { const im = document.createElement('img'); im.src = p.thumb; im.alt = ''; return im; }, sec = (t, ...kids) => { const s = document.createElement('section'), h = document.createElement('h3'), d = document.createElement('div'); h.textContent = t; d.className = 'pics'; d.append(...kids); s.append(h, d); return s; };
  $('groups').replaceChildren(...(lost.length ? [sec(sample ? 'No date found. Pick one, or leave them out.' : 'No 2027 date found. Pick a day, or leave them out.', ...lost.map(p => { const l = document.createElement('label'), d = document.createElement('input'); d.type = 'date'; d.min = '2027-01-01'; d.max = idOf(sample ? 364 : Math.max(0, Math.min(364, todayIdx()))); d.setAttribute('aria-label', 'Day for this photo'); d.onchange = () => { const i = idxOf(d.value); if (i >= 0 && d.value <= d.max) { p.i = i; sorted(0); } }; l.append(pic(p), d); return l; }))] : []),
    ...days.map(i => { const s = sec(nice(i), ...batch.filter(p => p.i === i).map(pic)), t = document.createElement('input'), old = !sample && mine.find(e => e.i === i); t.maxLength = 200; t.placeholder = 'One line, if you like'; t.setAttribute('aria-label', `Line for ${nice(i)}`); t.value = notes[i] ?? (old ? old.line : ''); t.oninput = () => { notes[i] = t.value; }; s.append(t); return s; }));
  $('sort-save').disabled = !days.length; $('sort-save').textContent = days.length ? `Grow ${plural(days.length, 'day')}` : 'Grow';
}
$('batch').addEventListener('change', () => sortIn($('batch'))); $('try').addEventListener('change', () => sortIn($('try')));
$('sort-cancel').onclick = () => { if (busy) return; sortIn.run = null; batch = []; show('sort', false); };
$('sort-save').onclick = async () => {
  const days = [...new Set(batch.filter(p => p.i >= 0).map(p => p.i))].sort((a, b) => a - b); if (!days.length || busy) return;
  if (sample) { if (!tried) sample.forEach(e => put(e, [])); tried = true; for (const i of days) { let e = sample.find(x => x.i === i); if (!e) sample.push(e = { i, kind: 'moment', mood: 'calm' }); e.line = (notes[i] || '').trim(); put(e, batch.filter(p => p.i === i).slice(0, MAX)); } sample.sort((a, b) => a.i - b.i); batch = []; seen.clear(); show('sort', false); rebuild(); const e = World.ok ? World.items().find(x => x.i === days[days.length - 1]) : sample.find(x => x.i === days[0]); return step1(e); }
  busy = true; $('sort-save').disabled = true; let done = 0;
  try { for (const i of days) { $('sort-msg').textContent = `Saving day ${done + 1} of ${days.length}`; const old = mine.find(e => e.i === i), have = old ? old.pics : [], r = await uploadAll([...have, ...batch.filter(p => p.i === i)].slice(0, MAX)), line = (notes[i] ?? (old ? old.line : '')).trim(), doc = { line, kind: old ? old.kind : 'moment', at: new Date().toISOString(), photos: r.out }; if (old && old.kind === 'mood') doc.mood = old.mood; try { await col.set(idOf(i), doc); } catch (e) { if (e.refused) discard(r.fresh); throw e; } batch = batch.filter(p => p.i !== i); done++; } show('sort', false); say(''); if (World.ok) World.home(); }
  catch (e) { sorted(0); $('sort-msg').textContent = e && e.code === 'full' ? 'Your photo space is full. The days above were not saved.' : `${plural(done, 'day')} saved. The days above did not save, so try again in a moment.`; }
  busy = false; $('sort-save').disabled = !batch.some(p => p.i >= 0); render();
};
async function space() { $('space').textContent = ''; if (sample || !assets || !assets.list) return; try { const { usage: u } = await assets.list(); const full = Math.max(u.bytes / u.maxBytes, u.files / u.maxFiles); if (u.files) $('space').textContent = `${plural(u.files, 'photo')} saved, ${Math.max(1, Math.round(full * 100))}% of your photo space used`; } catch (e) {} }

/* ---------- saved data ---------- */
const clean = (id, v) => { const i = idxOf(id); if (i < 0) return null; const e = { i, line: String(v.line || '').slice(0, 400), kind: ['win', 'moment', 'mood'].includes(v.kind) ? v.kind : 'moment', mood: Object.hasOwn(MOODS, v.mood) ? v.mood : 'calm' };
  const list = Array.isArray(v.photos) ? v.photos : v.photo ? [{ id: v.photo, thumb: v.thumb }] : [];
  return put(e, list.filter(p => p && /^[\w.-]+$/.test(p.id || '') && /^data:image\/jpeg;base64,[\w+/=]+$/.test(p.thumb || '')).slice(0, MAX).map(p => ({ id: p.id, thumb: p.thumb }))); };
function connect() {
  store.subscribe(docs => {
    mine = Object.entries(docs).map(([id, v]) => clean(id, v)).filter(Boolean).sort((a, b) => a.i - b.i); wish = docs.seed ? String(docs.seed.line || '').slice(0, 200) : '';
    col = store; assets = store.photos; state = 'ready';
    if (sample) return; rebuild(); invite(); if (justSaved !== null && World.ok) World.grow(justSaved);
  }, off => { if (state === 'ready') return; state = off ? 'off' : 'slow'; render(); });
}
day = Math.max(0, Math.min(364, todayIdx()));
// the page can stay open past midnight
setInterval(() => { const t = todayIdx(); if (t === lastToday) return; const follow = day === lastToday || lastToday < 0; lastToday = t; if (follow && !$('line').value && !editing) day = Math.max(0, Math.min(364, t)); if (!sample) rebuild(); }, 30000);
rebuild(); connect();
}
