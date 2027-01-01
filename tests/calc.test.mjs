import test from 'node:test';
import assert from 'node:assert/strict';
import { CalcError, exact, frac, hasX, html, num, poly, read, show, usesDecimals, work } from '../src/calc/math.ts';
import { binomial, data, inverseNormal, iterate, normal, phi, quadratic, simultaneous, table, value } from '../src/calc/tools.ts';

const run = (s, mode = 'deg', more = {}) => work(read(s).left, { mode, ...more });
const text = (s, mode) => { const v = run(s, mode); return show(v, usesDecimals(read(s).left)).text; };
const close = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) <= d * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const fails = (s, re, mode) => assert.throws(() => run(s, mode), (e) => e instanceof CalcError && re.test(e.message), s);

test('order of operations follows class and Casio', () => {
  for (const [s, v] of [['2+3*4', 14], ['-3^2', -9], ['(-3)²', 9], ['2^3^2', 512], ['2^-1', 0.5], ['6÷2(3)', 1], ['1/2π', 1 / (2 * Math.PI)],
    ['10−2−3', 5], ['12÷2÷3', 2], ['8C3', 56], ['5P2', 20], ['5!', 120], ['3!²', 36], ['6/2E3', 0.003], ['3E8×2', 6e8], ['2×−3', -6], ['abs(-4)', 4],
    ['0.1+0.2', 0.3], ['((2+3', 5], ['.5+.5', 1], ['3,5+1', 4.5], ['½×6²×1.2', 21.6], ['8^(1/3)', 2], ['(-8)^(1/3)', -2], ['8^(2/3)', 4], ['∛27', 3]]) close(run(s).n, v);
});

test('exact answers stay exact', () => {
  for (const [s, v, m] of [['1/3+1/6', '1/2'], ['√12', '2√3'], ['√(3/4)', '√3/2'], ['sin(π/3)', '√3/2', 'rad'], ['cos60', '1/2'], ['tan30', '√3/3'], ['4cos(π/6)', '2√3', 'rad'],
    ['sin(-45)', '−√2/2'], ['sin⁻¹(1/2)', 'π/6', 'rad'], ['sin⁻¹(0.5)', '30'], ['cos^-1(-1)', '180'], ['tan⁻¹(√3)', 'π/3', 'rad'], ['2π', '2π'], ['1/(1+√3)', '(√3 − 1)/2'],
    ['(1+√2)²', '3 + 2√2'], ['√2×√8', '4'], ['(2/3)^-2', '9/4'], ['0.5+0.25', '0.75'], ['1/2', '1/2'], ['-1/2', '−1/2'], ['sin180', '0'], ['sin(7π/6)', '−1/2', 'rad'],
    ['log1000', '3'], ['log_2(8)', '3'], ['ln1', '0'], ['ln e', '1'], ['4π÷3', '4π/3']]) assert.equal(text(s, m), v, s);
});

test('exact and decimal always agree', () => {
  let seed = 7; const pick = (a) => a[(seed = (seed * 16807) % 2147483647) % a.length];
  for (let i = 0; i < 3000; i++) {
    const atom = () => pick(['2', '3', '7', '√2', '√3', '√12', 'π', '(1/3)', '(5/4)', 'sin(60)', 'cos(45)', '0.3']);
    const s = `(${atom()}${pick('+−×÷')}${atom()})${pick('+−×÷')}(${atom()}${pick('+−×÷')}${atom()})`;
    const js = s.replace(/√(\d+)/g, 'Math.sqrt($1)').replace(/π/g, 'Math.PI').replace(/sin\(60\)/g, 'Math.sqrt(3)/2').replace(/cos\(45\)/g, 'Math.sqrt(2)/2').replace(/−/g, '-').replace(/×(Math\.sqrt\(\d\)\/2)/g, '*($1)').replace(/÷(Math\.sqrt\(\d\)\/2)/g, '/($1)').replace(/×/g, '*').replace(/÷/g, '/');
    const want = new Function(`return ${js}`)();
    let got; try { got = run(s).n; } catch { assert.ok(!Number.isFinite(want) || Math.abs(want) > 1e12, s); continue; }
    if (Math.abs(want) < 1e12) close(got, want, 1e-9);
  }
});

test('trig, logs and powers', () => {
  close(run('sin30.5').n, Math.sin(30.5 * Math.PI / 180)); close(run('sin²(30)+cos²(30)').n, 1); close(run('tan⁻¹(5÷12)').n, 22.619864948);
  close(run('sin2x', 'rad', { x: frac(3) }).n, Math.sin(6)); close(run('e^2').n, Math.E ** 2); close(run('sin(30°)', 'rad').n, 0.5);
  close(run('2sin(30)+√16').n, 5); close(run('√(5²+12²)').n, 13); close(run('3sin30cos60').n, 0.75);
  close(run('Ans×5', 'deg', { ans: frac(1, 5) }).n, 1); close(run('170!').n, 7.257415615307994e306); close(run('52C5').n, 2598960);
});

