// Solve, Table and Statistics.
import { CalcError, add, div, frac, mul, neg, read, sqrt, sub, work, type Node, type Scope, type Value } from './math.ts';

/** Works out a typed number such as "-5", "1/2" or "√3". */
export function value(text: string, s: Scope): Value {
  const r = read(text);
  if (r.right) throw new CalcError('Just a number here, without “=”.');
  return work(r.left, s);
}

// ---------- equations ----------
export type Quadratic = { roots: Value[]; disc: Value; turn: [Value, Value] | null };
/** ax² + bx + c = 0. With a = 0 it's a straight line. */
export function quadratic(a: Value, b: Value, c: Value): Quadratic {
  const disc = sub(mul(b, b), mul(frac(4), mul(a, c)));
  if (a.n === 0) {
    if (b.n === 0) throw new CalcError(c.n === 0 ? 'Every x works here.' : 'No x can make this true.');
    return { roots: [div(neg(c), b)], disc, turn: null };
  }
  const two = mul(frac(2), a), h = div(neg(b), two);
  const turn: [Value, Value] = [h, sub(c, div(mul(b, b), mul(frac(4), a)))];
  const flat = disc.e ? disc.e.length === 0 : Math.abs(disc.n) < 1e-12 * Math.max(b.n * b.n, Math.abs(4 * a.n * c.n));
  if (flat) return { roots: [h], disc: frac(0), turn };
  if (disc.n < 0) return { roots: [], disc, turn };
  const r = div(sqrt(disc), two);
  return { roots: [add(h, r), sub(h, r)].sort((p, q) => q.n - p.n), disc, turn };
}
/** a₁x + b₁y = c₁ and a₂x + b₂y = c₂. */
export function simultaneous(m: Value[]): { x: Value; y: Value } {
  const [a, b, c, d, e, f] = m;
  const det = sub(mul(a, e), mul(b, d)), dx = sub(mul(c, e), mul(b, f)), dy = sub(mul(a, f), mul(c, d));
  if (Math.abs(det.n) < 1e-13) {
    throw new CalcError(Math.abs(dx.n) < 1e-13 && Math.abs(dy.n) < 1e-13 ? 'These are the same line, so there are endless answers.' : 'These lines never meet, so there’s no answer.');
  }
  return { x: div(dx, det), y: div(dy, det) };
}

// ---------- tables ----------
export type Row = { x: number; y: number | null; note: string };
const f = (a: Node, s: Scope) => (x: number) => { try { return work(a, { ...s, x: { n: x, e: null } }).n; } catch { return null; } };
const tidy = (n: number) => Number(n.toPrecision(12));
export function table(a: Node, from: number, to: number, step: number, s: Scope, label: (n: number) => string): Row[] {
  if (!(step > 0)) throw new CalcError('The step has to be more than 0.');
  if (to < from) throw new CalcError('“To” has to be bigger than “from”.');
  const count = Math.floor((to - from) / step + 1e-9) + 1;
  if (count > 200) throw new CalcError('That’s over 200 rows. Use a bigger step.');
  const y = f(a, s), rows: Row[] = [];
  for (let i = 0; i < count; i++) {
    const x = tidy(from + i * step), v = y(x), last = rows[i - 1];
    const zero = v !== null && Math.abs(v) < 1e-12;
    let note = zero ? 'Root' : '';
    if (!zero && v !== null && last && last.y !== null && Math.abs(last.y) >= 1e-12 && last.y < 0 !== v < 0 && crosses(y, last.x, x)) {
      note = `Root between ${label(last.x)} and ${label(x)}`;
    }
    rows.push({ x, y: v, note });
  }
  return rows;
}
// A change of sign isn't a root when the curve jumps, as 1/x does at 0.
function crosses(y: (x: number) => number | null, a: number, b: number): boolean {
  const start = Math.max(Math.abs(y(a)!), Math.abs(y(b)!)), low = y(a)! < 0;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2, v = y(m);
    if (v === null) return false;
    if (v === 0) return true;
    if (v < 0 === low) a = m; else b = m;
  }
  return Math.abs(y(a) ?? Infinity) < start * 1e-6 + 1e-9;
}
/** x₁, then x₂ = F(x₁) and so on, until it settles to 6 figures or 100 steps. */
export function iterate(a: Node, start: number, s: Scope): { xs: number[]; settled: boolean } {
  const y = f(a, s), xs = [start];
  let same = 0;
  while (xs.length < 101) {
    const v = y(xs[xs.length - 1]);
    if (v === null || Math.abs(v) > 1e12) return { xs, settled: false };
    same = Math.abs(v - xs[xs.length - 1]) <= 5e-7 * Math.max(1, Math.abs(v)) ? same + 1 : 0;
    xs.push(v);
    if (same === 2) return { xs, settled: true };
  }
  return { xs, settled: false };
}

