import test from 'node:test';
import assert from 'node:assert/strict';
import { dollarRate, readRate } from '../src/lib/rate.ts';
import { inSoums } from '../src/app/money/types.ts';

const bank = (rate, more = {}) => [{ Ccy: 'USD', Nominal: '1', Rate: rate, Date: '23.12.2026', ...more }];
const memory = () => {
  const kv = new Map();
  return { kv, redis: async (cmds) => cmds.map(([c, k, v]) => (c === 'GET' ? kv.get(k) ?? null : (kv.set(k, String(v)), 'OK'))) };
};

test('dollars become whole so’m, and remember what was typed', () => {
  assert.deepEqual(inSoums({ amount: 1250, cur: 'USD' }, 12058.04), { amount: 15072600, cur: 'UZS', was: { amount: 1250, rate: 12058.04 } });
  assert.deepEqual(inSoums({ amount: 1250, cur: 'USD' }, undefined), { amount: 1250, cur: 'USD' });
  assert.deepEqual(inSoums({ amount: 2500000, cur: 'UZS' }, 12058.04), { amount: 2500000, cur: 'UZS' });
});

test('only a sensible answer from the bank counts', () => {
  assert.deepEqual(readRate(bank('12058.04')), { rate: 12058.04, date: '2026-12-23' });
  for (const bad of [null, {}, [], bank('0'), bank('abc'), bank('12058.04', { Date: '' }), bank('12058.04', { Ccy: 'EUR' })]) assert.equal(readRate(bad), null);
});

test('the bank is asked rarely, and its last rate is kept when it can’t be reached', async () => {
  const { kv, redis } = memory();
  let asked = 0, answer = () => new Response(JSON.stringify(bank('12058.04')));
  const http = async () => { asked++; return answer(); };
  assert.equal((await dollarRate(redis, http)).rate, 12058.04);
  assert.equal((await dollarRate(redis, http)).rate, 12058.04);
  assert.equal(asked, 1);
  kv.delete('money:rate:fresh');
  for (const broken of [() => { throw new Error('down'); }, () => new Response('<html>'), () => new Response('', { status: 500 })]) {
    answer = broken;
    assert.equal((await dollarRate(redis, http)).rate, 12058.04);
  }
  assert.equal(await dollarRate(memory().redis, http), null);
});
