// The page around the ship: writing a day, reading it, the map, the journal and the photos.
import { dateOf, DAYS, idOf, idxOf, isRaid, MAX_PHOTOS, memories, readDay, sceneOf, tally, todayIdx } from './days.js';
import { MOODS } from './moods.js';
import { store } from './store.js';

const $ = id => document.getElementById(id), show = (id, on) => { $(id).hidden = !on; };
const nice = (i, o = { weekday: 'long', day: 'numeric', month: 'long' }) => dateOf(i).toLocaleDateString('en-GB', o).replace(',', '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASK = ['What did you take today?', 'What would you tell Odin?', 'What will you remember from today?', 'What did today teach you?', 'What did you fight for today?', 'Where did the wind take you today?', 'What was worth it today?'];

// `day` is the day on screen; `mood` is the one picked in the form.
let World = null, open = false, state = 'loading', mine = [], wish = '', lastToday = todayIdx(), day = Math.max(0, Math.min(DAYS - 1, lastToday)), editing = false, mood = null, pics = [], busy = false, sailing = 0, pick = null;
const entry = i => mine.find(e => e.i === i), last = () => Math.min(DAYS - 1, todayIdx()), withPics = () => mine.filter(e => e.pics.length), entries = () => mine, src = p => p.url || '/api/island/photo/' + p.id;
const kind = () => document.querySelector('[name=kind]:checked').value, writing = () => state === 'ready' && todayIdx() >= 0 && (!entry(day) || editing);
const say = t => { $('msg').textContent = t || ''; };

/* ---------- the scene ---------- */
// While you write, the sea already follows the mood you pick.
function scene() {
  if (!World || state === 'loading') return; const saved = entry(day), draft = writing() && (mood || editing) ? { ...(saved || { i: day, line: '', pics: [] }), i: day, kind: kind(), mood } : saved, days = [...mine.filter(e => e.i !== day), ...(draft ? [draft] : [])].sort((a, b) => a.i - b.i), t = tally(mine, day);
  const hung = days.filter(e => e.i <= day && e.pics.length).slice(-5).reverse().map(e => ({ i: e.i, thumb: e.pics[0].thumb }));
  World.show({ i: day, scene: sceneOf(days, day), month: dateOf(day).getMonth(), ...t, wish, raven: !!saved && !editing, photos: hung });
}
const size = () => { if (World) World.dock($('deck').offsetHeight - 60); }; new ResizeObserver(size).observe($('deck'));

/* ---------- drawing the page from state ---------- */
$('moods').append(...Object.entries(MOODS).map(([k, [name]]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.mood = k; b.onclick = () => { mood = mood === k ? null : k; formUI(); scene(); }; return b; }));
document.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', () => { formUI(); scene(); }));
function formUI() {
  document.querySelectorAll('#moods button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mood === mood)); show('land-row', mood === 'bright'); $('land-ask').textContent = kind() === 'win' ? 'You took it. What will you call it?' : 'Land. What will you call it?';
  show('strip', pics.length > 0); $('strip').replaceChildren(...pics.map((p, k) => { const b = document.createElement('button'), im = document.createElement('img'), x = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-label', `Remove photo ${k + 1}`); im.src = p.thumb; im.alt = ''; x.textContent = '×'; b.append(im, x); b.onclick = () => { pics.splice(k, 1); formUI(); }; return b; }));
}
function about(e) { const l = []; if (e.mood) l.push(MOODS[e.mood][0]); if (e.kind !== 'mood') l.push(l.length ? `a ${e.kind}` : `A ${e.kind}`); const s = l.join(', '), land = e.land && (isRaid(e) ? `You took ${e.land}` : `You found ${e.land}`); return [s, land].filter(Boolean).join('. '); }
function render() {
  const e = entry(day), td = todayIdx(), form = writing() && !sailing, read = state === 'ready' && !!e && !editing;
  $('status').textContent = state === 'loading' ? 'Opening your ship…' : td < 0 ? `${plural(-td, 'day')} until you sail` : `${nice(day)}, day ${day + 1}`;
  if (state === 'off') say('Your days can’t be opened right now, because the site’s database isn’t connected.'); else if (state === 'slow') say('Still trying to reach your saved days. Check your connection. The page will carry on by itself.');
  show('day-form', form); show('more', open || editing || day !== last() || !!mood || pics.length > 0); show('read', read); show('sailing', !!sailing); show('read-acts', !sailing);
  if (form) { $('ask').textContent = day === td ? ASK[day % ASK.length] : 'What happened that day?'; $('line').placeholder = day === td ? 'One line about today' : `One line about ${nice(day, { day: 'numeric', month: 'long' })}`; $('date').value = idOf(day); $('date').max = idOf(last()); show('day-cancel', editing || day !== last()); $('day-save').textContent = busy ? 'Saving…' : 'Save'; $('day-save').disabled = busy; formUI(); }
  if (read) { const k = mine.indexOf(e); $('read-line').textContent = e.line || (e.pics.length === 1 ? 'A photo' : plural(e.pics.length, 'photo')); $('read-about').textContent = about(e); $('read-prev').disabled = k <= 0; $('read-next').disabled = k >= mine.length - 1; show('read-photos', e.pics.length > 0); show('read-stone', (e.mood === 'tired' || e.mood === 'stormy') && memories(mine, day).length > 0); show('read-today', day !== last()); $('read-del').textContent = 'Remove'; $('read-del').disabled = busy; }
  $('again').disabled = !withPics().length; $('seed').disabled = $('seed-save').disabled = state !== 'ready' || busy; scene();
}

/* ---------- moving between days ---------- */
function clearForm() { $('line').value = $('land').value = ''; pics = []; editing = open = false; mood = null; $('k-mood').checked = true; }
const unsaved = () => writing() && ($('line').value.trim() || pics.length);
function goTo(i) { if (i !== day || editing) clearForm(); day = i; say(''); render(); }
const step = d => { const k = mine.findIndex(e => e.i === day); if (mine[k + d]) goTo(mine[k + d].i); };
$('read-prev').onclick = () => step(-1); $('read-next').onclick = () => step(1); $('read-today').onclick = () => goTo(last()); $('read-edit').onclick = () => edit(day); $('read-photos').onclick = () => inside(entry(day));
$('read-stone').onclick = () => { const l = memories(mine, day); goTo(l[day * 7 % l.length].i); say('The stone remembers this day.'); };
$('read-del').onclick = async () => {
  if ($('read-del').textContent === 'Remove') { $('read-del').textContent = 'Remove this day?'; return; }
  const e = entry(day); if (!e || busy) return; busy = true; $('read-del').disabled = true;
  try { await store.remove(idOf(e.i)); drop(e.pics); say(''); } catch (x) { say('That day could not be removed. Try again in a moment.'); } busy = false; render();
};
addEventListener('keydown', e => {
  if (!$('inside').hidden) { if (e.key === 'Escape') leave(); else if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); else return; return e.preventDefault(); }
  if (e.key !== 'Escape') return; if (!$('sort').hidden) $('sort-cancel').click(); else if (!$('journal').hidden) closeJournal(); else if (!$('map').hidden) closeMap(); else if (sailing) stop();
});

/* ---------- writing a day ---------- */
function edit(i) { const e = entry(i); clearForm(); day = i; if (e) { editing = true; pics = e.pics.slice(); mood = e.mood; $('line').value = e.line; $('land').value = e.land; $('k-' + e.kind).checked = true; } say(''); render(); $('line').focus(); }
$('day-cancel').onclick = () => { const back = !editing; clearForm(); if (back) day = last(); say(''); render(); };
$('date').addEventListener('change', () => { const i = idxOf($('date').value); if (i < 0 || i > todayIdx()) { $('date').value = idOf(day); return; } if (editing || entry(i)) return goTo(i); day = i; say(''); render(); });
// Until you start writing there is one question and one line, and the rest is sea.
$('line').addEventListener('focus', () => { if (!open) { open = true; render(); } });
const drop = l => { for (const p of l) if (p.id) store.photos.delete(p.id).catch(() => {}); };
async function shrink(file) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); }
  const draw = (w, h, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h); return c; };
  const W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1, 1600 / Math.max(W, H)), s = Math.min(W, H);
  const blob = await new Promise(r => draw(Math.round(W * k), Math.round(H * k), 0, 0, W, H).toBlob(r, 'image/jpeg', .84)); if (!blob) throw 0;
  return { blob, thumb: draw(102, 102, (W - s) / 2, (H - s) / 2, s, s).toDataURL('image/jpeg', .72), url: URL.createObjectURL(blob) };
}
// An uploaded photo keeps its id, so trying again after a failed save doesn't upload it twice.
const discard = l => { drop(l); for (const p of l) delete p.id; };
const uploadAll = async list => { const out = [], fresh = []; try { for (const p of list) { if (!p.id) { p.id = (await store.photos.upload(p.blob)).id; fresh.push(p); } out.push({ id: p.id, thumb: p.thumb }); } } catch (e) { discard(fresh); throw e; } return { out, fresh }; };
$('photo').addEventListener('change', async () => { const files = [...$('photo').files]; $('photo').value = ''; let bad = 0; for (const f of files) { if (pics.length >= MAX_PHOTOS) { say(`A day holds up to ${MAX_PHOTOS} photos.`); break; } try { pics.push(await shrink(f)); } catch (e) { bad++; } formUI(); } if (bad) say(`${plural(bad, 'picture')} could not be opened. Try JPEG or PNG.`); render(); });
const why = e => e && e.code === 'full' ? 'Your photo space is full. Remove a day or a photo to make room.' : 'That did not save. Your words are still here, so try again in a moment.';
$('day-form').addEventListener('submit', async ev => {
  ev.preventDefault(); if (busy || state !== 'ready') return; const line = $('line').value.trim(), i = day, old = entry(i);
  if (!line && !pics.length) { say('Write one line first, or add a photo.'); $('line').focus(); return; }
  busy = true; say(''); const doc = { line, kind: kind() }, land = $('land').value.trim(); if (mood) doc.mood = mood; if (mood === 'bright' && land) doc.land = land; render(); let up = [], ok = false;
  try { const r = await uploadAll(pics); up = r.fresh; if (r.out.length) doc.photos = r.out; await store.set(idOf(i), doc, () => { busy = false; ok = true; clearForm(); }); if (old) drop(old.pics.filter(p => !r.out.some(q => q.id === p.id))); }
  catch (e) { if (e.refused) discard(up); say(why(e)); }
  busy = false; render(); if (ok && document.activeElement === document.body) $('world').focus({ preventScroll: true });
});
$('seed-form').addEventListener('submit', async ev => { ev.preventDefault(); const v = $('seed').value.trim(), m = $('seed-msg'); if (busy || state !== 'ready') return; if (!v) { m.textContent = 'Write one line to carve.'; return; } busy = true; m.textContent = ''; render(); try { await store.set('seed', { line: v, at: new Date().toISOString() }); m.textContent = 'Carved.'; } catch (e) { m.textContent = 'That did not save. Try again in a moment.'; } busy = false; render(); });

