import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwner } from '../src/lib/owner.ts';

const github = (status, body) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status }); };

test('only the owner’s GitHub account gets into the inboxes', async () => {
  github(200, { id: 155448668 });
  assert.equal(await isOwner('good'), true);
  github(200, { id: 1 });
  assert.equal(await isOwner('someone else'), false);
  github(401, { message: 'Bad credentials' });
  assert.equal(await isOwner('expired'), false);
});

test('no sign-in is refused without asking GitHub', async () => {
  globalThis.fetch = async () => { throw new Error('should not be called'); };
  assert.equal(await isOwner(undefined), false);
  assert.equal(await isOwner(''), false);
});
