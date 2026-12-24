import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { hasRedis, startRedis } from './redis.mjs';
import * as c from '../src/app/vault/crypto.ts';
import { hasPass, passCookies } from '../src/lib/island-pass.ts';
import { createVault, openVault, pull, push, resetPassword, signedIn, signOut, vaultInfo } from '../src/lib/vault.ts';

const keys = async (password) => {
  const salt = c.newSalt();
  return { salt, rounds: c.ROUNDS, secret: await c.fromPassword(password, salt) };
};

test('records open only with the right key and under their own id', async () => {
  const { secret } = await keys('correct horse');
  const recovery = await c.fromRecoveryCode(c.newRecoveryCode());
  const { key, wrapped } = await c.newDataKey(secret, recovery);
  const box = await c.encrypt(key, 'a', { amount: 2500000, shop: 'Баҳор' });
  assert.deepEqual(await c.decrypt(key, 'a', box), { amount: 2500000, shop: 'Баҳор' });
  assert.deepEqual(await c.decrypt(await c.unwrap(secret, wrapped[0]), 'a', box), { amount: 2500000, shop: 'Баҳор' });
  assert.deepEqual(await c.decrypt(await c.unwrap(recovery, wrapped[1]), 'a', box), { amount: 2500000, shop: 'Баҳор' });
  await assert.rejects(c.decrypt(key, 'b', box), 'moved to another id');
  await assert.rejects(c.unwrap((await keys('wrong')).secret, wrapped[0]));
  assert.notEqual(box, await c.encrypt(key, 'a', { amount: 2500000, shop: 'Баҳор' }), 'never the same twice');
});

test('a recovery code can be typed carelessly', async () => {
  const code = c.newRecoveryCode();
  assert.match(code, /^([A-Z2-9]{4}-){7}[A-Z2-9]{4}$/);
  assert.equal((await c.fromRecoveryCode(code)).auth, (await c.fromRecoveryCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).auth);
});

test('the server side, against a real Redis', { skip: !hasRedis && 'redis-server is not installed' }, async (t) => {
  const db = await startRedis();
  after(db.stop);
  const { redis } = db;
  const code = c.newRecoveryCode();
  const recovery = await c.fromRecoveryCode(code);
  const first = await keys('first password');
  const { key, wrapped } = await c.newDataKey(first.secret, recovery);
  const body = { salt: first.salt, rounds: first.rounds, auth: first.secret.auth, wrapped: wrapped[0], recoveryAuth: recovery.auth, recoveryWrapped: wrapped[1] };
  let token;

  await t.test('is set up once', async () => {
    assert.deepEqual(await vaultInfo(redis), { exists: false });
    assert.equal(await openVault(redis, { auth: first.secret.auth }), null);
    assert.equal(await createVault(redis, { ...body, rounds: 1 }), 'bad');
    assert.equal(await createVault(redis, null), 'bad');
    ({ token } = await createVault(redis, body));
    assert.equal(await createVault(redis, body), 'exists');
    assert.deepEqual(await vaultInfo(redis), { exists: true, salt: first.salt, rounds: c.ROUNDS });
    const [stored] = await redis([['GET', 'money:vault']]);
    assert.ok(!stored.includes(first.secret.auth) && !stored.includes(recovery.auth), 'proofs are stored only as hashes');
  });

  await t.test('lets in only signed-in devices', async () => {
    assert.equal(await signedIn(redis, `Bearer ${token}`), true);
    for (const h of [null, '', 'Bearer x', `Bearer ${'0'.repeat(64)}`]) assert.equal(await signedIn(redis, h), false);
    assert.equal(await openVault(redis, { auth: (await keys('nope')).secret.auth }), null);
    assert.equal(await openVault(redis, {}), null);
    const other = await openVault(redis, { auth: first.secret.auth });
    assert.equal(other.wrapped, wrapped[0]);
    const pass = passCookies(other.token, true)[0].split(';')[0];
    assert.equal(await hasPass(redis, `a=1; ${pass}; b=2`), true, 'the app’s sign-in opens the island');
    for (const no of [null, '', 'island-pass=', `island-pass=${'0'.repeat(64)}`, `x${pass}`]) assert.equal(await hasPass(redis, no), false);
    await signOut(redis, `Bearer ${other.token}`);
    assert.equal(await signedIn(redis, `Bearer ${other.token}`), false);
    assert.equal(await hasPass(redis, pass), false, 'and stops with it');
  });

  await t.test('stores records and says what changed', async () => {
    const box = await c.encrypt(key, 'a', { n: 1 });
    assert.deepEqual(await push(redis, [{ id: 'a', seq: 0, box }, { id: 'b', seq: 0, box }]), [1, 2]);
    assert.deepEqual(await push(redis, [{ id: 'a', seq: 0, box }]), [0], 'another device was first');
    assert.deepEqual(await push(redis, [{ id: 'a', seq: 1, box }]), [3]);
    const all = await pull(redis, 0);
    assert.deepEqual(all.rows.map((r) => [r.id, r.seq]), [['b', 2], ['a', 3]]);
    assert.equal(all.next, 3);
    assert.deepEqual((await pull(redis, 2)).rows.map((r) => r.id), ['a']);
    assert.deepEqual(await pull(redis, 3), { rows: [], next: 3, more: false });
    for (const rows of [null, [], [{ id: 'A b', seq: 0, box }], [{ id: 'a', seq: -1, box }], [{ id: 'a', seq: 0, box: 'readable text' }]]) assert.equal(await push(redis, rows), 'bad');
  });

  await t.test('pages through many records', async () => {
    const box = await c.encrypt(key, 'x', {});
    for (let i = 0; i < 6; i++) await push(redis, Array.from({ length: 100 }, (_, j) => ({ id: `many-${i}-${j}`, seq: 0, box })));
    const one = await pull(redis, 3);
    const two = await pull(redis, one.next);
    assert.deepEqual([one.rows.length, one.more, two.rows.length, two.more], [500, true, 100, false]);
  });

  await t.test('a recovery code sets a new password and signs other devices out', async () => {
    const opened = await openVault(redis, { recoveryAuth: (await c.fromRecoveryCode(code)).auth });
    assert.equal(opened.wrapped, wrapped[1]);
    const second = await keys('second password');
    const next = { salt: second.salt, rounds: second.rounds, auth: second.secret.auth, wrapped: await c.rewrap(recovery, opened.wrapped, second.secret) };
    assert.equal(await resetPassword(redis, { auth: 'x' }, next), null);
    const done = await resetPassword(redis, { recoveryAuth: recovery.auth }, next);
    assert.equal(await signedIn(redis, `Bearer ${done.token}`), true);
    assert.equal(await signedIn(redis, `Bearer ${token}`), false);
    assert.equal(await openVault(redis, { auth: first.secret.auth }), null);
    const again = await openVault(redis, { auth: second.secret.auth });
    const row = (await pull(redis, 2)).rows[0];
    assert.deepEqual(await c.decrypt(await c.unwrap(second.secret, again.wrapped), row.id, row.box), { n: 1 });
  });
});

test('the island pass goes only to the island and can’t be read by scripts', () => {
  for (const c of passCookies('a'.repeat(64), true)) assert.match(c, /^island-pass=a{64}; Path=\/(api\/)?island; Max-Age=7200; HttpOnly; SameSite=Strict; Secure$/);
  for (const c of passCookies(null, true)) assert.match(c, /^island-pass=; .*Max-Age=0;/);
});