/* ---------- the map, and sailing through the year ---------- */
async function openMap() {
  const was = pick; show('map', true); $('map-note').textContent = mine.length ? 'Tap the line to go to a day' : 'Your line starts today'; $('sail').hidden = !mine.length; if (!was) $('map-close').focus();
  try { const [{ drawMap }] = await Promise.all([import('./map.js'), document.fonts.load('15px "Young Serif"'), document.fonts.load('15px Figtree')]); pick = drawMap($('chart'), { days: mine, today: last(), W: $('map').clientWidth, H: $('map').clientHeight }); } catch (e) { $('map-note').textContent = 'The map could not be opened. Try again in a moment.'; }
  if (World) World.hold(!$('map').hidden);
}
function closeMap() { show('map', false); pick = null; if (World) World.hold(false); $('map-open').focus(); }
$('map-open').onclick = openMap; $('map-close').onclick = closeMap; addEventListener('resize', () => { if (!$('map').hidden) openMap(); });
$('chart').onclick = e => { const i = pick ? pick(e.offsetX, e.offsetY) : -1; if (i < 0) return; if (unsaved() && i !== day) { $('map-note').textContent = 'Save or clear the line you are writing first.'; return; } closeMap(); goTo(i); };
// A long year is shown in about fifty stops.
function sail() {
  if (unsaved()) { $('map-note').textContent = 'Save or clear the line you are writing first.'; return; } closeMap(); clearForm(); const every = Math.max(1, mine.length / 50), stops = []; for (let k = 0; k < mine.length; k += every) stops.push(mine[Math.floor(k)].i); const end = mine[mine.length - 1].i; if (stops[stops.length - 1] !== end) stops.push(end);
  let k = 0; const next = () => { if (k >= stops.length) return stop(); day = stops[k++]; sailing = setTimeout(next, calm ? 4500 : 3600); render(); }; sailing = 1; next(); $('sail-stop').focus();
}
function stop() { clearTimeout(sailing); sailing = 0; render(); }
$('sail').onclick = sail; $('sail-stop').onclick = stop;

