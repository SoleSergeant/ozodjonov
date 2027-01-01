// The page at /calc: keys, screens, pictures and voice.
import { CalcError, exact, hasTrig, hasX, html, num, poly, read, show, sub, usesDecimals, work, type Mode, type Value } from './math.ts';
import { binomial, data, inverseNormal, iterate, normal, quadratic, simultaneous, table, value } from './tools.ts';
import { hear, type Heard } from './speech.ts';
import { findMaths, raise, type Letter } from './picture.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const all = <T extends HTMLElement = HTMLElement>(q: string, at: ParentNode = document) => [...at.querySelectorAll<T>(q)];
const store = {
  get(k: string) { try { return JSON.parse(localStorage.getItem(`calc-${k}`) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(`calc-${k}`, JSON.stringify(v)); } catch { /* private window */ } },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const main = $<HTMLInputElement>('main');
type Tab = 'calculate' | 'solve' | 'table' | 'statistics' | 'shot' | 'voice';

let mode: Mode = store.get('mode') === 'rad' ? 'rad' : 'deg';
let ans: Value = { n: Number(store.get('ans')) || 0, e: null };
if (Number.isInteger(ans.n) && Math.abs(ans.n) < 1e12) ans = { n: ans.n, e: ans.n ? [{ p: BigInt(ans.n), q: 1n, r: 1, k: 0 }] : [] };
let log: { src: string; text: string }[] = Array.isArray(store.get('log')) ? store.get('log') : [];
let done = false; // "=" was pressed, so the next key starts again or carries on from Ans
let active = main;
let tab: Tab = 'calculate';
const scope = () => ({ mode, ans });
const plain = (v: Value) => exact(v)?.text ?? num(v.n, 14);
const shown = (v: Value, decimals = false) => {
  const s = show(v, decimals);
  return `${s.side ? `<small>${s.side}</small>` : ''}<span${s.main.length > 12 && !s.main.includes('<') ? ' class="long"' : ''}>${s.main}</span>`;
};

// ---------- typing ----------
const past = new WeakMap<HTMLInputElement, { v: string; at: number }[]>();
const now = new WeakMap<HTMLInputElement, string>();
function changed(el: HTMLInputElement) {
  const before = now.get(el) ?? el.defaultValue;
  if (before !== el.value) past.set(el, [...(past.get(el) ?? []), { v: before, at: before.length }].slice(-100));
  now.set(el, el.value);
  refresh(el);
}
function set(el: HTMLInputElement, v: string, at = v.length) {
  el.value = v;
  el.setSelectionRange(at, at);
  changed(el);
  if (at === v.length) el.scrollLeft = el.scrollWidth;
}
/** After "=", an operator carries on from the answer and anything else starts a new calculation. */
function carry(text: string) {
  if (!done || active !== main) return;
  done = false;
  main.value = /^[+−×÷/^²!CPE*-]/.test(text) ? 'Ans' : '';
  main.setSelectionRange(main.value.length, main.value.length);
}
function put(text: string) {
  carry(text);
  const a = active.selectionStart ?? active.value.length, b = active.selectionEnd ?? a;
  set(active, active.value.slice(0, a) + text + active.value.slice(b), a + text.length);
}
function undo() {
  const list = past.get(active) ?? [], last = list.pop();
  if (!last) return;
  done = false;
  active.value = last.v; now.set(active, last.v);
  active.setSelectionRange(last.at, last.at);
  refresh(active);
}
const CHUNK = /(?:(?:sin|cos|tan)(?:⁻¹)?|ln|log|√|e\^)\($|Ans$|[\s\S]$/;
const acts: Record<string, () => void> = {
  del() {
    if (done && active === main) { done = false; }
    const a = active.selectionStart ?? 0, b = active.selectionEnd ?? a;
    const from = a === b ? a - (CHUNK.exec(active.value.slice(0, a))?.[0].length ?? 0) : a;
    set(active, active.value.slice(0, from) + active.value.slice(b), from);
  },
  ac() { done = false; set(active, ''); },
  left() { done = false; const a = active.selectionStart ?? 0, n = CHUNK.exec(active.value.slice(0, a))?.[0].length ?? 0; active.setSelectionRange(a - n, a - n); },
  right() {
    done = false;
    const a = active.selectionEnd ?? 0, n = /^(?:(?:(?:sin|cos|tan)(?:⁻¹)?|ln|log|√|e\^)\(|Ans|[\s\S])/.exec(active.value.slice(a))?.[0].length ?? 0;
    active.setSelectionRange(a + n, a + n);
  },
  undo,
  async copy() {
    const lines = log.slice(-20).map((l) => `${l.src} = ${l.text}`);
    if (!lines.length) return hint('There’s no working to copy yet.');
    try { await navigator.clipboard.writeText(lines.join('\n')); hint(`Copied ${lines.length === 1 ? '1 line' : `${lines.length} lines`} of working.`); } catch { hint('Your browser didn’t let me copy.', true); }
  },
  eq() {
    if (active === main) return equals();
    if (active.id === 'shot-text') return useShot();
    const list = all<HTMLInputElement>('input[data-in]', $(`p-${tab}`)).filter((i) => i.offsetParent);
    (list[list.indexOf(active) + 1] ?? list[0])?.focus();
  },
};
for (const box of [$('fns'), $('pad')]) {
  box.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the cursor where it is
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.act) acts[b.dataset.act](); else if (b.dataset.put) put(b.dataset.put);
    if (e.detail && document.activeElement !== active) active.focus({ preventScroll: true });
  });
}
document.addEventListener('focusin', (e) => { const t = e.target as HTMLInputElement; if (t.matches?.('input[data-in]')) active = t; });
document.addEventListener('beforeinput', (e) => {
  const t = e.target as HTMLInputElement;
  if (t === main && done) { if (e.data && e.inputType.startsWith('insert')) carry(e.data); else done = false; }
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.matches('input[data-in]')) return;
  const at = t.selectionStart ?? 0, nice = t.value.replace(/\*/g, '×').replace(/-/g, '−');
  if (nice !== t.value) { t.value = nice; t.setSelectionRange(at, at); }
  changed(t);
});
document.addEventListener('keydown', (e) => {
  if (document.documentElement.classList.contains('hi')) {
    if (e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift') return;
    if (document.activeElement === $('start') && (e.key === 'Enter' || e.key === ' ')) return;
    leave();
    if (e.key.length !== 1 || e.key === ' ') return e.preventDefault();
  }
  const t = e.target as HTMLElement, typing = t.matches('input[data-in]');
  if (e.key === 'Escape') { if (tab === 'shot' || tab === 'voice') go('calculate'); else if (typing) acts.ac(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && typing) { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing && e.key === 'Enter') { e.preventDefault(); return acts.eq(); }
  if (typing && e.key === '=' && active === main && !/x/i.test(main.value)) { e.preventDefault(); return equals(); } // an "=" after x is part of an equation
  if (typing && e.key === 'Backspace' && active.selectionStart === active.selectionEnd) { e.preventDefault(); return acts.del(); }
  if (!typing && e.key.length === 1 && e.key !== ' ' && tab === 'calculate') main.focus();
});

// ---------- the face ----------
const faces = all<HTMLElement & SVGElement>('.face');
function look(x: number, y: number) {
  for (const f of faces) {
    const b = f.getBoundingClientRect();
    if (!b.width) continue;
    const dx = Math.max(-2, Math.min(1, Math.round((x - b.x - b.width / 2) / 90))), dy = Math.max(-1, Math.min(1, Math.round((y - b.y - b.height / 2) / 90)));
    f.querySelector('.pupils')!.setAttribute('transform', `translate(${dx} ${dy})`);
  }
}
addEventListener('pointermove', (e) => look(e.clientX, e.clientY), { passive: true });
addEventListener('pointerdown', (e) => look(e.clientX, e.clientY), { passive: true });
setInterval(() => {
  if (calm.matches || document.hidden) return;
  faces.forEach((f) => f.classList.add('blink'));
  setTimeout(() => faces.forEach((f) => f.classList.remove('blink')), 130);
}, 4200);

// ---------- calculate ----------
function hint(text: string, bad = false) {
  $('hint').textContent = text;
  $('hint').classList.toggle('bad', bad);
  $('face').classList.toggle('oops', bad);
}
const EASY = ['You really needed me for that?', 'I won’t tell anyone.', 'Your fingers were busy, I’m sure.', 'That one was free.'];
let easy = Math.floor(Math.random() * EASY.length);

function drawLog() {
  $('log').replaceChildren(...log.slice(-50).reverse().map((l) => {
    const row = document.createElement('div'), b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span');
    row.setAttribute('role', 'listitem');
    a.textContent = l.src; c.textContent = l.text; b.type = 'button'; b.title = 'Use this again';
    b.append(a, c);
    b.onclick = () => { done = false; active = main; set(main, l.src); main.focus(); };
    row.append(b);
    return row;
  }));
}
function drawMain() {
  const src = main.value.trim();
  $('pretty').innerHTML = $('answer').innerHTML = '';
  hint(src ? '' : log.length ? '' : 'Type a calculation, or use the keys.');
  if (!src) return;
  try {
    const { left, right } = read(src);
    const drawn = html(left) + (right ? ` = ${html(right)}` : '');
    if (/class=|<sup|<sub/.test(drawn)) $('pretty').innerHTML = drawn;
    if (right || hasX(left)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'go'; b.textContent = right ? 'Solve it' : 'Make a table';
      b.onclick = equals;
      return $('answer').replaceChildren(b);
    }
    $('answer').innerHTML = shown(work(left, scope()), usesDecimals(left));
  } catch (e) { if (!(e instanceof CalcError)) throw e; }
}
function equals() {
  const src = main.value.trim();
  if (!src) return;
  try {
    const { left, right } = read(src);
    if (right) return solve(src);
    if (hasX(left)) return tabulate(src);
    const v = work(left, scope()), text = show(v, usesDecimals(left)).text;
    drawMain();
    if (done && /ans/i.test(src)) $('answer').innerHTML = shown(v, usesDecimals(left)); // "=" again works on from the new answer, as on a Casio
    if (!done || /ans/i.test(src)) { log = [...log, { src, text }].slice(-50); store.set('log', log); drawLog(); $('log').scrollTop = 0; }
    ans = v; store.set('ans', v.n);
    // Once "=" is pressed Ans is this answer, so what's on show must not be worked out again from it.
    done = true;
    const silly = /^\d[+−×]\d$/.test(src);
    hint(silly ? EASY[easy++ % EASY.length] : `= ${text}`);
    if (!silly) $('hint').textContent = '';
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    hint(e.message, true);
  }
}
/** An equation goes to Solve, or to Table when it's more than a quadratic. */
function solve(src: string) {
  const { left, right } = read(src);
  let c: Value[] | null = null;
  const a = poly(left, scope()), b = right ? poly(right, scope()) : [];
  if (a && b) { const zero: Value = { n: 0, e: [] }; c = Array.from({ length: Math.max(a.length, b.length, 3) }, (_, i) => sub(a[i] ?? zero, b[i] ?? zero)); while (c.length > 3 && c[c.length - 1].n === 0) c.pop(); }
  if (!c || c.length > 3) {
    const [l, r = '0'] = src.split('=');
    return tabulate(/^\s*0\s*$/.test(r) ? l : `${l}−(${r})`);
  }
  go('solve'); part('solve', 'quad');
  ['qa', 'qb', 'qc'].forEach((id, i) => { const el = $<HTMLInputElement>(id); el.value = plain(c![2 - i]); now.set(el, el.value); });
  drawQuad();
}
function tabulate(src: string) { go('table'); part('table', 'vals'); set($<HTMLInputElement>('tf'), src.trim()); }

// ---------- solve, table, statistics ----------
const text = (id: string) => $<HTMLInputElement>(id).value.trim();
const val = (id: string) => value(text(id), scope());
const line = (a: string, b: string) => `<div class="line"><span>${a}</span><b>${b}</b></div>`;
const quiet = (s: string) => `<p>${s}</p>`;
/** Runs one of the tools: a message in place of the answer when something's missing or wrong. */
function out(id: string, ids: string[], empty: string, run: () => string) {
  if (ids.some((i) => !text(i))) { $(id).innerHTML = quiet(empty); return; }
  try { $(id).innerHTML = run(); } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    const p = document.createElement('p'); p.textContent = e.soft ? empty : e.message;
    $(id).replaceChildren(p);
  }
}
const pair = (v: Value) => { const s = show(v); return `${s.main}${s.side ? ` <small>${s.side}</small>` : ''}`; };
function drawQuad() {
  out('quad-out', ['qa', 'qb', 'qc'], 'Type the three numbers. Use 0 if one is missing.', () => {
    const a = val('qa'), q = quadratic(a, val('qb'), val('qc'));
    const roots = q.roots.length ? q.roots.map((r) => `<span><i>x</i> = ${pair(r)}</span>`).join('<small>or</small>') : '<span>No real roots</span>';
    if (!q.turn) return `<div class="big">${roots}</div>`;
    const [h, k] = q.turn, m = a.n === 1 ? '' : a.n === -1 ? '−' : show(a).main;
    const square = `${m}${h.n === 0 ? '<i>x</i>²' : `(<i>x</i> ${h.n > 0 ? '−' : '+'} ${show(h.n > 0 ? h : sub({ n: 0, e: [] }, h)).main})²`}${k.n === 0 ? '' : ` ${k.n > 0 ? '+' : '−'} ${show(k.n > 0 ? k : sub({ n: 0, e: [] }, k)).main}`}`;
    return `<div class="big">${roots}</div>${line('Discriminant, <i>b</i>² − 4<i>ac</i>', show(q.disc).main)}${line('Real roots', q.roots.length === 1 ? '1, repeated' : String(q.roots.length))}${line(`Turning point (${a.n > 0 ? 'lowest' : 'highest'})`, `(${num(h.n)}, ${num(k.n)})`)}${line('Completed square', square)}`;
  });
}
function drawSim() {
  const ids = ['s1a', 's1b', 's1c', 's2a', 's2b', 's2c'];
  out('sim-out', ids, 'Type all six numbers.', () => { const s = simultaneous(ids.map(val)); return `<div class="big"><span><i>x</i> = ${pair(s.x)}</span><span><i>y</i> = ${pair(s.y)}</span></div>`; });
}
const formula = (id: string) => { const r = read(text(id)); if (r.right) throw new CalcError('Type only the part after “y =”.'); return r.left; };
function drawTable() {
  let trig = false;
  for (const id of ['tf', 'if']) try { trig ||= !!$(id).offsetParent && hasTrig(formula(id)); } catch { /* still typing */ }
  $('table-mode').hidden = !trig;
  out('vals-out', ['tf', 't0', 't1', 't2'], 'Type a formula with x, such as x³ − 4x + 1.', () => {
    const rows = table(formula('tf'), val('t0').n, val('t1').n, val('t2').n, scope(), (n) => num(n, 6));
    return `<table><thead><tr><th><i>x</i></th><th><i>y</i></th><th><span class="sr">Note</span></th></tr></thead><tbody>${rows.map((r) => `<tr${r.note ? ' class="mark"' : ''}><td>${num(r.x, 8)}</td><td>${r.y === null ? 'no value' : num(Math.abs(r.y) < 1e-12 ? 0 : r.y, 7)}</td><td>${r.note}</td></tr>`).join('')}</tbody></table>`;
  });
  out('iter-out', ['if', 'i0'], 'Type what to do to x each time, such as √(x + 2).', () => {
    const r = iterate(formula('if'), val('i0').n, scope());
    return `${quiet(r.settled ? `It settles at ${num(r.xs[r.xs.length - 1], 6)}.` : `It hasn’t settled after ${r.xs.length - 1} steps.`)}<table><thead><tr><th>Step</th><th><i>x</i></th></tr></thead><tbody>${r.xs.map((x, i) => `<tr><td><i>x</i><sub>${i + 1}</sub></td><td>${num(x, 8)}</td></tr>`).join('')}</tbody></table>`;
  });
}
const field = (label: string) => { const i = $<HTMLInputElement>('qa').cloneNode() as HTMLInputElement; i.removeAttribute('id'); i.value = ''; i.setAttribute('aria-label', label); return i; };
function addRow() {
  const n = $('data-rows').children.length + 1, row = document.createElement('div'), freq = field(`Frequency ${n}`);
  row.className = 'row'; freq.placeholder = '1';
  row.append(field(`Value ${n}`), freq);
  $('data-rows').append(row);
}
function drawData() {
  const rows = all('.row', $('data-rows')).map((r) => all<HTMLInputElement>('input', r).map((i) => i.value.trim()));
  if (rows[rows.length - 1]?.some(Boolean)) addRow();
  const used = rows.filter(([x]) => x);
  if (!used.length) { $('data-out').innerHTML = quiet('Type your values. Leave a frequency empty if it’s 1.'); return; }
  out('data-out', [], 'One of the values isn’t finished.', () => {
    const d = data(used.map(([x, f]) => [value(x, scope()).n, f ? value(f, scope()).n : 1]));
    return `<div class="big"><span><small>Mean</small> ${num(d.mean, 6)}</span><span><small>Std. deviation, σ</small> ${num(d.sd, 5)}</span></div>${line('Variance, σ²', num(d.variance, 7))}${line('Median', num(d.median, 8))}${line('Number of values, <i>n</i>', String(d.n))}${line('Σ<i>x</i>', num(d.sx))}${line('Σ<i>x</i>²', num(d.sxx))}${d.sample === null ? '' : line('Sample std. deviation, <i>s</i>', num(d.sample, 7))}`;
  });
}
const chance = (p: number) => num(p < 1e-12 ? 0 : p, 6);
function drawBin() {
  out('bin-out', ['bn', 'bp', 'br'], 'Type all three numbers.', () => {
    const r = val('br').n, b = binomial(val('bn').n, val('bp').n, r);
    return line(`P(X = ${r})`, chance(b.exactly)) + line(`P(X ≤ ${r})`, chance(b.atMost)) + line(`P(X ≥ ${r})`, chance(b.atLeast)) + line('Mean, <i>np</i>', num(b.mean)) + line('Variance, <i>np</i>(1 − <i>p</i>)', num(b.variance));
  });
}
function drawNorm() {
  out('norm-out', ['nm', 'ns'], 'Type the mean and the standard deviation.', () => {
    if (!text('n0') && !text('n1')) return quiet('Type “from”, “to” or both.');
    const lo = text('n0') ? val('n0').n : -Infinity, hi = text('n1') ? val('n1').n : Infinity, r = normal(val('nm').n, val('ns').n, lo, hi);
    const label = lo === -Infinity ? `P(X &lt; ${num(hi)})` : hi === Infinity ? `P(X &gt; ${num(lo)})` : `P(${num(lo)} &lt; X &lt; ${num(hi)})`;
    return line(label, chance(r.p)) + (Number.isFinite(r.za) ? line('<i>z</i> for “from”', num(r.za, 5)) : '') + (Number.isFinite(r.zb) ? line('<i>z</i> for “to”', num(r.zb, 5)) : '');
  });
  if (!text('np')) $('inv-out').innerHTML = '';
  else out('inv-out', ['nm', 'ns', 'np'], 'Type the mean and the standard deviation.', () => line('<i>x</i>', num(inverseNormal(val('nm').n, val('ns').n, val('np').n), 6)));
}
function drawShot() {
  try { const r = read(text('shot-text')); $('shot-pretty').innerHTML = html(r.left) + (r.right ? ` = ${html(r.right)}` : ''); } catch { $('shot-pretty').textContent = ''; }
}
function refresh(el: HTMLInputElement) {
  if (el === main) return drawMain();
  const p = el.closest('.screen')!.id;
  if (p === 'p-solve') { drawQuad(); drawSim(); } else if (p === 'p-table') drawTable(); else if (p === 'p-shot') drawShot(); else { drawData(); drawBin(); drawNorm(); }
}

// ---------- screens ----------
function go(to: Tab) {
  if (to !== 'voice') stopListening();
  tab = to;
  const top = to === 'shot' || to === 'voice' ? 'calculate' : to;
  for (const t of all('[data-tab]')) { const on = t.dataset.tab === top; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; }
  for (const s of all('.screen')) s.hidden = s.id !== `p-${to}`;
  const check = to === 'shot' && !$('shot-check').hidden;
  $('fns').hidden = !(to === 'calculate' || to === 'table' || check);
  $('pad').hidden = to === 'voice' || (to === 'shot' && !check);
  const first = all<HTMLInputElement>('input[data-in]', $(`p-${to}`)).find((i) => i.offsetParent);
  if (first) { active = first; first.focus({ preventScroll: true }); }
  if (to === 'table') drawTable();
}
function part(where: 'solve' | 'table' | 'statistics', name: string) {
  const s = $(`p-${where}`);
  all('[data-sub]', s).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sub === name)));
  all('[data-part]', s).forEach((p) => { p.hidden = p.dataset.part !== name; });
  const first = all<HTMLInputElement>(`[data-part="${name}"] input[data-in]`, s)[0];
  active = first;
  if (first.offsetParent) first.focus({ preventScroll: true });
  if (where === 'table') drawTable();
}
function setMode(m: Mode) {
  mode = m; store.set('mode', m);
  all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  if (!(done && /ans/i.test(main.value))) { done = false; drawMain(); }
  drawTable();
}
all('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode as Mode); });
all('[data-sub]').forEach((b) => { b.onclick = () => part(b.closest('.screen')!.id.slice(2) as 'solve', b.dataset.sub!); });
all('[data-back]').forEach((b) => { b.onclick = () => go('calculate'); });
all('[data-tab]').forEach((b, i, list) => {
  b.onclick = () => go(b.dataset.tab as Tab);
  b.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = list[(i + step + list.length) % list.length];
    go(next.dataset.tab as Tab); next.focus();
  };
});

