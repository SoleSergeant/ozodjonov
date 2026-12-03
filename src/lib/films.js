import { allEntries, posterKey } from '../data/movies.js';
import { collections } from '../data/collections.js';
import posters from '../data/posters.json';
import credits from '../data/credits.json';
import { actors } from '../data/people.js';

const IMG = 'https://image.tmdb.org/t/p/w342';

export const posterUrl = (film) => {
  if (film.poster) return film.poster; // uploaded in the admin
  const path = posters[posterKey(film)];
  return path ? IMG + path : null;
};

// Fallback "title card" color for missing posters: a faint tint of the page's own card color,
// picked from the title so it stays stable and works on both paper and dark.
const hues = ['#1d4a7a', '#7a4a1d', '#5a1d6f', '#1d6a4f', '#6f5a20', '#83301d', '#20607a', '#5b5a1e', '#3f2c66', '#7d4219'];
export const cardColor = (title) =>
  `color-mix(in srgb, ${hues[[...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % hues.length]} 14%, var(--color-reel))`;

// One entry per title (the most recent watch), keeping first-watch order otherwise.
export const uniqueFilms = (() => {
  const seen = new Map();
  for (const film of allEntries) {
    const prev = seen.get(film.title);
    if (!prev) seen.set(film.title, { ...film, watches: [film.year] });
    else prev.watches.push(film.year);
  }
  return [...seen.values()];
})();

const byTitle = new Map(uniqueFilms.map((f) => [f.title, f]));

// Titles typed in the admin that don't match the diary are skipped (with a warning)
// rather than failing the whole site build.
export function findFilms(titles, where) {
  return titles.flatMap((title) => {
    const film = byTitle.get(title);
    if (!film) {
      console.warn(`[films] "${title}" in ${where} is not in the film diary — check the spelling.`);
      return [];
    }
    return [film];
  });
}

export function collectionFilms(c) {
  if (c.auto === 'uz') return uniqueFilms.filter((f) => f.uz);
  return findFilms(c.films, `collection "${c.slug}"`);
}

// Loose name match: ignores case and accents ("Penélope" = "Penelope").
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const slugify = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The saved top-billed cast of a diary title, as { n: name, g: gender, p: photo }
// (empty until the build has looked it up; old saves were plain names).
const cast = (film) => (credits[posterKey(film)] ?? []).map((c) => (typeof c === 'string' ? { n: c } : c));
export const castOf = (film) => cast(film).map((c) => c.n);

// Every diary title an actor is in, newest first. Found automatically from the TMDB cast lists
// (src/data/credits.json, refreshed on every build), so each new diary entry shows up on its own.
// Titles listed by hand in the admin are added too; titles under "Not in" are left out.
export function actorFilms(actor) {
  const name = fold(actor.name);
  const added = new Set(findFilms(actor.films ?? [], `actor "${actor.slug}"`).map((f) => f.title));
  const removed = new Set(actor.exclude ?? []);
  return uniqueFilms.filter(
    (f) => !removed.has(f.title) && (added.has(f.title) || castOf(f).some((n) => fold(n) === name)),
  );
}

// Photos from the cast lists, for actors without one saved in posters.json.
const castPhotos = new Map();
for (const f of uniqueFilms) for (const c of cast(f)) if (c.p && !castPhotos.has(fold(c.n))) castPhotos.set(fold(c.n), c.p);

export const photoUrl = (name) => {
  const path = posters[`person|${name}`] ?? castPhotos.get(fold(name));
  return path ? 'https://image.tmdb.org/t/p/w185' + path : null;
};

const LEADING_MEN = 8;
const initials = (name) => name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

// The leading men: the men who turn up most often in the diary, worked out on every build.
// Notes, extra films and "Not in" titles saved for an actor in the admin are used when he's
// in the list; "Never a leading man" keeps someone out. Before any cast lists exist (no TMDB key),
// the actors saved in the admin are shown instead.
export const leadingMen = (() => {
  const saved = new Map(actors.map((a) => [fold(a.name), a]));
  const men = new Map();
  for (const f of uniqueFilms) for (const c of cast(f)) if (c.g === 2) men.set(fold(c.n), c.n);
  for (const a of actors) men.set(fold(a.name), a.name);
  return [...men]
    .filter(([key]) => !saved.get(key)?.hidden)
    .map(([key, name]) => {
      const a = saved.get(key) ?? { name, slug: slugify(name), films: [], exclude: [] };
      return { ...a, initials: initials(a.name), titles: actorFilms(a) };
    })
    .filter((a) => a.titles.length >= 2 || (saved.has(fold(a.name)) && Object.keys(credits).length === 0))
    .sort((a, b) => b.titles.length - a.titles.length || a.name.localeCompare(b.name))
    .slice(0, LEADING_MEN);
})();

export const resolvedCollections = collections.map((c) => ({ ...c, items: collectionFilms(c) }));

export const runtime = (text) => Math.max(1, Math.round(text.split(/\s+/).length / 200));

export const formatDate = (date) =>
  date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase();
