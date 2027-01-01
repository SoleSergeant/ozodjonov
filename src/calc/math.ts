// Reads a calculation the way it's written in class, and works it out. Fractions, roots and π stay
// exact where they can: an exact value is a sum of terms p/q · √r · π^k.
export type Term = { p: bigint; q: bigint; r: number; k: number };
export type Value = { n: number; e: Term[] | null };
export type Mode = 'deg' | 'rad';
export type Node =
  | { t: 'num'; v: Value; s: string; dec: boolean }
  | { t: 'const'; s: 'π' | 'e' | 'x' | 'Ans' }
  | { t: 'group' | 'neg' | 'fact' | 'deg'; a: Node }
  | { t: 'bin'; op: '+' | '−' | '×' | '÷' | '/' | '' | 'C' | 'P' | '^'; a: Node; b: Node }
  | { t: 'fn'; f: string; a: Node; base?: Node };

/** `soft`: only unfinished, so stay quiet while the person is still typing. */
export class CalcError extends Error {
  soft: boolean;
  constructor(message: string, soft = false) { super(message); this.soft = soft; }
}
const unfinished = () => new CalcError('This isn’t finished yet.', true);

// ---------- exact values ----------
const LIMIT = 10n ** 15n;
const abs = (a: bigint) => (a < 0n ? -a : a);
const gcd = (a: bigint, b: bigint): bigint => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };

function tidy(terms: Term[]): Term[] | null {
  const sum = new Map<string, Term>();
  for (const t of terms) {
    const key = `${t.r}|${t.k}`;
    const o = sum.get(key) ?? { p: 0n, q: 1n, r: t.r, k: t.k };
    let p = o.p * t.q + t.p * o.q, q = o.q * t.q;
    if (q < 0n) { p = -p; q = -q; }
    const g = gcd(p, q) || 1n;
    sum.set(key, { p: p / g, q: q / g, r: t.r, k: t.k });
  }
  const out = [...sum.values()].filter((t) => t.p !== 0n);
  return out.length > 4 || out.some((t) => abs(t.p) > LIMIT || t.q > LIMIT || t.r > 1e6 || Math.abs(t.k) > 6) ? null : out;
}
const toNumber = (e: Term[]) => e.reduce((s, t) => s + (Number(t.p) / Number(t.q)) * Math.sqrt(t.r) * Math.PI ** t.k, 0);
const make = (e: Term[] | null, n: number): Value => {
  const t = e && tidy(e);
  return { e: t, n: t ? toNumber(t) : n };
};
export const frac = (p: bigint | number, q: bigint | number = 1n): Value => make([{ p: BigInt(p), q: BigInt(q), r: 1, k: 0 }], Number(p) / Number(q));
const near = (n: number): Value => ({ n, e: null });
/** The value as a plain fraction, or null. */
export function rational(v: Value): { p: bigint; q: bigint } | null {
  if (!v.e) return null;
  if (!v.e.length) return { p: 0n, q: 1n };
  return v.e.length === 1 && v.e[0].r === 1 && v.e[0].k === 0 ? v.e[0] : null;
}
const whole = (v: Value) => { const r = rational(v); return r && r.q === 1n ? r.p : null; };
const isZero = (v: Value) => (v.e ? v.e.length === 0 : v.n === 0);

