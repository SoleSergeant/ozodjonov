import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRedis, startRedis } from './redis.mjs';
import { addWish, approveWish, cleanWish, clothNow, shown, deleteWish, pendingWishes, sewnWishes } from '../src/lib/wishes.ts';
import { DISHES, firstFree, fits, longFor, near, settle } from '../src/lib/places.ts';
import { addDevice, goodDevice, knownPhone, newPhone, publicKey, tellOwner } from '../src/lib/notify.ts';

const good = { name: '  Nodira ', wish: 'Health for\n my parents', motif: 'oy' };

test('a wish is tidied, and links or empty ones are refused', () => {
  assert.deepEqual(cleanWish(good), { name: 'Nodira', wish: 'Health for my parents', motif: 'oy' });
  assert.equal(cleanWish({ ...good, wish: 'Соғлик ва бахт. Yangi yil muborak!' }).wish, 'Соғлик ва бахт. Yangi yil muborak!');
  assert.equal(cleanWish({ ...good, motif: 'manti' }).motif, 'manti'); // a meal instead of a naqsh
  assert.equal(cleanWish({ ...good, wish: 'a'.repeat(500) }).wish.length, 160);
  assert.equal(cleanWish({ ...good, wish: '❤️' }).wish, '❤️');
  assert.equal(cleanWish({ ...good, name: 'Ў' }).name, 'Ў');
  for (const bad of [null, {}, { ...good, name: '..' }, { ...good, wish: '. ....' }, { ...good, wish: '???' }, { ...good, name: ' ' }, { ...good, wish: '' }, { ...good, wish: {} }, { ...good, motif: 'x' }, { ...good, motif: undefined }, { ...good, wish: 'see https://a.b' }, { ...good, wish: 'buy at shop.com now' }, { ...good, name: 'www.x' }]) assert.ok(cleanWish(bad).error);
});

test('a drawn naqsh is only ever threads and points', () => {
  const own = { ...good, motif: 'own', drawing: 'r0AAAA__-_.4AbCd' };
  assert.equal(cleanWish(own).drawing, own.drawing);
  assert.equal('drawing' in cleanWish({ ...good, drawing: own.drawing }), false);
  for (const drawing of [undefined, '', 'r', 'r0', 'x0AAAA', 'r5AAAA', 'r0AAA', 'r0AAAA.', 'r0AAAA\n', 'r0AAAA"><script>', ['r0AAAA'], `r0${'AAAA'.repeat(500)}`]) assert.ok(cleanWish({ ...own, drawing }).error, String(drawing));
});

