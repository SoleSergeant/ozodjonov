import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword, givenPassword, MAX_FAILURES } from '../src/lib/auth.ts';

const basic = (password) => 'Basic ' + Buffer.from('me:' + password, 'utf8').toString('base64');
const counter = (n = 0) => ({ n, async failures() { return this.n; }, async addFailure() { this.n++; } });

test('passwords in any alphabet, and with colons, are accepted', async () => {
  for (const p of ['plain', 'парол1', 'oʻzbek:p🎬ss']) {
    assert.equal(givenPassword(basic(p)), p);
    assert.equal(await checkPassword(basic(p), p, [], counter()), 'ok');
  }
});

test('missing or malformed headers are not counted as guesses', async () => {
  const c = counter();
  for (const h of [null, 'Bearer x', 'Basic %%%', 'Basic ' + btoa('nocolon')]) assert.equal(await checkPassword(h, 'x', [], c), 'wrong');
  assert.equal(c.n, 0);
});

test('wrong guesses lock the page, even for the right password', async () => {
  const c = counter();
  for (let i = 0; i < MAX_FAILURES; i++) assert.equal(await checkPassword(basic('no' + i), 'yes', [], c), 'wrong');
  assert.equal(await checkPassword(basic('yes'), 'yes', [], c), 'locked');
});

test('another private page’s password is refused but not counted', async () => {
  const c = counter();
  assert.equal(await checkPassword(basic('other'), 'yes', ['other', undefined], c), 'wrong');
  assert.equal(c.n, 0);
});

test('nobody gets in while guesses cannot be counted', async () => {
  const broken = { failures: async () => { throw new Error('down'); }, addFailure: async () => {} };
  assert.equal(await checkPassword(basic('yes'), 'yes', [], broken), 'down');
});