/* ---------- the journal ---------- */
function list() {
  const q = $('search').value.trim().toLowerCase(), rows = mine.filter(e => !q || [e.line, e.land, e.kind, e.mood, nice(e.i)].join(' ').toLowerCase().includes(q)), t = tally(mine, DAYS);
  $('tally').textContent = mine.length ? [plural(mine.length, 'day') + ' written', t.wins && plural(t.wins, 'shield'), t.moments && plural(t.moments, 'lantern'), t.raids && plural(t.raids, 'raid')].filter(Boolean).join(', ') : '';
  $('list').replaceChildren(...rows.slice().reverse().map(e => { const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('b'), s = document.createElement('span'); d.textContent = nice(e.i, { day: 'numeric', month: 'short' }); s.textContent = e.line || e.land || 'A photo'; b.append(d, s); b.onclick = () => { if (unsaved() && e.i !== day) { $('tally').textContent = 'Save or clear the line you are writing first.'; return; } if (innerWidth < 900) closeJournal(); goTo(e.i); }; li.append(b); return li; }));
  if (!rows.length) { const p = document.createElement('p'); p.textContent = q ? 'No day matches that.' : 'Each day you write will be listed here.'; $('list').append(p); }
}
function closeJournal() { if ($('journal').hidden) return; show('journal', false); $('journal-open').focus(); }
$('search').addEventListener('input', list); $('journal-close').onclick = closeJournal;
$('journal-open').onclick = () => { if (!$('journal').hidden) return closeJournal(); list(); $('seed').value = wish; $('seed-msg').textContent = ''; show('journal', true); show('back', false); space(); $('search').focus(); };
async function space() { $('space').textContent = ''; try { const { usage: u } = await store.photos.list(); const full = Math.max(u.bytes / u.maxBytes, u.files / u.maxFiles); if (u.files) $('space').textContent = `${plural(u.files, 'photo')} saved, ${Math.max(1, Math.round(full * 100))}% of your photo space used`; } catch (e) {} }

