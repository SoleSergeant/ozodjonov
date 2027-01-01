import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDoc, isDay } from '../src/lib/island-day.ts';
import { idOf, idxOf, memories, readDay, sceneOf, tally } from '../src/island/days.js';

const photo = (n) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, thumb: 'data:image/jpeg;base64,AAAA' });
const days = (o) => Object.entries(o).map(([id, d]) => readDay(id, d));

test('a day keeps its mood and land, whatever kind it is', () => {
  const d = cleanDoc('2027-07-03', { line: ' Done ', kind: 'win', mood: 'bright', land: ' The Tower ', extra: 1 });
  assert.deepEqual({ ...d, at: 0 }, { line: 'Done', kind: 'win', at: 0, mood: 'bright', land: 'The Tower' });
});
test('only a bright day finds land, and odd values are dropped', () => {
  assert.equal('land' in cleanDoc('2027-07-03', { line: 'x', mood: 'calm', land: 'Nowhere' }), false);
  assert.equal('mood' in cleanDoc('2027-07-03', { line: 'x', mood: 'BAD!' }), false);
  assert.equal('mood' in cleanDoc('2027-07-03', { line: 'x' }), false);
  assert.equal(cleanDoc('2027-07-03', { line: ' ' }), null);
  assert.equal(cleanDoc('2027-07-03', { line: '', photos: [photo(1)] }).photos.length, 1);
  assert.equal(cleanDoc('seed', { line: 'A wish', kind: 'win' }).kind, undefined);
});
test('days and ids match through the whole year', () => {
  assert.equal(idOf(0), '2027-01-01'); assert.equal(idOf(364), '2027-12-31');
  for (let i = 0; i < 365; i++) { assert.equal(idxOf(idOf(i)), i); assert.equal(isDay(idOf(i)), true); }
  for (const id of ['2027-02-29', '2026-12-31', 'seed', '']) assert.equal(idxOf(id), -1);
});
test('days saved by the island still open', () => {
  assert.deepEqual(readDay('2027-01-02', { line: 'a', kind: 'mood', mood: 'stormy' }), { i: 1, line: 'a', kind: 'mood', mood: 'stormy', land: '', pics: [] });
  assert.equal(readDay('2027-01-02', { line: 'a', kind: 'win' }).mood, null);
  assert.equal(readDay('2027-01-02', { line: 'a', kind: 'mood', mood: 'constructor' }).mood, null);
  assert.equal(readDay('2027-01-02', { kind: 'odd' }).kind, 'moment');
  assert.equal(readDay('2027-01-02', { photos: [photo(1), { id: 'x/y' }] }).pics.length, 1);
  assert.equal(readDay('seed', { line: 'a' }), null);
});
test('the day sets the scene', () => {
  const d = days({ '2027-05-01': { mood: 'stormy' }, '2027-05-04': { mood: 'bright' }, '2027-05-08': { mood: 'bright', kind: 'win' }, '2027-05-12': { mood: 'tender', kind: 'moment' }, '2027-05-14': { kind: 'win' } });
  const at = (id) => sceneOf(d, idxOf(id));
  assert.equal(at('2027-05-01'), 'storm');
  assert.equal(at('2027-05-02'), 'calm');
  assert.equal(at('2027-05-03'), 'open');
  assert.equal(at('2027-05-04'), 'land');
  assert.equal(at('2027-05-05'), 'open');
  assert.equal(at('2027-05-08'), 'raid');
  assert.equal(at('2027-05-13'), 'tender');
  assert.equal(at('2027-05-14'), 'open');
});
test('December is night, except in a storm or on a bright day', () => {
  const d = days({ '2027-12-04': { mood: 'stormy' }, '2027-12-08': { mood: 'bright' }, '2027-12-12': { mood: 'tired' }, '2027-12-31': { mood: 'stormy' } });
  assert.deepEqual(['04', '08', '12', '20', '31'].map((x) => sceneOf(d, idxOf('2027-12-' + x))), ['storm', 'land', 'night', 'night', 'last']);
});
test('the ship carries what was earned up to that day', () => {
  const d = days({ '2027-03-01': { kind: 'win' }, '2027-03-02': { kind: 'win', mood: 'bright' }, '2027-03-03': { kind: 'moment' }, '2027-03-09': { kind: 'win' } });
  assert.deepEqual(tally(d, idxOf('2027-03-05')), { wins: 2, raids: 1, moments: 1 });
});
test('the sunstone looks for bright days first, and never ahead', () => {
  const d = days({ '2027-03-01': { line: 'w', kind: 'win' }, '2027-03-02': { line: 'b', mood: 'bright' }, '2027-03-03': { line: 's', mood: 'stormy' }, '2027-03-09': { line: 'later', mood: 'bright' } });
  assert.deepEqual(memories(d, idxOf('2027-03-05')).map((e) => e.line), ['b']);
  assert.deepEqual(memories(d.filter((e) => e.mood !== 'bright'), idxOf('2027-03-05')).map((e) => e.line), ['w']);
  assert.deepEqual(memories([], 5), []);
});
