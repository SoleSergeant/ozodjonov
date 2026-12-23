// Looks up a poster and the top-billed cast for every diary entry on TMDB and saves them to
// src/data/posters.json and src/data/credits.json. Runs before every build; run `npm run posters` by hand too.
// The cast list is what keeps "The leading men" up to date: every film added to the diary is
// checked against each actor automatically.
// Needs TMDB_API_KEY or TMDB_TOKEN in .env locally, or in Vercel's environment variables.
// With --optional (used by the build), a missing key or TMDB outage never fails the build.
import { readFile, readdir } from 'node:fs/promises';
import { fromDiaryFile, posterKey } from '../src/data/poster-key.js';
import { getJson, load, save } from './lookup-cache.mjs';

const OUT = new URL('../src/data/posters.json', import.meta.url);
const CREDITS = new URL('../src/data/credits.json', import.meta.url);
const CAST_SIZE = 15; // top-billed names kept per title
const DIARY = new URL('../src/content/diary/', import.meta.url);
const optional = process.argv.includes('--optional');
const { TMDB_API_KEY, TMDB_TOKEN } = process.env;

const posters = await load(OUT, 'posters.json');
const credits = await load(CREDITS, 'credits.json');

if (!TMDB_API_KEY && !TMDB_TOKEN) {
  await save(OUT, 'posters.json', posters);
  await save(CREDITS, 'credits.json', credits);
  console.log('[posters] No TMDB key set, skipping poster lookup.');
  process.exit(optional ? 0 : 1);
}

const films = [];
for (const file of (await readdir(DIARY)).filter((f) => f.endsWith('.json'))) {
  const { films: list } = JSON.parse(await readFile(new URL(file, DIARY), 'utf8'));
  films.push(...list.map(fromDiaryFile));
}

const pending = [...new Map(films.map((f) => [posterKey(f), f])).values()].filter(
  (f) => !f.poster && !(posterKey(f) in posters),
);

const tmdb = async (path, params = new URLSearchParams()) => {
  if (TMDB_API_KEY) params.set('api_key', TMDB_API_KEY);
  try {
    return await getJson(`https://api.themoviedb.org/3${path}?${params}`, {
      headers: TMDB_TOKEN ? { Authorization: `Bearer ${TMDB_TOKEN}` } : {},
    });
  } catch (err) {
    throw new Error(`TMDB: ${err.message} for ${path}`);
  }
};

// The best TMDB match for a diary entry (or undefined).
async function find(film) {
  const kind = film.tv ? 'tv' : 'movie';
  const params = new URLSearchParams({ query: film.q ?? film.title.replace(/\s*\(.*\)$/, '') });
  if (film.ry) params.set(kind === 'tv' ? 'first_air_date_year' : 'year', String(film.ry));
  const { results } = await tmdb(`/search/${kind}`, params);
  // Uzbek titles often match foreign films with similar names, so only accept Uzbek-language results.
  const ok = results.filter((r) => !film.uz || r.original_language === 'uz');
  return ok.find((r) => r.poster_path) ?? ok[0];
}

async function search(film) {
  return (await find(film))?.poster_path ?? null;
}

let found = 0;
const missing = [];
try {
  for (const film of pending) {
    const path = await search(film);
    if (path) {
      posters[posterKey(film)] = path;
      found++;
    } else {
      missing.push(film.title);
    }
  }
} catch (err) {
  console.warn(`[posters] Stopped early: ${err.message}`);
  if (!optional) process.exitCode = 1;
}

// Actor photos, stored in the same file under "person|<name>".
const ACTORS = new URL('../src/content/actors/', import.meta.url);
try {
  for (const file of (await readdir(ACTORS)).filter((f) => f.endsWith('.json'))) {
    const { name } = JSON.parse(await readFile(new URL(file, ACTORS), 'utf8'));
    const key = `person|${name}`;
    if (!name || key in posters) continue;
    const { results } = await tmdb('/search/person', new URLSearchParams({ query: name }));
    const path = results.find((r) => r.profile_path)?.profile_path;
    if (path) {
      posters[key] = path;
      found++;
    } else {
      missing.push(name);
    }
  }
} catch (err) {
  console.warn(`[posters] Actor photos stopped early: ${err.message}`);
  if (!optional) process.exitCode = 1;
}

await save(OUT, 'posters.json', posters);

// Cast lists, keyed like posters. Lists saved in the old format (names only) are looked up again. Films TMDB can't find are saved with an empty cast so they
// aren't looked up again on every build (fixing the "Poster search" field gives a new key).
const needCast = [...new Map(films.map((f) => [posterKey(f), f])).values()].filter(
  (f) => !(posterKey(f) in credits) || credits[posterKey(f)].some((c) => typeof c === 'string'),
);
let cast = 0;
async function lookUpCast(film) {
  const match = await find(film);
  let names = [];
  if (match) {
    const data = await tmdb(film.tv ? `/tv/${match.id}/aggregate_credits` : `/movie/${match.id}/credits`);
    // n: name, g: TMDB gender (1 woman, 2 man), p: photo path. Leading men are picked from these.
    names = [...data.cast]
      .sort((a, b) => a.order - b.order)
      .slice(0, CAST_SIZE)
      .map((c) => ({ n: c.name, g: c.gender, ...(c.profile_path ? { p: c.profile_path } : {}) }));
  }
  credits[posterKey(film)] = names;
  cast++;
}
try {
  // A few at a time: a fresh build (no credits.json yet) has a couple of hundred titles to look up.
  for (let i = 0; i < needCast.length; i += 8) await Promise.all(needCast.slice(i, i + 8).map(lookUpCast));
} catch (err) {
  console.warn(`[posters] Cast lookup stopped early: ${err.message}`);
  if (!optional) process.exitCode = 1;
}
await save(CREDITS, 'credits.json', credits);
console.log(`[posters] Looked up the cast of ${cast} new titles (${Object.keys(credits).length} total).`);
console.log(`[posters] Found ${found} new posters (${Object.keys(posters).length} total).`);
if (missing.length) {
  console.log(`[posters] No poster for ${missing.length} titles (they'll use a title card):\n  ${missing.join('\n  ')}`);
}