export const add = (a: Value, b: Value) => make(a.e && b.e && [...a.e, ...b.e], a.n + b.n);
export const neg = (a: Value) => make(a.e && a.e.map((t) => ({ ...t, p: -t.p })), -a.n);
export const sub = (a: Value, b: Value) => add(a, neg(b));
/** √(a·b) as s·√r, for whole a and b. */
function squareOut(n: number): [number, number] {
  let s = 1;
  for (let f = 2; f * f <= n; f++) while (n % (f * f) === 0) { n /= f * f; s *= f; }
  return [s, n];
}
export function mul(a: Value, b: Value): Value {
  const e = a.e && b.e && a.e.flatMap((x) => b.e!.map((y) => {
    const r = x.r * y.r;
    const [s, rest] = r > 1e9 ? [1, 1e9] : squareOut(r);
    return { p: x.p * y.p * BigInt(s), q: x.q * y.q, r: rest, k: x.k + y.k };
  }));
  return make(e, a.n * b.n);
}
export function div(a: Value, b: Value): Value {
  if (isZero(b)) throw new CalcError('You can’t divide by 0.');
  if (b.e?.length === 1) {
    const t = b.e[0];
    return mul(a, make([{ p: t.q, q: t.p * BigInt(t.r), r: t.r, k: -t.k }], 1 / b.n));
  }
  if (a.e && b.e?.length === 2 && b.e.every((t) => t.k === 0)) { // 1/(1 + √3): multiply by 1 − √3
    const flip = make([b.e[0], { ...b.e[1], p: -b.e[1].p }], 0);
    const low = mul(b, flip);
    if (rational(low) && !isZero(low)) return div(mul(a, flip), low);
  }
  return near(a.n / b.n);
}
export function sqrt(a: Value): Value {
  if (a.n < 0) throw new CalcError('A negative number has no real square root.');
  const r = rational(a);
  if (r && r.p * r.q < 10n ** 12n) {
    const [s, rest] = squareOut(Number(r.p * r.q));
    return make([{ p: BigInt(s), q: r.q, r: rest || 1, k: 0 }].filter(() => r.p !== 0n), Math.sqrt(a.n));
  }
  return near(Math.sqrt(a.n));
}
function nthRoot(v: bigint, n: number): bigint | null { // exact, or null
  const g = BigInt(Math.round(Math.abs(Number(v)) ** (1 / n)));
  return g ** BigInt(n) === abs(v) ? (v < 0n ? -g : g) : null;
}
export function pow(a: Value, b: Value): Value {
  const r = rational(b);
  if (isZero(a)) {
    if (b.n > 0) return frac(0);
    throw new CalcError(b.n === 0 ? '0⁰ has no value.' : 'You can’t divide by 0.');
  }
  if (r && r.q === 1n && abs(r.p) <= 60n) {
    let out = frac(1);
    for (let i = 0n; i < abs(r.p); i++) out = mul(out, a);
    if (out.e) return r.p < 0n ? div(frac(1), out) : out;
    return near(a.n ** Number(r.p));
  }
  if (r && r.q === 2n) return pow(sqrt(a), frac(r.p));
  if (r && r.q > 1n && r.q <= 100n) {
    if (a.n < 0 && r.q % 2n === 0n) throw new CalcError('A negative number has no real root here.');
    const base = rational(a), q = Number(r.q);
    const [x, y] = base ? [nthRoot(base.p, q), nthRoot(base.q, q)] : [null, null];
    if (x !== null && y !== null) return pow(frac(x, y), frac(r.p));
    const root = Math.sign(a.n) * Math.abs(a.n) ** (1 / q);
    return near(root ** Number(r.p));
  }
  if (a.n < 0 && !Number.isInteger(b.n)) throw new CalcError('A negative number can’t have that power.');
  return near(a.n ** b.n);
}