test('mistakes are explained, unfinished typing is not a mistake', () => {
  fails('1÷0', /divide by 0/); fails('1/(2-2)', /divide by 0/); fails('tan90', /no value/); fails('tan(π/2)', /no value/, 'rad'); fails('√(-4)', /negative/); fails('ln0', /above 0/);
  fails('sin⁻¹2', /−1 to 1/); fails('2.5!', /whole/); fails('2+3)', /nothing to close/); fails('200!', /too big/); fails('10^400', /too big/); fails('1,000', /comma/); fails('0^0', /no value/); fails('2&3', /know/); fails('×2', /missing/);
  for (const s of ['', '2+', 'sin(', '√', '2^', '3E', '(', 'log_', '5C']) assert.throws(() => run(s), (e) => e.soft === true, s);
});

test('drawing is built only from what was read', () => {
  assert.equal(html(read('1/2').left), '<span class="frac"><span>1</span><span>2</span></span>');
  assert.throws(() => read('<img src=x>')); assert.match(html(read('x^(2+1)').left), /<sup>2 \+ 1<\/sup>/);
  assert.equal(num(6.02e23), '6.02 × 10²³'); assert.equal(num(-0.5), '−0.5'); assert.equal(num(1.6e-19), '1.6 × 10⁻¹⁹'); assert.equal(num(1 / 3), '0.3333333333');
});

test('equations', () => {
  const q = (a, b, c) => quadratic(frac(a), frac(b), frac(c));
  const t = (v) => exact(v)?.text ?? num(v.n);
  assert.deepEqual(q(2, -5, -3).roots.map(t), ['3', '−1/2']); assert.equal(q(2, -5, -3).disc.n, 49); assert.deepEqual(q(2, -5, -3).turn.map((v) => v.n), [1.25, -6.125]);
  assert.deepEqual(q(1, -2, -2).roots.map(t), ['1 + √3', '1 − √3']); assert.deepEqual(q(1, 2, 1).roots.map(t), ['−1']); assert.equal(q(1, 0, 1).roots.length, 0);
  assert.deepEqual(q(0, 2, -6).roots.map(t), ['3']); assert.throws(() => q(0, 0, 1), /No x/);
  const s = simultaneous([2, 3, 12, 1, -1, 1].map((n) => frac(n))); assert.deepEqual([s.x.n, s.y.n], [3, 2]);
  assert.throws(() => simultaneous([1, 1, 1, 1, 1, 2].map((n) => frac(n))), /never meet/); assert.throws(() => simultaneous([1, 1, 1, 2, 2, 2].map((n) => frac(n))), /same line/);
  const p = (s) => { const r = read(s); const a = poly(r.left, { mode: 'deg' }); return a && a.map((v) => v.n); };
  assert.deepEqual(p('2x²−5x−3'), [-3, -5, 2]); assert.deepEqual(p('(x+1)(x−2)'), [-2, -1, 1]); assert.deepEqual(p('(x-3)^2/2'), [4.5, -3, 0.5]); assert.equal(p('sin(x)'), null); assert.equal(p('1/x'), null);
  assert.ok(hasX(read('2x').left)); assert.equal(value('-1/2', { mode: 'deg' }).n, -0.5);
});

test('tables and iteration', () => {
  const rows = (s, ...r) => table(read(s).left, ...r, { mode: 'rad' }, num);
  const r = rows('x³−4x+1', -3, 3, 1);
  assert.deepEqual(r.map((v) => v.y), [-14, 1, 4, 1, -2, 1, 16]);
  assert.deepEqual(r.map((v) => v.note).filter(Boolean), ['Root between −3 and −2', 'Root between 0 and 1', 'Root between 1 and 2']);
  assert.deepEqual(rows('1/x', -1.5, 1.5, 1).map((v) => v.note).filter(Boolean), []); assert.equal(rows('1/x', -1, 1, 1)[1].y, null); assert.equal(rows('x²−4', 0, 3, 1)[2].note, 'Root');
  assert.equal(rows('x', 0, 1, 0.1)[3].x, 0.3); assert.equal(rows('x', 0, 1, 0.1).length, 11); assert.throws(() => rows('x', 0, 1000, 1), /200/);
  const i = iterate(read('cos(x)').left, 1, { mode: 'rad' }); close(i.xs.at(-1), 0.739085, 1e-5);
  assert.equal(iterate(read('x²+1').left, 2, { mode: 'rad' }).settled, false);
});

