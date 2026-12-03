// The leading men, read from src/content/actors/*.json. Their films are found in
// src/lib/films.js (actorFilms), from the diary's cast lists.
const files = import.meta.glob('../content/actors/*.json', { eager: true, import: 'default' });

const initials = (name) => name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

export const actors = Object.entries(files)
  .map(([path, a]) => ({
    ...a,
    films: a.films ?? [],
    exclude: a.exclude ?? [],
    slug: path.match(/([^/]+)\.json$/)[1],
    initials: initials(a.name),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