// ---------- pictures ----------
let reader: Promise<import('tesseract.js').Worker> | undefined;
function getReader() {
  reader ??= (async () => {
    const { createWorker, PSM } = await import('tesseract.js');
    const w = await createWorker('eng', 1, { workerPath: `${location.origin}/ocr/worker.min.js`, corePath: `${location.origin}/ocr`, langPath: `${location.origin}/ocr`, workerBlobURL: false, gzip: true });
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    return w;
  })();
  reader.catch(() => { reader = undefined; });
  return reader;
}
/** Bigger, grey, and dark on light: what the reader likes best. */
async function ready(file: Blob): Promise<HTMLCanvasElement> {
  const pic = await createImageBitmap(file);
  const k = Math.min(3, Math.max(0.2, 2200 / pic.width)), pad = 30;
  const c = document.createElement('canvas');
  c.width = Math.round(pic.width * k) + pad * 2; c.height = Math.round(pic.height * k) + pad * 2;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(pic, pad, pad, c.width - pad * 2, c.height - pad * 2);
  const inner = g.getImageData(pad, pad, c.width - pad * 2, c.height - pad * 2), d = inner.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * a + 255 * (1 - a); sum += d[i]; }
  const dark = sum / (d.length / 4) < 115;
  for (let i = 0; i < d.length; i += 4) { const v = dark ? 255 - d[i] : d[i]; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.putImageData(inner, pad, pad);
  return c;
}
let turn = 0, picture = '';
async function readPicture(file: Blob) {
  const mine = ++turn;
  if (document.documentElement.classList.contains('hi')) leave();
  $('shot-pick').hidden = true; $('shot-done').hidden = false; $('shot-check').hidden = true;
  go('shot');
  URL.revokeObjectURL(picture);
  $<HTMLImageElement>('shot-img').src = picture = URL.createObjectURL(file);
  $('shot-state').textContent = 'Reading it. The first picture takes a little longer.';
  try {
    const canvas = await ready(file), w = await getReader();
    const { data: d } = await w.recognize(canvas, {}, { text: true, blocks: true });
    if (mine !== turn) return;
    const lines = (d.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => raise(l.words.map((x) => x.symbols as Letter[])));
    const found = findMaths(lines.length ? lines : d.text.split('\n'));
    $('shot-state').textContent = found.length ? '' : 'I couldn’t find any maths in this picture. Try a tighter screenshot of just the equation, or type it here.';
    $('shot-more').replaceChildren(...found.slice(1).map((s) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = () => set($<HTMLInputElement>('shot-text'), s); return b; }));
    $('shot-check').hidden = false;
    set($<HTMLInputElement>('shot-text'), found[0] ?? '');
    if (tab === 'shot') go('shot');
  } catch {
    if (mine !== turn) return;
    $('shot-state').textContent = 'I couldn’t open that picture. Check your internet, or try a different one.';
  }
}
function useShot() {
  const src = text('shot-text');
  if (!src) return;
  try { read(src); } catch (e) { $('shot-state').textContent = (e as Error).message; return; }
  go('calculate'); done = false; set(main, src); equals();
}
$('shot-use').onclick = useShot;
$('shot-open').onclick = () => { $('shot-pick').hidden = false; $('shot-done').hidden = $('shot-check').hidden = true; turn++; go('shot'); void getReader().catch(() => {}); };
$<HTMLInputElement>('shot-file').onchange = (e) => { const i = e.target as HTMLInputElement; if (i.files?.[0]) void readPicture(i.files[0]); i.value = ''; };
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void readPicture(f); } });
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dropping'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('dropping'); const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) void readPicture(f); });