/* ---------- stepping inside a day ---------- */
let at = 0, auto = 0, inDay = null, backTo = null; const seen = new Set(), now = last;
const ago = i => { const n = now() - i; if (n <= 0) return 'Today'; if (n === 1) return 'Yesterday'; const a = dateOf(i), b = dateOf(now()), m = b.getMonth() - a.getMonth() + (b.getFullYear() - a.getFullYear()) * 12; if (m && a.getDate() === b.getDate()) return `${plural(m, 'month')} ago today`; if (n < 14) return n === 7 ? 'A week ago today' : `${n} days ago`; return n < 60 ? `${Math.round(n / 7)} weeks ago` : `${Math.floor(n / 30.4)} months ago`; };
// a soft wash of the photo's own colours, for screens it does not fill
function soften(thumb, el) { const im = new Image(); im.onload = () => { let prev = im; for (const s of [40, 12, 5, 12, 40, 160]) { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(prev, 0, 0, s, s); prev = c; } el.style.backgroundImage = `url("${prev.toDataURL('image/jpeg', .9)}")`; }; im.src = thumb; }
function inside(o) {
  const e = entries().find(x => x.i === o.i); if (!e || !e.pics.length) return; inDay = e; seen.add(e.i); at = 0; const first = $('inside').hidden; if (first) backTo = document.activeElement;
  $('reel').replaceChildren(...e.pics.map((p, k) => { const f = document.createElement('figure'), b = document.createElement('i'), im = document.createElement('img'); soften(p.thumb, b); im.alt = `Photo ${k + 1} of ${e.pics.length}, ${nice(e.i)}`;
    im.onload = () => { const r = im.naturalWidth / im.naturalHeight / (innerWidth / innerHeight); f.classList.toggle('fit', r > 1.75 || r < .57); }; im.onerror = () => { im.onerror = null; im.src = p.thumb; }; im.src = src(p); f.append(b, im); return f; }));
  $('in-date').textContent = `${nice(e.i)}. ${ago(e.i)}`; $('in-line').textContent = e.line; show('in-another', withPics().length > 1); show('inside', true); $('reel').scrollLeft = 0; mark(); if (World) World.hold(true); if (first) $('in-close').focus();
  clearInterval(auto); if (!calm && e.pics.length > 1) auto = setInterval(() => at < e.pics.length - 1 ? turn(1, true) : clearInterval(auto), 6500);
}
function mark() { [...$('reel').children].forEach((f, k) => f.classList.toggle('on', k === at)); const n = inDay.pics.length; $('in-count').textContent = n > 1 ? `${at + 1} of ${n}` : ''; $('in-prev').disabled = at === 0; $('in-next').disabled = at >= n - 1; }
function turn(d, byItself) { if (!byItself) clearInterval(auto); const f = $('reel').children[at + d]; if (f) $('reel').scrollTo({ left: f.offsetLeft, behavior: calm ? 'auto' : 'smooth' }); }
$('reel').addEventListener('scroll', () => { const k = Math.round($('reel').scrollLeft / $('reel').clientWidth); if (k !== at && inDay && inDay.pics[k]) { at = k; mark(); } });
for (const ev of ['pointerdown', 'wheel']) $('reel').addEventListener(ev, () => clearInterval(auto), { passive: true });
$('in-prev').onclick = () => turn(-1); $('in-next').onclick = () => turn(1);
function leave() { clearInterval(auto); show('inside', false); $('reel').replaceChildren(); if (World) World.hold(false); if (!unsaved()) goTo(inDay.i); if (backTo && backTo.isConnected && backTo.offsetParent) backTo.focus(); }
$('in-close').onclick = leave;
$('inside').addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = [...$('inside').querySelectorAll('button,#reel')].filter(b => !b.hidden && !b.disabled), k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); });