// ---------- trig, with the exact values from class ----------
const SINES: [number, Value][] = [[0, frac(0)], [30, frac(1, 2)], [45, div(sqrt(frac(2)), frac(2))], [60, div(sqrt(frac(3)), frac(2))], [90, frac(1)]];
const exactSin = (d: number): Value | null => {
  d = ((d % 360) + 360) % 360;
  const sign = d >= 180; if (sign) d -= 180;
  if (d > 90) d = 180 - d;
  const v = SINES.find(([a]) => a === d)?.[1];
  return v ? (sign ? neg(v) : v) : null;
};
/** The angle in degrees if it's exactly a whole number of them, else null. */
function degrees(v: Value, mode: Mode): number | null {
  const r = mode === 'deg' ? v : make(v.e && v.e.map((t) => ({ ...t, p: t.p * 180n, k: t.k - 1 })), 0);
  const w = v.e && whole(r);
  return w === null ? null : Number(w);
}
function trig(f: string, v: Value, mode: Mode): Value {
  const d = degrees(v, mode);
  const s = d === null ? null : exactSin(d), c = d === null ? null : exactSin(d + 90);
  const rad = mode === 'deg' ? ((v.n % 360) * Math.PI) / 180 : v.n;
  if (f === 'sin') return s ?? near(Math.sin(rad));
  if (f === 'cos') return c ?? near(Math.cos(rad));
  if (c && isZero(c)) throw new CalcError('tan has no value at this angle.');
  return s && c ? div(s, c) : near(Math.tan(rad));
}
const angle = (d: number, mode: Mode): Value => (mode === 'deg' ? frac(d) : make([{ p: BigInt(d), q: 180n, r: 1, k: 1 }], 0));
function arc(f: string, v: Value, mode: Mode): Value {
  if (f !== 'atan' && Math.abs(v.n) > 1 + 1e-15) throw new CalcError(`${f === 'asin' ? 'sin' : 'cos'}⁻¹ only takes numbers from −1 to 1.`);
  const table = f === 'atan' ? [[0, 0], [30, Math.sqrt(3) / 3], [45, 1], [60, Math.sqrt(3)]] : SINES.map(([a, s]) => [a, s.n]);
  const hit = v.e && table.find(([, n]) => Math.abs(Math.abs(v.n) - n) < 1e-14);
  if (hit) {
    const d = Math.sign(v.n) * hit[0];
    return angle(f === 'acos' ? 90 - d : d, mode);
  }
  const r = f === 'asin' ? Math.asin(v.n) : f === 'acos' ? Math.acos(v.n) : Math.atan(v.n);
  return near(mode === 'deg' ? (r * 180) / Math.PI : r);
}
function log(v: Value, base: Value | null): Value {
  if (v.n <= 0) throw new CalcError('You can only take the log of a number above 0.');
  if (base && (base.n <= 0 || base.n === 1)) throw new CalcError('That can’t be the base of a log.');
  const n = base ? (base.n === 10 ? Math.log10(v.n) : base.n === 2 ? Math.log2(v.n) : Math.log(v.n) / Math.log(base.n)) : Math.log(v.n);
  return v.e && (base || v.n === 1) && Math.abs(n - Math.round(n)) < 1e-12 ? frac(Math.round(n)) : near(n);
}

// ---------- counting ----------
function counts(v: Value, what: string): number {
  const w = whole(v);
  if (w === null || w < 0n) throw new CalcError(`${what} needs whole numbers, 0 or more.`);
  return Number(w);
}
const fromBig = (v: bigint) => (v <= LIMIT ? frac(v) : near(Number(v)));
function falling(n: number, r: number): bigint { let out = 1n; for (let i = 0; i < r; i++) out *= BigInt(n - i); return out; }
function factorial(v: Value) {
  const n = counts(v, 'n!');
  if (n > 170) throw new CalcError('That’s too big for me. 170! is the limit.');
  return fromBig(falling(n, n));
}
export function choose(a: Value, b: Value, order = false): Value {
  const n = counts(a, order ? 'nPr' : 'nCr'); let r = counts(b, order ? 'nPr' : 'nCr');
  if (r > n) return frac(0);
  if (!order) r = Math.min(r, n - r);
  if (r > 1000) throw new CalcError('That’s too big for me.');
  return fromBig(falling(n, r) / (order ? 1n : falling(r, r)));
}