test('only addresses that browsers hand out are ever called', () => {
  assert.ok(goodDevice('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(goodDevice('https://web.push.apple.com/abc'));
  for (const bad of [null, '', 'http://fcm.googleapis.com/x', 'https://localhost/', 'https://fcm.googleapis.com.evil.com/', 'https://evilfcm.googleapis.com.uz/', 'https://fcm.googleapis.com:8080/']) assert.ok(!goodDevice(bad), bad);
});

test('wishes wait, are sewn in order, and can be removed', { skip: !hasRedis }, async () => {
  const { redis, stop } = await startRedis();
  try {
    const { id: a } = await addWish(redis, cleanWish(good));
    const { id: b } = await addWish(redis, cleanWish({ ...good, name: 'O‘tkir "x"}', motif: 'own', drawing: 'm1AbCd' }));
    assert.equal((await pendingWishes(redis)).length, 2);
    assert.deepEqual(await sewnWishes(redis), []);
    await approveWish(redis, b);
    await new Promise((r) => setTimeout(r, 3));
    await approveWish(redis, a);
    await approveWish(redis, a); // twice does nothing
    await approveWish(redis, 'ffffffffffff');
    assert.deepEqual((await sewnWishes(redis)).map((w) => w.id), [b, a]);
    assert.equal((await sewnWishes(redis))[0].name, 'O‘tkir "x"}');
    assert.equal((await sewnWishes(redis))[0].drawing, 'm1AbCd');
    assert.deepEqual(await pendingWishes(redis), []);
    assert.deepEqual(Object.keys(shown((await clothNow(redis)).sewn[0])), ['id', 'name', 'motif', 'drawing', 'x', 'y', 'size']); // never the message
    await deleteWish(redis, b);
    assert.deepEqual((await sewnWishes(redis)).map((w) => w.id), [a]);
  } finally { stop(); }
});

test('a place is free only when nothing else lies there', () => {
  assert.ok(fits({ x: 900, y: 450 }, []));
  for (const d of DISHES) assert.ok(!fits(d, []), d.what);
  for (const p of [{ x: 20, y: 450 }, { x: 900, y: 10 }, { x: 900, y: 890 }, { x: 99999, y: 450 }, { x: NaN, y: 450 }]) assert.ok(!fits(p, []));
  assert.ok(!fits({ x: 950, y: 450 }, [{ x: 900, y: 450 }]));
  const next = near({ x: 910, y: 455 }, [{ x: 900, y: 450 }]);
  assert.ok(fits(next, [{ x: 900, y: 450 }]) && Math.hypot(next.x - 910, next.y - 455) < 135);
  // However many come, and however carelessly they choose, there is room for one more and nobody falls off the edge.
  const taken = [];
  for (let i = 0; i < 300; i++) {
    const at = { x: (i * 7919) % longFor(taken), y: (i * 104729) % 900 }, size = [undefined, 60, 200, 145][i % 4];
    const p = i % 3 ? near({ ...at, size }, taken) ?? near(at, taken) : firstFree(taken);
    assert.ok(p && fits(p, taken), `guest ${i}`);
    taken.push(p);
  }
  assert.ok(taken.every((p) => p.x + 70 <= longFor(taken)));
  assert.ok(fits({ x: 950, y: 450, size: 60 }, [{ x: 850, y: 450, size: 60 }])); // small ones lie closer
  assert.ok(!fits({ x: 1080, y: 450, size: 200 }, [{ x: 900, y: 450 }]) && fits({ x: 1084, y: 450, size: 200 }, [{ x: 900, y: 450 }]));
  assert.ok(!fits({ x: 900, y: 100, size: 200 }, []) && !fits({ x: 600, y: 417, size: 200 }, []));
  assert.equal(near({ x: 900, y: 450, size: 200 }, [{ x: 900, y: 450 }], 2000, 130), null); // not that close
  const kept = { x: 900, y: 450 }, [, moved] = settle([kept, {}]);
  assert.ok(fits(moved, [kept]));
});

test('a place can be taken once, also by two guests at the same moment', { skip: !hasRedis }, async () => {
  const { redis, stop } = await startRedis();
  try {
    assert.ok(cleanWish({ ...good, x: 1.5, y: 2 }).error && cleanWish({ ...good, x: 900 }).error && cleanWish({ ...good, x: '900', y: 450 }).error);
    for (const size of [59, 201, 100.5, '100', null]) assert.ok(cleanWish({ ...good, x: 900, y: 450, size }).error, String(size));
    const { id: large } = await addWish(redis, cleanWish({ ...good, x: 1300, y: 450, size: 200 }));
    assert.equal((await clothNow(redis)).pending[0].size, 200);
    assert.equal(await addWish(redis, cleanWish({ ...good, x: 1120, y: 450 })), 'taken'); // a large one keeps others further away
    const both200 = await Promise.all([[1250, 200], [1430, 60]].map(([x, size]) => addWish(redis, cleanWish({ ...good, x, y: 750, size }))));
    assert.ok(both200.every((a) => a.id)); // 180 apart, and 159 is enough for these two
    const race = await Promise.all([[1000, 200], [1180, 100]].map(([x, size]) => addWish(redis, cleanWish({ ...good, x, y: 160, size }))));
    assert.equal(race.filter((a) => a === 'taken').length, 1); // 183 would be enough
    await deleteWish(redis, large);
    for (const { id } of await pendingWishes(redis)) await deleteWish(redis, id);
    const w = cleanWish({ ...good, x: 900, y: 450 });
    const both = await Promise.all([addWish(redis, w), addWish(redis, { ...w, x: 930 })]);
    assert.equal(both.filter((a) => a === 'taken').length, 1);
    const { id, x } = both.find((a) => a !== 'taken');
    assert.equal(await addWish(redis, w), 'taken'); // while it waits
    await approveWish(redis, id);
    assert.equal(await addWish(redis, w), 'taken'); // and once it is on the cloth
    assert.deepEqual((await clothNow(redis)).sewn.map((s) => [s.x, s.y]), [[x, 450]]);
    const loose = await Promise.all(Array.from({ length: 4 }, () => addWish(redis, cleanWish(good))));
    assert.ok(loose.every((a) => a.id));
    assert.equal(new Set(loose.map((a) => `${a.x} ${a.y}`)).size, 4);
    await deleteWish(redis, id);
    assert.ok((await addWish(redis, w)).id); // free again
  } finally { stop(); }
});

test('devices are told, with a signature they can check, and gone ones are forgotten', { skip: !hasRedis }, async () => {
  const { redis, stop } = await startRedis();
  try {
    assert.equal(await tellOwner(redis, () => assert.fail('nobody to tell')), 0);
    const keys = await Promise.all([publicKey(redis), publicKey(redis)]);
    assert.equal(keys[0], keys[1]);
    await addDevice(redis, 'https://fcm.googleapis.com/fcm/send/one');
    await addDevice(redis, 'https://web.push.apple.com/gone');
    const calls = [];
    const http = async (url, init) => { calls.push([url, init]); return new Response(null, { status: url.includes('gone') ? 410 : 201 }); };
    assert.equal(await tellOwner(redis, http), 1);
    const [, init] = calls.find(([u]) => u.endsWith('/one'));
    assert.equal(init.body, undefined); // no words are sent
    const [, t, k] = /^vapid t=(\S+), k=(\S+)$/.exec(init.headers.Authorization);
    assert.equal(k, keys[0]);
    const [h, c, s] = t.split('.');
    const pub = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${c}`)));
    assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com');
    calls.length = 0;
    await tellOwner(redis, http);
    assert.equal(calls.length, 1);
    assert.equal(await tellOwner(redis, async () => { throw new Error('down'); }), 0);
  } finally { stop(); }
});

test('a phone may ask only with its own token', { skip: !hasRedis }, async () => {
  const { redis, stop } = await startRedis();
  try {
    const token = await newPhone(redis);
    assert.ok(await knownPhone(redis, `Bearer ${token}`));
    for (const bad of [null, 'Bearer x', `Bearer ${'0'.repeat(64)}`]) assert.ok(!(await knownPhone(redis, bad)));
  } finally { stop(); }
});