// ---------- voice ----------
type Speech = { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; abort(): void; onresult: (e: any) => void; onerror: (e: { error: string }) => void; onend: () => void };
const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
let ear: Speech | null = null, said = '';
$('voice-open').hidden = !Recognition;
function stopListening() { const e = ear; ear = null; e?.abort(); $('p-voice').classList.remove('on'); }
function listen() {
  stopListening();
  go('voice');
  said = '';
  $('voice-state').textContent = 'Listening'; $('voice-said').textContent = 'Say a calculation.';
  $('voice-box').hidden = $('voice-use').hidden = true;
  const r: Speech = new Recognition();
  ear = r; r.lang = 'en-GB'; r.interimResults = true; r.maxAlternatives = 5;
  let problem = 'I didn’t hear anything', finished = false;
  r.onresult = (e) => {
    if (ear !== r) return;
    const last = e.results[e.results.length - 1], options = [...last].map((a: { transcript: string }) => a.transcript.trim());
    $('voice-said').textContent = `“${options[0]}”`;
    if (!last.isFinal) return;
    finished = true;
    heard(options);
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') problem = 'The microphone is blocked. Allow it in your browser’s address bar';
    else if (e.error === 'network') problem = 'I need the internet to understand speech';
    else if (e.error === 'audio-capture') problem = 'I can’t find a microphone';
  };
  r.onend = () => { if (ear !== r) return; ear = null; $('p-voice').classList.remove('on'); if (!finished) { $('voice-state').textContent = problem; $('voice-said').textContent = ''; } };
  try { r.start(); $('p-voice').classList.add('on'); } catch { $('voice-state').textContent = 'I couldn’t start the microphone'; }
}
function heard(options: string[]) {
  const usable = (h: Heard | null) => { if (!h) return false; if ('text' in h) try { read(h.text); } catch { return false; } return true; };
  const at = options.findIndex((o) => usable(hear(o)));
  if (at < 0) { $('voice-state').textContent = 'I didn’t catch any maths'; return; }
  const h = hear(options[at])!;
  $('voice-said').textContent = `“${options[at]}”`;
  if (h.do === 'type') {
    said = h.text;
    const { left, right } = read(said);
    $('voice-state').textContent = 'I heard';
    $('voice-pretty').innerHTML = html(left) + (right ? ` = ${html(right)}` : '');
    try { $('voice-answer').innerHTML = right || hasX(left) ? '' : `= ${shown(work(left, scope()), usesDecimals(left))}`; } catch (e) { $('voice-answer').textContent = ''; $('voice-state').textContent = (e as Error).message; }
    $('voice-box').hidden = $('voice-use').hidden = false;
    $('voice-use').focus();
    return;
  }
  if (h.do === 'solve') return solve(h.text);
  if (h.do === 'table') return tabulate(h.text);
  if (h.do === 'tab') return go(h.tab);
  go('calculate');
  if (h.do === 'mode') { setMode(h.mode); hint(`Using ${h.mode === 'deg' ? 'degrees' : 'radians'}.`); }
  else acts[{ undo: 'undo', clear: 'ac', delete: 'del', equals: 'eq' }[h.do]]();
}
$('voice-open').onclick = listen;
$('voice-again').onclick = listen;
$('voice-use').onclick = () => { go('calculate'); done = false; set(main, said); equals(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && ear) { stopListening(); $('voice-state').textContent = 'I stopped listening'; } });