// ---------- reading ----------
type Tok = { t: 'num' | 'op' | 'fn' | 'const' | 'sup'; s: string };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const unsup = (s: string) => [...s].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : SUP.indexOf(c))).join('');
export const sup = (n: number | bigint) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => SUP[+d]);
const WORDS: [RegExp, Tok['t'], string][] = [
  [/^(?:arcsin|asin)/i, 'fn', 'asin'], [/^(?:arccos|acos)/i, 'fn', 'acos'], [/^(?:arctan|atan)/i, 'fn', 'atan'],
  [/^sin/i, 'fn', 'sin'], [/^cos/i, 'fn', 'cos'], [/^tan/i, 'fn', 'tan'], [/^ln/i, 'fn', 'ln'], [/^log/i, 'fn', 'log'],
  [/^(?:sqrt|√)/i, 'fn', '√'], [/^(?:cbrt|∛)/i, 'fn', '∛'], [/^abs/i, 'fn', 'abs'],
  [/^(?:pi|π)/i, 'const', 'π'], [/^ans/i, 'const', 'Ans'], [/^e/, 'const', 'e'], [/^[xX]/, 'const', 'x'],
];
function tokens(src: string): Tok[] {
  let s = src.replace(/½/g, '(1/2)').replace(/¼/g, '(1/4)').replace(/¾/g, '(3/4)');
  if (/\d,\d{3}(?!\d)/.test(s)) throw new CalcError('Write big numbers without a comma, like 1000.');
  s = s.replace(/(\d),(\d)/g, '$1.$2').replace(/[*·⋅✕∙]/g, '×').replace(/[-–—]/g, '−').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')');
  const out: Tok[] = [];
  while ((s = s.trimStart())) {
    let m: RegExpExecArray | null;
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:E[+−]?\d+)?/.exec(s))) out.push({ t: 'num', s: m[0] });
    else if ((m = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/.exec(s))) out.push({ t: 'sup', s: unsup(m[0]) });
    else if ((m = /^[+−×÷/^()!=°_CP]/.exec(s))) out.push({ t: 'op', s: m[0] });
    else {
      const w = WORDS.find(([re]) => re.test(s));
      if (!w) {
        if (/^\d*\.?E/.test(s) || s[0] === '.' || s[0] === 'E') throw unfinished();
        throw new CalcError(`I don’t know “${[...s][0]}”.`);
      }
      m = w[0].exec(s)!;
      out.push({ t: w[1], s: w[2] });
    }
    s = s.slice(m![0].length);
  }
  return out;
}
function readNumber(s: string): Node {
  const [m, x = '0'] = s.replace('−', '-').split('E');
  const [a, b = ''] = m.split('.');
  const ten = Number(x) - b.length;
  const digits = BigInt(a + b || '0');
  const v = Math.abs(ten) > 30 || s.length > 40 ? near(Number(`${m}e${x}`))
    : ten < 0 ? frac(digits, 10n ** BigInt(-ten)) : frac(digits * 10n ** BigInt(ten));
  return { t: 'num', v: v.e ? v : near(Number(`${m}e${x}`)), s, dec: s.includes('.') || s.includes('E') };
}