// ---------- statistics ----------
export function data(rows: [number, number][]) {
  const n = rows.reduce((t, [, k]) => t + k, 0);
  if (rows.some(([, k]) => k < 0 || !Number.isInteger(k))) throw new CalcError('Frequencies are whole numbers, 0 or more.');
  if (!n) throw new CalcError('Type at least one value.');
  const sx = tidy(rows.reduce((t, [x, k]) => t + x * k, 0)), sxx = tidy(rows.reduce((t, [x, k]) => t + x * x * k, 0));
  const mean = sx / n;
  const ss = rows.reduce((t, [x, k]) => t + k * (x - mean) ** 2, 0); // steadier than Σx²/n − mean²
  const sorted = [...rows].sort((a, b) => a[0] - b[0]);
  const at = (i: number) => { let seen = 0; for (const [x, k] of sorted) { seen += k; if (i < seen) return x; } return NaN; };
  return {
    n, sx, sxx, mean, variance: ss / n, sd: Math.sqrt(ss / n), sample: n > 1 ? Math.sqrt(ss / (n - 1)) : null,
    median: (at(Math.floor((n - 1) / 2)) + at(Math.floor(n / 2))) / 2,
  };
}
export function binomial(n: number, p: number, r: number) {
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new CalcError('n is a whole number from 1 to 1000.');
  if (!(p >= 0 && p <= 1)) throw new CalcError('p is a probability, from 0 to 1.');
  if (!Number.isInteger(r) || r < 0 || r > n) throw new CalcError(`r is a whole number from 0 to ${n}.`);
  const one = (k: number) => {
    if (p === 0 || p === 1) return Number(k === n * p);
    let l = 0;
    for (let i = 1; i <= k; i++) l += Math.log((n - k + i) / i);
    return Math.exp(l + k * Math.log(p) + (n - k) * Math.log1p(-p));
  };
  let less = 0, more = 0;
  for (let k = 0; k <= r; k++) less += one(k);
  for (let k = n; k >= r; k--) more += one(k);
  return { exactly: one(r), atMost: Math.min(1, less), atLeast: Math.min(1, more), mean: n * p, variance: n * p * (1 - p) };
}
/** P(Z < z) */
export function phi(z: number): number {
  if (z < 0) return 1 - phi(-z) < 1e-9 ? tail(-z) : 1 - phi(-z);
  if (z > 5) return 1 - tail(z);
  let term = z, sum = z;
  for (let i = 3; Math.abs(term) > 1e-17 && i < 400; i += 2) { term *= (z * z) / i; sum += term; }
  return 0.5 + (sum * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI);
}
function tail(z: number) { // continued fraction, for far out
  let c = z;
  for (let i = 60; i > 0; i--) c = z + i / c;
  return Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) / c;
}
export function normal(mean: number, sd: number, low: number, high: number) {
  if (!(sd > 0)) throw new CalcError('The standard deviation has to be more than 0.');
  if (high < low) throw new CalcError('“To” has to be bigger than “from”.');
  const a = (low - mean) / sd, b = (high - mean) / sd;
  return { p: a > 0 ? phi(-a) - phi(-b) : phi(b) - phi(a), za: a, zb: b };
}
/** The x with P(X < x) = p. */
export function inverseNormal(mean: number, sd: number, p: number): number {
  if (!(sd > 0)) throw new CalcError('The standard deviation has to be more than 0.');
  if (!(p > 0 && p < 1)) throw new CalcError('The probability has to be between 0 and 1.');
  let a = -40, b = 40;
  for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (phi(m) < p) a = m; else b = m; }
  return mean + (sd * (a + b)) / 2;
}