// ---------- start ----------
function leave() {
  const root = document.documentElement;
  if (!root.classList.contains('hi') || root.classList.contains('leaving')) return;
  try { sessionStorage.setItem('calc-hi', '1'); } catch { /* private window */ }
  all('.keys button').forEach((b, i) => b.style.setProperty('--i', String(i)));
  const end = () => root.classList.remove('hi', 'leaving');
  main.focus({ preventScroll: true });
  if (calm.matches) { end(); main.focus({ preventScroll: true }); return; }
  root.classList.add('leaving');
  setTimeout(end, 950);
  main.focus({ preventScroll: true });
}
function welcome() {
  const h = $('hello'), words = h.textContent!, big = $('welcome').querySelector('.face')!;
  $('start').onclick = leave;
  if (calm.matches) return;
  h.setAttribute('aria-label', words);
  const on = document.createElement('span'), rest = document.createElement('span');
  on.ariaHidden = rest.ariaHidden = 'true'; rest.className = 'wait'; rest.textContent = words;
  h.replaceChildren(on, rest);
  let i = 0;
  const say = () => {
    i++;
    on.textContent = words.slice(0, i); rest.textContent = words.slice(i);
    big.classList.toggle('talk', i < words.length && i % 4 < 2 && words[i - 1] !== ',');
    if (i < words.length) setTimeout(say, words[i - 1] === ',' ? 520 : 42);
  };
  setTimeout(say, 450);
}
for (let i = 0; i < 4; i++) addRow();
part('solve', 'quad'); part('table', 'vals'); part('statistics', 'data');
drawSim(); drawData(); drawBin(); drawNorm(); drawQuad(); drawLog(); setMode(mode);
active = main;
if (document.documentElement.classList.contains('hi')) welcome(); else main.focus({ preventScroll: true });