/** Reads one calculation, or an equation with one "=". Missing ")" at the end are filled in. */
export function read(src: string): { left: Node; right: Node | null } {
  const toks = tokens(src);
  if (!toks.length) throw unfinished();
  let i = 0;
  const is = (...s: string[]) => toks[i]?.t === 'op' && s.includes(toks[i].s);
  const take = () => { if (!toks[i]) throw unfinished(); return toks[i++]; };
  const starts = (fn = true) => !!toks[i] && (toks[i].t === 'num' || toks[i].t === 'const' || (fn && toks[i].t === 'fn') || is('('));

  const sum = (): Node => {
    let a = product();
    while (is('+', '−')) { const op = take().s as '+'; a = { t: 'bin', op, a, b: product() }; }
    return a;
  };
  const product = (): Node => {
    let a = signed();
    while (is('×', '÷', '/')) { const op = take().s as '×'; a = { t: 'bin', op, a, b: signed() }; }
    return a;
  };
  const signed = (): Node => {
    if (is('−')) { i++; return { t: 'neg', a: signed() }; }
    if (is('+')) { i++; return signed(); }
    return side();
  };
  // 2πr and 3sin(x): things side by side multiply, and hold together tighter than ÷.
  const side = (fn = true): Node => {
    let a = count();
    while (starts(fn)) a = { t: 'bin', op: '', a, b: count() };
    return a;
  };
  const count = (): Node => {
    let a = power();
    while (is('C', 'P')) { const op = take().s as 'C'; a = { t: 'bin', op, a, b: power() }; }
    return a;
  };
  const supNode = (s: string): Node => {
    if (!/^-?\d+$/.test(s)) throw unfinished();
    const v: Node = { t: 'num', v: frac(BigInt(s.replace('-', ''))), s: s.replace('-', ''), dec: false };
    return s[0] === '-' ? { t: 'neg', a: v } : v;
  };
  const power = (): Node => {
    let a = primary();
    for (;;) {
      if (is('!')) { i++; a = { t: 'fact', a }; }
      else if (is('°')) { i++; a = { t: 'deg', a }; }
      else if (toks[i]?.t === 'sup') a = { t: 'bin', op: '^', a, b: supNode(take().s) };
      else if (is('^')) { i++; return { t: 'bin', op: '^', a, b: exponent() }; }
      else return a;
    }
  };
  const exponent = (): Node => {
    if (is('−')) { i++; return { t: 'neg', a: exponent() }; }
    return power();
  };
  const group = (): Node => {
    i++; // "("
    if (is(')')) throw unfinished();
    const a = sum();
    if (is(')')) i++;
    else if (toks[i]) throw new CalcError('Check the brackets.');
    return { t: 'group', a };
  };
  const primary = (): Node => {
    const k = take();
    if (k.t === 'num') return readNumber(k.s);
    if (k.t === 'const') return { t: 'const', s: k.s as 'x' };
    if (k.t === 'op' && k.s === '(') { i--; return group(); }
    if (k.t !== 'fn') {
      if (k.s === ')') throw new CalcError('There’s a “)” with nothing to close.');
      throw new CalcError(`Something is missing before “${k.t === 'sup' ? sup(Number(k.s) || 0) : k.s}”.`);
    }
    let f = k.s, raise: Node | null = null, base: Node | undefined;
    if (f === 'log' && is('_')) { i++; base = is('(') ? group() : primary(); }
    if (/^(sin|cos|tan)$/.test(f)) { // sin⁻¹ is the inverse; sin²x is (sin x)²
      const isSup = toks[i]?.t === 'sup';
      if (isSup || is('^')) {
        if (!isSup) i++;
        const e = isSup ? supNode(take().s) : is('−') ? exponent() : primary();
        if (e.t === 'neg' && e.a.t === 'num' && e.a.v.n === 1) f = `a${f}`; else raise = e;
      }
    }
    if (!toks[i]) throw unfinished();
    const a = is('(') ? group() : is('−') ? exponent() : f === '√' || f === '∛' ? primary() : toks[i].t === 'fn' ? primary() : side(false);
    const out: Node = { t: 'fn', f, a, base };
    return raise ? { t: 'bin', op: '^', a: { t: 'group', a: out }, b: raise } : out;
  };

  const left = sum();
  let right: Node | null = null;
  if (is('=')) { i++; right = sum(); }
  if (toks[i]) throw new CalcError(is('=') ? 'Use only one “=”.' : is(')') ? 'There’s a “)” with nothing to close.' : `Something is missing before “${toks[i].s}”.`);
  return { left, right };
}

