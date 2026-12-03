// Finds a cover on Open Library for every book in the reading diary that has no uploaded
// cover or ISBN, and saves the cover ids to src/data/covers.json. Runs before every build.
// Open Library needs no key. A lookup failure never fails the build.
import { readFile, readdir, writeFile } from 'node:fs/promises';

const OUT = new URL('../src/data/covers.json', import.meta.url);
const BOOKS = new URL('../src/content/books/', import.meta.url);
const key = (b) => `${b.title}|${b.author ?? ''}`;

const covers = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const books = [];
for (const file of (await readdir(BOOKS).catch(() => [])).filter((f) => f.endsWith('.json'))) {
  books.push(...(JSON.parse(await readFile(new URL(file, BOOKS), 'utf8')).books ?? []));
}
const pending = books.filter((b) => b.title && !b.cover && !b.isbn && !(key(b) in covers));

let found = 0;
try {
  for (const b of pending) {
    const params = new URLSearchParams({ title: b.title, limit: '5', fields: 'cover_i' });
    if (b.author) params.set('author', b.author);
    const res = await fetch(`https://openlibrary.org/search.json?${params}`, {
      headers: { 'User-Agent': 'personal-site-reading-diary/1.0' },
    });
    if (!res.ok) throw new Error(`Open Library ${res.status}`);
    const { docs } = await res.json();
    // Saved even when nothing is found (null), so it isn't looked up on every build.
    covers[key(b)] = docs.find((d) => d.cover_i)?.cover_i ?? null;
    if (covers[key(b)]) found++;
  }
} catch (err) {
  console.warn(`[covers] Stopped early: ${err.message}`);
}
await writeFile(OUT, JSON.stringify(covers, null, 2) + '\n');
console.log(`[covers] Found ${found} new book covers (${Object.keys(covers).length} looked up).`);
