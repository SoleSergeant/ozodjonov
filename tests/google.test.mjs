import test from 'node:test';
import assert from 'node:assert/strict';
import { adminPath, finishSignIn, startSignIn } from '../src/lib/google.ts';

const google = { id: 'client', secret: 'secret', email: 'Owner@example.com' };
const back = 'https://site.test/api/google/callback';

async function signIn({ claims = {}, state, attempt: change = {}, status = 200 } = {}) {
  const { url, attempt } = await startSignIn(google, back, '/keystatic/collection/blog');
  const sent = new URL(url).searchParams;
  let asked;
  globalThis.fetch = async (to, init) => {
    assert.equal(String(to), 'https://oauth2.googleapis.com/token');
    asked = init.body;
    const all = { iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 60, nonce: sent.get('nonce'), email: 'owner@example.com', email_verified: true, ...claims };
    return new Response(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(all)).toString('base64url')}.x` }), { status });
  };
  const ok = await finishSignIn(google, back, new URLSearchParams({ code: 'c', state: state ?? sent.get('state') }), change && { ...attempt, ...change });
  return { ok, sent, asked };
}

test('the owner gets in, with a one-time proof that matches', async () => {
  const { ok, sent, asked } = await signIn();
  assert.equal(ok, true);
  assert.equal(sent.get('redirect_uri'), back);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(asked.get('code_verifier')));
  assert.equal(sent.get('code_challenge'), Buffer.from(hash).toString('base64url'));
});

test('nobody else gets in', async () => {
  for (const claims of [
    { email: 'other@example.com' }, { email: 'owner@example.com.evil.test' }, { email: undefined },
    { email_verified: false }, { email_verified: undefined }, { aud: 'another-site' },
    { iss: 'https://evil.test' }, { nonce: 'old' }, { exp: Date.now() / 1000 - 1 }, { exp: undefined },
  ]) assert.equal((await signIn({ claims })).ok, false, JSON.stringify(claims));
  assert.equal((await signIn({ status: 400 })).ok, false);
});

test('an answer that this browser didn’t ask for is refused before Google is called', async () => {
  for (const o of [{ state: 'other' }, { attempt: null }, { attempt: { state: undefined } }, { attempt: { nonce: undefined } }, { attempt: { verifier: undefined } }]) {
    const { ok, asked } = await signIn(o);
    assert.equal(ok, false);
    assert.equal(asked, undefined);
  }
});

test('you only ever return to the admin', () => {
  assert.equal(adminPath('/keystatic/branch/main/singleton/money'), '/keystatic/branch/main/singleton/money');
  for (const p of ['https://evil.test', '//evil.test', '/keystaticevil', '/keystatic\\evil', '/keystatic?x', '/app', null]) assert.equal(adminPath(p), '/keystatic');
});