/* ---------- take me back ---------- */
function memory(exact) {
  const l = withPics(), t = dateOf(now()); if (!l.length) return null;
  const on = [6, 3, 1, 2, 4, 5, 9].map(m => idxOf(`2027-${String(t.getMonth() + 1 - m + (t.getFullYear() - 2027) * 12).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`)).concat(now() - 7);
  for (const i of on) { const e = l.find(x => x.i === i && !seen.has(i)); if (e) return e; }
  let pool = l.filter(e => !seen.has(e.i) && (!exact || now() - e.i > 13)); if (!pool.length && !exact) { seen.clear(); pool = l.filter(e => e !== inDay); } return pool[Math.floor(Math.random() * pool.length)] || null;
}
let invited = false;
function invite() { if (invited) return; invited = true; const e = memory(true); if (!e) return; $('back-img').src = e.pics[0].thumb; $('back-when').textContent = ago(e.i); $('back-line').textContent = e.line; $('back-go').onclick = () => { show('back', false); inside(e); }; show('back', true); }
$('back-x').onclick = () => show('back', false);
$('again').onclick = () => { const e = memory(); if (e) { closeJournal(); inside(e); } };
$('in-another').onclick = () => { const e = memory(); if (e) { $('inside').style.animation = 'none'; void $('inside').offsetWidth; $('inside').style.animation = ''; inside(e); } };

