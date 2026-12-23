import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getJson, load, save } from '../scripts/lookup-cache.mjs';

test('lookups survive the saved file being reset, and the saved file wins', async () => {
  const dir = pathToFileURL((await mkdtemp(join(tmpdir(), 'lookups-'))) + '/');
  const file = new URL('data.json', dir), cache = new URL('cache/', dir);
  await save(file, 'x.json', { a: 1, b: 2 }, cache);
  await writeFile(file, '{"a":9}');
  assert.deepEqual(await load(file, 'x.json', cache), { a: 9, b: 2 });
  await writeFile(new URL('x.json', cache), 'broken');
  assert.deepEqual(await load(file, 'x.json', cache), { a: 9 });
  assert.equal(await readFile(file, 'utf8'), '{"a":9}');
});

test('server errors are tried again, a plain no is not', async () => {
  let hits = 0;
  const server = createServer((req, res) => {
    hits++;
    res.statusCode = req.url === '/no' ? 404 : hits < 3 ? 503 : 200;
    res.end('{"ok":true}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepEqual(await getJson(base + '/', {}, { wait: 1 }), { ok: true });
    assert.equal(hits, 3);
    await assert.rejects(getJson(base + '/no', {}, { wait: 1 }), /404/);
    assert.equal(hits, 4);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