// ---------- working out ----------
export type Scope = { mode: Mode; ans?: Value; x?: Value };
export function work(a: Node, s: Scope): Value {
  const v = calc(a, s);
  if (!Number.isFinite(v.n)) throw new CalcError(Number.isNaN(v.n) ? 'This has no value.' : 'That’s too big for me.');
  return v;
}
function calc(a: Node, s: Scope): Value {
  switch (a.t) {
    case 'num': return a.v;
    case 'const':
      if (a.s === 'π') return make([{ p: 1n, q: 1n, r: 1, k: 1 }], Math.PI);
      if (a.s === 'e') return near(Math.E);
      if (a.s === 'Ans') return s.ans ?? frac(0);
      if (!s.x) throw new CalcError('This has an x in it.');
      return s.x;
    case 'group': return work(a.a, s);
    case 'neg': return neg(work(a.a, s));
    case 'fact': return factorial(work(a.a, s));
    case 'deg': return s.mode === 'deg' ? work(a.a, s) : mul(work(a.a, s), angle(1, 'rad'));
    case 'fn': {
      const v = work(a.a, s);
      if (a.f === '√') return sqrt(v);
      if (a.f === '∛') return pow(v, frac(1, 3));
      if (a.f === 'abs') return v.n < 0 ? neg(v) : v;
      if (a.f === 'ln') return log(v, null);
      if (a.f === 'log') return log(v, a.base ? work(a.base, s) : frac(10));
      return a.f[0] === 'a' ? arc(a.f, v, s.mode) : trig(a.f, v, s.mode);
    }
    case 'bin': {
      const x = work(a.a, s);
      if (a.op === '^' && a.a.t === 'const' && a.a.s === 'e') return near(Math.exp(work(a.b, s).n));
      const y = work(a.b, s);
      switch (a.op) {
        case '+': return add(x, y);
        case '−': return sub(x, y);
        case '×': case '': return mul(x, y);
        case '÷': case '/': return div(x, y);
        case '^': return pow(x, y);
        default: return choose(x, y, a.op === 'P');
      }
    }
  }
}
const kids = (a: Node): Node[] => [('a' in a && a.a) || null, ('b' in a && a.b) || null, ('base' in a && a.base) || null].filter(Boolean) as Node[];
export const some = (a: Node, test: (n: Node) => boolean): boolean => test(a) || kids(a).some((k) => some(k, test));
export const hasX = (a: Node) => some(a, (n) => n.t === 'const' && n.s === 'x');
export const hasTrig = (a: Node) => some(a, (n) => n.t === 'fn' && /sin|cos|tan/.test(n.f));

/** The numbers in front of 1, x, x²… or null when it isn't that kind of expression. */
export function poly(a: Node, s: Scope): Value[] | null {
  const trim = (c: Value[]) => { while (c.length > 1 && isZero(c[c.length - 1])) c.pop(); return c; };
  const times = (p: Value[], q: Value[]) => {
    const out = Array.from({ length: p.length + q.length - 1 }, () => frac(0));
    p.forEach((x, i) => q.forEach((y, j) => { out[i + j] = add(out[i + j], mul(x, y)); }));
    return trim(out);
  };
  if (!hasX(a)) return [work(a, s)];
  if (a.t === 'const') return [frac(0), frac(1)];
  if (a.t === 'group') return poly(a.a, s);
  if (a.t === 'neg') return poly(a.a, s)?.map(neg) ?? null;
  if (a.t !== 'bin') return null;
  const p = poly(a.a, s), q = a.op === '^' ? null : poly(a.b, s);
  if (!p) return null;
  if (a.op === '^') {
    const n = hasX(a.b) ? null : whole(work(a.b, s));
    if (n === null || n < 0n || n > 6n) return null;
    let out = [frac(1)];
    for (let i = 0n; i < n; i++) out = times(out, p);
    return out;
  }
  if (!q) return null;
  if (a.op === '+' || a.op === '−') {
    return trim(Array.from({ length: Math.max(p.length, q.length) }, (_, i) => (a.op === '+' ? add : sub)(p[i] ?? frac(0), q[i] ?? frac(0))));
  }
  if (a.op === '×' || a.op === '') return times(p, q);
  return (a.op === '÷' || a.op === '/') && q.length === 1 ? p.map((v) => div(v, q[0])) : null;
}

// ---------- writing ----------
/** A number for the screen: up to `digits` figures. */
export function num(n: number, digits = 10): string {
  if (n === 0) return '0';
  const size = Math.abs(n);
  if (size >= 1e10 || size < 1e-4) {
    const [m, x] = n.toExponential(digits - 1).split('e');
    return `${String(Number(m)).replace('-', '−')} × 10${sup(Number(x))}`;
  }
  return String(Number(n.toPrecision(digits))).replace('-', '−');
}
const stack = (a: string, b: string) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;
const radical = (a: string, sign = '√') => `<span class="root">${sign}<span>${a}</span></span>`;