/* ---------- a batch of photos, sorted by the date they were taken ---------- */
// Cameras write the date as "2027:03:14 18:22:05" near the start of the file.
async function taken(file) { const s = new TextDecoder('latin1').decode(await file.slice(0, 524288).arrayBuffer()), l = (s.match(/(?:19|20)\d\d:(?:0[1-9]|1[0-2]):(?:0[1-9]|[12]\d|3[01]) [0-2]\d:[0-5]\d:[0-5]\d/g) || []).filter(d => d > '1995').sort(); return l[0] || ''; }
let batch = [], notes = {};
async function sortIn(input) {
  const files = [...input.files]; input.value = ''; if (!files.length) return; batch = []; notes = {}; let bad = 0; closeJournal(); show('back', false); show('sort', true); $('groups').replaceChildren(); $('sort-save').disabled = true; $('sort-save').textContent = 'Reading…'; $('sort-msg').textContent = ''; const run = sortIn.run = {};
  for (const [k, f] of files.entries()) { $('sort-note').textContent = `Reading photo ${k + 1} of ${files.length}`; try { const when = await taken(f), p = await shrink(f); if (sortIn.run !== run) return; const id = when.slice(0, 10).replace(/:/g, '-'); let i = idxOf(id || ''); if (i > todayIdx()) i = -1; batch.push({ ...p, when, i }); } catch (e) { bad++; } }
  if (sortIn.run !== run) return; batch.sort((a, b) => a.when < b.when ? -1 : 1); sorted(bad);
}
function sorted(bad) {
  const days = [...new Set(batch.filter(p => p.i >= 0).map(p => p.i))].sort((a, b) => a - b), lost = batch.filter(p => p.i < 0), over = days.some(i => batch.filter(p => p.i === i).length + (entry(i) || { pics: [] }).pics.length > MAX_PHOTOS);
  $('sort-note').textContent = [batch.length ? 'Each photo goes to the day it was taken. Add a line where you want one.' : 'None of those pictures could be opened. Try JPEG or PNG.', over ? `A day keeps its first ${MAX_PHOTOS} photos.` : '', bad && batch.length ? `${plural(bad, 'picture')} could not be opened.` : ''].filter(Boolean).join(' ');
  const pic = p => { const im = document.createElement('img'); im.src = p.thumb; im.alt = ''; return im; }, sec = (t, ...kids) => { const s = document.createElement('section'), h = document.createElement('h3'), d = document.createElement('div'); h.textContent = t; d.className = 'pics'; d.append(...kids); s.append(h, d); return s; };
  $('groups').replaceChildren(...(lost.length ? [sec('No 2027 date found. Pick a day, or leave them out.', ...lost.map(p => { const l = document.createElement('label'), d = document.createElement('input'); d.type = 'date'; d.min = '2027-01-01'; d.max = idOf(Math.max(0, Math.min(364, todayIdx()))); d.setAttribute('aria-label', 'Day for this photo'); d.onchange = () => { const i = idxOf(d.value); if (i >= 0 && d.value <= d.max) { p.i = i; sorted(0); } }; l.append(pic(p), d); return l; }))] : []),
    ...days.map(i => { const s = sec(nice(i), ...batch.filter(p => p.i === i).map(pic)), t = document.createElement('input'), old = entry(i); t.maxLength = 200; t.placeholder = 'One line, if you like'; t.setAttribute('aria-label', `Line for ${nice(i)}`); t.value = notes[i] ?? (old ? old.line : ''); t.oninput = () => { notes[i] = t.value; }; s.append(t); return s; }));
  $('sort-save').disabled = !days.length; $('sort-save').textContent = days.length ? `Save ${plural(days.length, 'day')}` : 'Save';
}
$('batch').addEventListener('change', () => sortIn($('batch')));
$('sort-cancel').onclick = () => { if (busy) return; sortIn.run = null; batch = []; show('sort', false); };
$('sort-save').onclick = async () => {
  const days = [...new Set(batch.filter(p => p.i >= 0).map(p => p.i))].sort((a, b) => a - b); if (!days.length || busy) return;
  busy = true; $('sort-save').disabled = true; let done = 0;
  try { for (const i of days) { $('sort-msg').textContent = `Saving day ${done + 1} of ${days.length}`; const old = entry(i), have = old ? old.pics : [], r = await uploadAll([...have, ...batch.filter(p => p.i === i)].slice(0, MAX_PHOTOS)), line = (notes[i] ?? (old ? old.line : '')).trim(), doc = { line, kind: old ? old.kind : 'moment', at: new Date().toISOString(), photos: r.out }; if (old && old.mood) doc.mood = old.mood; if (old && old.land) doc.land = old.land; try { await store.set(idOf(i), doc); } catch (e) { if (e.refused) discard(r.fresh); throw e; } batch = batch.filter(p => p.i !== i); done++; } show('sort', false); say(''); goTo(days[days.length - 1]); }
  catch (e) { sorted(0); $('sort-msg').textContent = e && e.code === 'full' ? 'Your photo space is full. The days above were not saved.' : `${plural(done, 'day')} saved. The days above did not save, so try again in a moment.`; }
  busy = false; $('sort-save').disabled = !batch.some(p => p.i >= 0); render();
};

/* ---------- saved days ---------- */
store.subscribe(docs => {
  const first = state !== 'ready'; mine = Object.entries(docs).map(([id, v]) => readDay(id, v)).filter(Boolean).sort((a, b) => a.i - b.i); wish = docs.seed ? String(docs.seed.line || '').slice(0, 200) : ''; state = 'ready'; if (first) { say(''); invite(); } list(); render(); if (!$('map').hidden) openMap();
}, off => { if (state === 'ready') return; state = off ? 'off' : 'slow'; render(); });
// The page can stay open past midnight.
setInterval(() => { const t = todayIdx(); if (t === lastToday) return; const follow = day === lastToday || lastToday < 0; lastToday = t; if (follow && !unsaved() && !editing && !sailing) goTo(Math.max(0, last())); else render(); }, 30000);
render();
// The words come first; the ship follows as soon as it is ready. Without 3D the page works on its own.
import('./world.js').then(m => { if (!m.World.ok) { show('world', false); return; } World = m.World; World.on({ photo: i => { const e = entry(i); if (e && !unsaved()) inside(e); } }); size(); scene(); }).catch(() => show('world', false));
