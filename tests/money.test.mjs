import test from 'node:test';
import assert from 'node:assert/strict';
import { amountOf, parseLine } from '../src/app/money/parse.ts';
import { readReceipt } from '../src/app/money/receipt.ts';
import { byCategory, byDay, byMonth, byShop, byWeek, compare, dueDays, dueEntries, looksRepeated, running, total } from '../src/app/money/stats.ts';
import { CATEGORIES, addMonths, money } from '../src/app/money/types.ts';

const ctx = { today: '2026-12-23', categories: CATEGORIES, pay: 'card', shops: new Map([['bahor market', 'food'], ['spotify', 'fun']]) };
const line = (t) => parseLine(t, ctx);
const pick = (t, ...keys) => { const l = line(t); return keys.map((k) => l?.[k]); };

test('amounts in every common spelling', () => {
  const cases = { 25000: 2500000, '25 000': 2500000, '25,000.00': 2500000, '25.000,00': 2500000, '25.000': 2500000, '25k': 2500000, '1.2m': 120000000, '1.25m': 125000000, '12.50': 1250, '1 250 000': 125000000, '1.250.000': 125000000 };
  for (const [text, n] of Object.entries(cases)) assert.equal(amountOf(text), n, text);
  for (const bad of ['', 'taxi', '0', '12a']) assert.equal(amountOf(bad), null, bad);
});

test('a typed line', () => {
  assert.deepEqual(line('25000 taxi'), { amount: 2500000, cur: 'UZS', kind: 'spent', cat: 'taxi', shop: '', pay: 'card', date: '2026-12-23' });
  assert.deepEqual(pick('taxi 25 000 cash', 'amount', 'cat', 'pay'), [2500000, 'taxi', 'cash']);
  assert.deepEqual(pick('38k lunch yesterday', 'amount', 'cat', 'shop', 'date'), [3800000, 'cafe', 'Lunch', '2026-12-22']);
  assert.deepEqual(pick('$12.50 spotify', 'amount', 'cur', 'cat', 'shop'), [1250, 'USD', 'fun', 'Spotify']);
  assert.deepEqual(pick('12.50 usd study', 'amount', 'cur', 'cat'), [1250, 'USD', 'study']);
  assert.deepEqual(pick('+400000 tutoring', 'amount', 'kind', 'cat', 'shop'), [40000000, 'received', 'income', 'Tutoring']);
  assert.deepEqual(pick("25 000 so'm Bahor market", 'amount', 'cat', 'shop'), [2500000, 'food', 'Bahor market']);
  assert.deepEqual(pick('150000 study notebooks', 'cat', 'shop'), ['study', 'Notebooks']);
  assert.deepEqual(pick('9000 something new', 'cat', 'shop'), ['other', 'Something new']);
  assert.equal(line('taxi'), null);
  assert.equal(line(''), null);
});

let n = 0;
const e = (date, amount, more = {}) => ({ type: 'entry', id: `e${++n}`, date, time: '12:00', amount: amount * 100, cur: 'UZS', kind: 'spent', cat: 'food', shop: '', pay: 'card', note: '', updated: n, ...more });

test('totals keep currencies, income and deleted entries apart', () => {
  const list = [e('2026-12-23', 100), e('2026-12-01', 50), e('2026-12-23', 5, { cur: 'USD' }), e('2026-12-23', 999, { kind: 'received' }), e('2026-12-23', 7, { deleted: true }), e('2026-11-30', 20)];
  assert.equal(total(list, 'UZS', '2026-12'), 15000);
  assert.equal(total(list, 'USD', '2026-12'), 500);
  assert.equal(total(list, 'UZS', '2026-12', 'received'), 99900);
  assert.equal(total(list, 'UZS', '2026'), 17000);
  assert.deepEqual(byDay(list).map((d) => [d.date, d.list.length]), [['2026-12-23', 3], ['2026-12-01', 1], ['2026-11-30', 1]]);
});

test('comparison uses the same day of last month', () => {
  const list = [e('2026-11-10', 100), e('2026-11-25', 500), e('2026-12-05', 60)];
  assert.equal(compare(list, 'UZS', '2026-12', '2026-12-23'), -4000);
  assert.equal(compare(list, 'UZS', '2026-12', '2027-01-03'), -54000, 'a finished month is compared with a whole one');
  assert.equal(compare(list, 'UZS', '2026-11', '2026-12-23'), null, 'nothing before November');
  const march = [e('2026-02-28', 10), e('2026-03-31', 30)];
  assert.equal(compare(march, 'UZS', '2026-03', '2026-03-31'), 2000, 'the 31st against a 28-day month');
  assert.deepEqual(running(list, 'UZS', '2026-12', 6), [0, 0, 0, 0, 6000, 6000]);
});

