import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { addFilm, addPost, cleanFilm, cleanPost, insertFilm, postFile, slugOf } from '../src/lib/publish.ts';

const good = { title: ' A Few Good  Men ', watched: '2026-12-23', released: 1992, rating: '4', verdict: 'Fine.', rewatch: true };
const film = cleanFilm(good);

// A tiny GitHub: files by path, refusing a save when the file changed since it was read.
function github(files = {}, onRead = () => {}) {
  const sha = (t) => `sha-${t.length}`;
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname.split('/contents/')[1];
    if (init.method === 'GET') {
      if (!(path in files)) return new Response('{}', { status: 404 });
      const body = { content: Buffer.from(files[path]).toString('base64').replace(/(.{60})/g, '$1\n'), sha: sha(files[path]) };
      onRead(files, path);
      return new Response(JSON.stringify(body));
    }
    const b = JSON.parse(init.body);
    assert.equal(b.branch, 'main');
    if ((path in files ? sha(files[path]) : undefined) !== b.sha) return new Response('{}', { status: 409 });
    files[path] = Buffer.from(b.content, 'base64').toString('utf8');
    return new Response('{}');
  };
  return files;
}

test('films are checked before they are saved', () => {
  assert.deepEqual(film, { title: 'A Few Good Men', watched: '2026-12-23', released: 1992, rating: '4', verdict: 'Fine.', rewatch: true, uzbek: false, series: false });
  for (const bad of [null, {}, { ...good, title: ' ' }, { ...good, watched: '2026-02-30' }, { ...good, watched: '../x' }, { ...good, rating: '6' }]) assert.equal(cleanFilm(bad), null);
});

test('films go in by date', () => {
  const list = [{ title: 'old' }, { title: 'a', watched: '2026-12-01' }, { title: 'b', watched: '2026-12-10' }];
  const at = (watched) => insertFilm(list, { title: 'x', watched }).findIndex((f) => f.title === 'x');
  assert.deepEqual([at('2026-12-23'), at('2026-12-05'), at('2026-11-01'), at('2026-12-10')], [3, 2, 1, 3]);
});

test('adding a film changes nothing else in the real diary', async () => {
  const path = 'src/content/diary/2026.json';
  const before = readFileSync(path, 'utf8');
  const files = github({ [path]: before });
  assert.equal(await addFilm('t', film), 'added');
  assert.equal(await addFilm('t', film), 'there');
  const left = JSON.parse(files[path]);
  left.films = left.films.filter((f) => f.title !== film.title || f.watched !== film.watched);
  assert.equal(`${JSON.stringify(left, null, 2)}\n`, before);
});

test('a change made meanwhile is kept, and a new year starts its own file', async () => {
  const path = 'src/content/diary/2026.json';
  let once = true;
  const files = github({ [path]: '{"year":"2026","films":[]}' }, (f, p) => {
    if (once) { once = false; f[p] = '{"year":"2026","films":[{"title":"Meanwhile","watched":"2026-12-22"}]}'; }
  });
  await addFilm('t', film);
  assert.deepEqual(JSON.parse(files[path]).films.map((f) => f.title), ['Meanwhile', 'A Few Good Men']);
  await addFilm('t', { ...film, watched: '2027-01-01' });
  assert.equal(JSON.parse(files['src/content/diary/2027.json']).year, '2027');
});

test('posts: the same addresses as Keystatic, and safe text', async () => {
  for (const f of readdirSync('src/content/blog')) {
    const title = /^title: (.*)$/m.exec(readFileSync(`src/content/blog/${f}`, 'utf8'))[1];
    assert.equal(`${slugOf(title)}.md`, f);
  }
  const post = cleanPost({ title: 'Say "hi": a test', body: 'Text\r\nmore', date: '2026-12-23', tags: ['AI', ' '], description: '' });
  assert.equal(postFile(post), '---\ntitle: "Say \\"hi\\": a test"\ndate: 2026-12-23\ntags: ["AI"]\ndraft: false\n---\nText\nmore\n');
  assert.equal(cleanPost({ title: 'x', body: '', date: '2026-12-23' }), null);
  const files = github();
  assert.equal(await addPost('t', post), 'say-hi-a-test');
  await assert.rejects(addPost('t', post), /already a post/);
  assert.ok('src/content/blog/say-hi-a-test.md' in files);
});

test('an expired sign-in says so', async () => {
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  await assert.rejects(addFilm('t', film), /sign in/);
});