/** The exact form, when it says more than the decimal does. */
export function exact(v: Value): { html: string; text: string } | null {
  if (!v.e || !v.e.length || whole(v) !== null) return null;
  const low = v.e.reduce((l, t) => (l / gcd(l, t.q)) * t.q, 1n);
  const order = [...v.e].sort((a, b) => Number(b.p > 0n) - Number(a.p > 0n) || b.k - a.k || a.r - b.r);
  if (low > 99999n || v.e.some((t) => t.k < 0 || t.k > 2 || (abs(t.p) * low) / t.q > 9999999n)) return null;
  let html = '', text = '';
  order.forEach((t, i) => {
    const p = (abs(t.p) * low) / t.q, plain = t.r === 1 && t.k === 0;
    const sign = t.p < 0n ? (i ? ' − ' : '−') : i ? ' + ' : '';
    const pi = t.k ? `π${t.k > 1 ? sup(t.k) : ''}` : '';
    const front = p === 1n && !plain ? '' : String(p);
    html += sign + front + (t.r > 1 ? radical(String(t.r)) : '') + pi;
    text += sign + front + (t.r > 1 ? `√${t.r}` : '') + pi;
  });
  if (text.length > 15) return null; // too long to be any help
  if (low === 1n) return { html, text };
  const lone = order.length === 1 && text[0] === '−'; // the minus goes beside the fraction
  const many = order.length > 1;
  return {
    html: lone ? `−${stack(html.slice(1), String(low))}` : stack(html, String(low)),
    text: `${many ? `(${text})` : text}/${low}`,
  };
}
/** What to show big, and what to show beside it. */
export function show(v: Value, decimals = false): { main: string; text: string; side: string } {
  const e = exact(v), n = num(v.n);
  if (!e) return { main: n, text: n, side: '' };
  return decimals && rational(v) ? { main: n, text: n, side: '' } : { main: e.html, text: e.text, side: n };
}
export const usesDecimals = (a: Node) => some(a, (n) => n.t === 'num' && n.dec);

const NAMES: Record<string, string> = { asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹' };
const bare = (a: Node) => html(a.t === 'group' ? a.a : a);
/** The calculation drawn as in a textbook. Built only from what was read, so it's safe to insert. */
export function html(a: Node): string {
  switch (a.t) {
    case 'num': {
      const [m, x] = a.s.split('E');
      return x === undefined ? m : `${m} × 10<sup>${x}</sup>`;
    }
    case 'const': return a.s === 'x' || a.s === 'e' ? `<i>${a.s}</i>` : a.s;
    case 'group': return `(${html(a.a)})`;
    case 'neg': return `−${html(a.a)}`;
    case 'fact': return `${html(a.a)}!`;
    case 'deg': return `${html(a.a)}°`;
    case 'fn':
      if (a.f === '√') return radical(bare(a.a));
      if (a.f === '∛') return radical(bare(a.a), '<sup>3</sup>√');
      if (a.f === 'abs') return `|${bare(a.a)}|`;
      return `${NAMES[a.f] ?? a.f}${a.base ? `<sub>${bare(a.base)}</sub>` : ''}${a.a.t === 'group' ? '' : ' '}${html(a.a)}`;
    case 'bin':
      if (a.op === '/' || a.op === '÷') return stack(bare(a.a), bare(a.b));
      if (a.op === '^') return `${html(a.a)}<sup>${bare(a.b)}</sup>`;
      if (a.op === '') return `${html(a.a)}${a.b.t === 'num' ? ' × ' : ''}${html(a.b)}`;
      return a.op === 'C' || a.op === 'P' ? `${html(a.a)}${a.op}${html(a.b)}` : `${html(a.a)} ${a.op} ${html(a.b)}`;
  }
}
