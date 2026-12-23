import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { hasRedis, startRedis } from './redis.mjs';
import { IDLE_MS, Store } from '../src/app/vault/store.ts';
import { createVault, openVault, pull, push, resetPassword, signedIn, vaultInfo } from '../src/lib/vault.ts';

const skip = !hasRedis && 'redis-server is not installed';
let db;
before(async () => { if (!skip) db = await startRedis(); });
after(() => db?.stop());

function memoryDisk() {
  let rows = new Map(), kv = new Map();
  return {
    rows: async () => [...rows.values()], putRows: async (r) => r.forEach((x) => rows.set(x.id, x)),
    get: async (k) => kv.get(k), set: async (v) => Object.entries(v).forEach(([k, x]) => (x === undefined ? kv.delete(k) : kv.set(k, x))),
    wipe: async () => { rows = new Map(); kv = new Map(); },
  };
}
const net = { down: false, seen: '' };
const server = (device) => async (url, init) => {
  if (net.down || device.down) throw new TypeError('offline');
  net.seen += init.body ?? '';
  const { redis } = db;
  const u = new URL(url, 'http://x');
  const body = init.body && JSON.parse(init.body);
  const say = (data, status = 200) => new Response(JSON.stringify(data), { status });
  if (u.pathname.endsWith('/vault')) {
    if (!body) return say({ owner: true, ...(await vaultInfo(redis)) });
    if (body.action === 'create') return say(await createVault(redis, body));
    const r = body.action === 'open' ? await openVault(redis, body) : await resetPassword(redis, body, body.next);
    return r ? say(r) : say({}, 401);
  }
  if (!(await signedIn(redis, init.headers.Authorization))) return say({}, 401);
  return say(body ? { seqs: await push(redis, body.rows) } : await pull(redis, Number(u.searchParams.get('since'))));
};
const device = (disk = memoryDisk()) => { const d = { down: false, disk }; d.store = new Store(disk, '', server(d)); return d; };
const entry = (id, amount, more = {}) => ({ type: 'entry', id, date: '2026-12-23', time: '10:00', amount, cur: 'UZS', kind: 'spent', cat: 'food', shop: 'Bahor', pay: 'card', note: '', updated: 0, ...more });
const amounts = (s) => Object.fromEntries(s.entries.map((e) => [e.id, e.amount]));
const settle = async (s) => { await s.syncNow(); await s.syncNow(); };

test('two devices, one offline for a while', { skip }, async (t) => {
  const laptop = device(), phone = device();
  let code;

  await t.test('first password, then a second device', async () => {
    await laptop.store.start();
    assert.equal(laptop.store.status, 'setup');
    const p = await laptop.store.prepare('a long password');
    code = p.code;
    await p.confirm();
    assert.equal(laptop.store.status, 'open');
    await laptop.store.save(entry('one', 100));
    await settle(laptop.store);
    await phone.store.start();
    assert.equal(phone.store.status, 'locked');
    await assert.rejects(phone.store.unlock('nope'), /isn’t right/);
    await phone.store.unlock('a long password');
    assert.deepEqual(amounts(phone.store), { one: 100 });
  });

  await t.test('the latest change wins and nothing is lost', async () => {
    phone.down = true;
    await phone.store.save(entry('one', 200), entry('offline', 5));
    await settle(phone.store);
    assert.deepEqual([phone.store.sync, phone.store.waiting], ['offline', 2]);
    await new Promise((r) => setTimeout(r, 5));
    await laptop.store.save(entry('one', 300), entry('two', 7));
    await settle(laptop.store);
    phone.down = false;
    await settle(phone.store);
    await settle(laptop.store);
    const all = { one: 300, offline: 5, two: 7 };
    assert.deepEqual(amounts(phone.store), all);
    assert.deepEqual(amounts(laptop.store), all);

    laptop.down = true;
    await laptop.store.save(entry('two', 8));
    await new Promise((r) => setTimeout(r, 5));
    await phone.store.remove(phone.store.get('two'));
    await settle(phone.store);
    laptop.down = false;
    await settle(laptop.store);
    assert.equal('two' in amounts(laptop.store), false, 'the later delete wins');
  });

  await t.test('repeating items appear once', async () => {
    const repeats = [{ id: 'rent', every: 'month', from: '2026-01-01', amount: 9, cur: 'UZS', kind: 'spent', cat: 'home', shop: 'Rent', pay: 'card' }];
    await laptop.store.save({ ...laptop.store.settings, repeats });
    await settle(laptop.store);
    await settle(phone.store);
    const again = [device(laptop.disk), device(phone.disk)];
    await Promise.all(again.map((d) => d.store.start()));
    for (const d of [...again, ...again]) await settle(d.store);
    const ids = again.map((d) => d.store.entries.filter((e) => e.auto).map((e) => e.id).sort());
    assert.ok(ids[0].length >= 12);
    assert.deepEqual(ids[0], ids[1]);
    assert.equal(new Set(ids[0]).size, ids[0].length);
  });

  await t.test('locks after 12 idle hours, and unlocks offline', async () => {
    const later = device(laptop.disk);
    await later.store.start(Date.now() + IDLE_MS + 1);
    assert.equal(later.store.status, 'locked');
    assert.equal(later.store.entries.length, 0);
    later.down = true;
    await assert.rejects(later.store.unlock('nope'), /isn’t right/);
    await later.store.unlock('a long password');
    assert.equal(amounts(later.store).one, 300);
  });

  await t.test('the recovery code sets a new password; the other device has to unlock again', async () => {
    const lost = device();
    await lost.store.start();
    await assert.rejects(lost.store.newPassword({ code: 'WRONG' }, 'brand new password'), /isn’t right/);
    await lost.store.newPassword({ code }, 'brand new password');
    assert.equal(amounts(lost.store).one, 300);
    phone.down = true;
    await phone.store.save(entry('unsynced', 11));
    phone.down = false;
    await settle(phone.store);
    assert.equal(phone.store.status, 'locked');
    await phone.store.unlock('brand new password');
    await settle(phone.store);
    await settle(lost.store);
    assert.equal(amounts(lost.store).unsynced, 11, 'a change waiting on the locked device still arrives');
  });

  await t.test('the server never sees anything readable', () => {
    for (const word of ['Bahor', 'Rent', 'amount', 'password"', 'a long', 'brand new', code]) assert.equal(net.seen.includes(word), false, word);
  });
});