test('categories, shops, weeks and months', () => {
  const list = [e('2026-12-01', 75, { shop: 'Bahor market' }), e('2026-12-08', 25, { shop: 'bahor Market' }), e('2026-12-30', 100, { cat: 'taxi' })];
  assert.deepEqual(byCategory(list, 'UZS', '2026-12').map((c) => [c.id, c.amount, c.part]), [['food', 10000, 0.5], ['taxi', 10000, 0.5]]);
  assert.deepEqual(byShop(list, 'UZS', '2026-12', 'food').map((s) => [s.count, s.amount]), [[2, 10000]]);
  assert.deepEqual(byWeek(list, 'UZS', '2026-12', 'food').map((w) => [w.from, w.to, w.amount]), [[1, 7, 7500], [8, 14, 2500], [15, 21, 0], [22, 28, 0], [29, 31, 0]]);
  assert.equal(byWeek(list, 'UZS', '2026-02', 'food').length, 4);
  assert.deepEqual(byMonth(list, 'UZS', '2026-12', 2), [{ month: '2026-11', amount: 0 }, { month: '2026-12', amount: 20000 }]);
  assert.equal(addMonths('2026-01', -1), '2025-12');
});

test('repeating items: short months, missed ones, and never twice', () => {
  assert.deepEqual(dueDays({ every: 'month', from: '2026-01-31' }, '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(dueDays({ every: 'week', from: '2026-12-09' }, '2026-12-23'), ['2026-12-09', '2026-12-16', '2026-12-23']);
  assert.deepEqual(dueDays({ every: 'month', from: '2027-01-01' }, '2026-12-23'), []);
  const rent = { id: 'r1', every: 'month', from: '2026-11-01', amount: 100, cur: 'UZS', kind: 'spent', cat: 'home', shop: 'Rent', pay: 'card' };
  const first = dueEntries([rent], () => false, '2026-12-23');
  assert.deepEqual(first.map((x) => x.id), ['repeat-r1-2026-11-01', 'repeat-r1-2026-12-01']);
  const have = new Set(first.map((x) => x.id));
  assert.equal(dueEntries([rent], (id) => have.has(id), '2026-12-23').length, 0);
});

test('possible duplicates', () => {
  const list = [e('2026-12-23', 100, { shop: 'Bahor', time: '12:00' })];
  const again = (time, shop = 'bahor') => looksRepeated(list, { id: 'x', amount: 10000, cur: 'UZS', shop, cat: 'food', date: '2026-12-23', time });
  assert.equal(again('12:10'), true);
  assert.equal(again('12:11'), false);
  assert.equal(again('12:00', 'Other'), false);
});

const amounts = (text) => readReceipt(text).amounts.map((a) => a.amount / 100);
test('a Cyrillic payment screen with a fee', () => {
  const r = readReceipt('Тўлов муваффақиятли\nДўкон Баҳор маркет\nСумма 64 500 сўм\nКомиссия 645 сўм\nЖами 65 145 сўм\nСана 23.12.2026 18:40');
  assert.deepEqual(r, { amounts: [{ amount: 6514500, cur: 'UZS', label: 'total' }, { amount: 6450000, cur: 'UZS', label: 'amount' }], sure: true, shop: 'Баҳор маркет', date: '2026-12-23', time: '18:40' });
});

test('balances, cards and phone numbers are not the amount', () => {
  assert.deepEqual(amounts("To'lov summasi: 25 000 so'm\nKarta 8600 12** **** 3456\n+998 90 123 45 67\nQoldiq: 1 430 000 so'm"), [25000]);
  assert.deepEqual(amounts('Сумма\n120 000,00 сум\nБаланс\n900 000 сум\nКарта 8600 1234 5678 9012'), [120000]);
  assert.deepEqual(amounts('Amount: $12.50\nFee: $0.30'), [12.5]);
});

test('unclear or empty screens don’t guess', () => {
  const two = readReceipt('30 000 сум\n45 000 сум');
  assert.equal(two.sure, false);
  assert.equal(two.amounts.length, 2);
  assert.deepEqual(readReceipt('Salom\nTelefon 23'), { amounts: [], sure: false, shop: '', date: '', time: '' });
});

test('amounts as text', () => {
  assert.equal(money(214000000, 'UZS'), '2\u00a0140\u00a0000');
  assert.equal(money(1250, 'USD'), '$12.50');
});