test('statistics', () => {
  const d = data([[1, 3], [2, 7], [3, 12], [4, 6], [5, 2]]);
  assert.deepEqual([d.n, d.sx, d.sxx, d.mean, d.median], [30, 87, 285, 2.9, 3]); close(d.variance, 1.09); close(d.sd, 1.044030650891);
  close(data([[1, 1], [2, 1], [3, 1], [4, 1]]).median, 2.5); assert.throws(() => data([[1, -1]])); assert.throws(() => data([]));
  const b = binomial(10, 0.3, 4); close(b.exactly, 0.200120949); close(b.atMost, 0.8497316674); close(b.atLeast, 0.3503892816); close(b.mean, 3);
  close(binomial(1000, 0.5, 500).exactly, 0.025225018); assert.equal(binomial(5, 1, 5).exactly, 1); assert.throws(() => binomial(5, 2, 1)); assert.throws(() => binomial(5, 0.5, 6));
  close(phi(1.96), 0.9750021049); close(phi(0), 0.5); close(phi(-3), 0.001349898); close(phi(-8) * 1e16, 6.220960574, 1e-6); close(phi(5.5), 0.9999999810104375, 1e-14);
  close(normal(50, 10, 40, 60).p, 0.6826894921); close(normal(0, 1, -Infinity, 1).p, 0.8413447461); close(inverseNormal(0, 1, 0.975), 1.959963985, 1e-8); close(inverseNormal(100, 15, 0.9), 119.2232735, 1e-8);
});

import { hear, maths } from '../src/calc/speech.ts';
import { findMaths, raise } from '../src/calc/picture.ts';

test('speech becomes the calculation that was meant', () => {
  for (const [s, v, m] of [['four cos pi over six', 2 * Math.sqrt(3), 'rad'], ['what is two plus two', 4], ['eight choose three', 56], ['8 C 3', 56], ['two sine thirty plus the square root of sixteen', 5],
    ['cos sixty plus one', 1.5], ['five squared plus twelve squared', 169], ['two to the power of ten', 1024], ['two to the power of three plus one', 9], ['root three over two', Math.sqrt(3) / 2], ['inverse tan one', 45], ['sine squared thirty', 0.25],
    ['one hundred and twenty five divided by five', 25], ['three point one four times two', 6.28], ['3.14 times 2', 6.28], ['five factorial', 120], ['minus three squared', -9], ['open bracket two plus three close bracket times four', 20],
    ['log base two of eight', 3], ['natural log of e', 1], ['half times six squared times one point two', 21.6], ['seventy-two minus 2', 70], ['two plus three all over five', 1], ['six over minus two', -3], ['eight to the two over three', 4], ['10 × 3', 30], ['7 / 2', 3.5], ['5 - 3', 2], ['1,000 plus 1', 1001], ['three sin thirty cos sixty', 0.75], ['twenty percent of fifty', 10]]) {
    const t = maths(s); assert.ok(t, s); close(run(t, m).n, v, 1e-9);
  }
  assert.equal(maths('solve my homework for me'), ''); assert.equal(maths('hello there'), '');
});

test('spoken commands', () => {
  assert.deepEqual(hear('use degrees'), { do: 'mode', mode: 'deg' }); assert.deepEqual(hear('Undo.'), { do: 'undo' }); assert.deepEqual(hear('times that by five'), { do: 'type', text: 'Ans×5' });
  assert.deepEqual(hear('divide that by two'), { do: 'type', text: 'Ans÷2' }); assert.deepEqual(hear('add five'), { do: 'type', text: 'Ans+5' }); assert.deepEqual(hear('open statistics'), { do: 'tab', tab: 'statistics' });
  const s = hear('solve x squared minus nine equals zero'); assert.equal(s.do, 'solve'); assert.deepEqual(poly(read(s.text).left, { mode: 'deg' }).map((v) => v.n), [-9, 0, 1]);
  const t = hear('table of x cubed minus four x plus one'); assert.equal(t.do, 'table'); close(run(t.text, 'rad', { x: frac(2) }).n, 1); assert.equal(hear('blah blah'), null);
});

test('maths is found in the text of a question', () => {
  for (const [l, want] of [['3 Solve the equation 2x² - 5x - 3 = 0. [3]', '2x²−5x−3=0'], ['Find the exact value of sin(π/3) + 1', 'sin(π/3)+1'], ['(a) Evaluate 12 × 4.5 + 3', '12×4.5+3'], ['The curve y = x³ − 4x + 1 is shown', 'x³−4x+1'],
    ['Solve 2x* − 5x − 3 = 0', '2x²−5x−3=0'], ['y = x3 − 4x + 1', 'x³−4x+1'], ['Evaluate 12 x 4.5 + 3', '12×4.5+3'], ['Evaluate 4 x 3 + 1', '4×3+1'], ['Solve 2x2 − 5x = 0', '2x²−5x=0']]) assert.equal(findMaths([l])[0], want);
  assert.deepEqual(findMaths(['Cambridge International', 'Page 4 of 20']), []);
  const at = (text, x, y0, y1) => ({ text, bbox: { x0: x, x1: x + 8, y0, y1 } });
  assert.equal(raise([[at('2', 0, 10, 30), at('x', 10, 16, 30), at('2', 20, 6, 17)], [at('-', 30, 20, 22)], [at('5', 40, 10, 30)]]), '2x² - 5');
});
