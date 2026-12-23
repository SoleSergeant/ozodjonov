// Remembers TMDB lookups between builds. Vercel keeps node_modules/.cache from one build to the
// next, so when TMDB is down the site still builds with everything found before.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const DIR = new URL('../node_modules/.cache/lookups/', import.meta.url);
const read = async (url) => JSON.parse(await readFile(url, 'utf8').catch(() => '{}'));

/** The saved file plus anything remembered from earlier builds. The saved file wins. */
export async function load(file, name, dir = DIR) {
  const cached = await read(new URL(name, dir)).catch(() => ({})); // a damaged cache is no cache
  return { ...cached, ...(await read(file)) };
}

export async function save(file, name, data, dir = DIR) {
  const text = JSON.stringify(data, null, 2) + '\n';
  await writeFile(file, text);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL(name, dir), text);
}

/** fetch as JSON, trying again after a dropped connection, a rate limit or a server error. */
export async function getJson(url, options = {}, { tries = 3, wait = 1000 } = {}) {
  for (let n = 1; ; n++) {
    let problem;
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(10_000) });
      if (res.ok) return await res.json();
      problem = new Error(`HTTP ${res.status}`);
      if (res.status !== 429 && res.status < 500) n = tries;
    } catch (err) {
      problem = err;
    }
    if (n >= tries) throw problem;
    await new Promise((r) => setTimeout(r, wait * n));
  }
}
