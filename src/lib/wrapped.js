// "Wrapped": the year in film, worked out from the diary on every build, so it fills itself in
// as new titles are logged in the admin. Used by src/pages/movies/wrapped.astro.
import { diary } from '../data/movies.js';
import { collections } from '../data/collections.js';
import { castOf, posterUrl } from './films.js';

export function wrappedFor(year) {
  const films = diary[year] ?? [];
  const prev = diary[year - 1] ?? [];
  const withPoster = (f) => ({ ...f, src: posterUrl(f) });

  const series = films.filter((f) => f.tv);
  const features = films.filter((f) => !f.tv);
  // "(Seasons 1–5)" in a title counts five seasons; a plain series title counts one.
  const seasons = series.reduce((n, f) => {
    const m = f.title.match(/Seasons?\s+(\d+)\s*[–-]\s*(\d+)/i);
    return n + (m ? Number(m[2]) - Number(m[1]) + 1 : 1);
  }, 0);
  const featureCount = features.length;

  // Box sets watched this year: the "top artists".
  const titles = new Set(films.map((f) => f.title));
  const franchises = collections
    .filter((c) => c.kind === 'franchise')
    .map((c) => {
      const seen = (c.films ?? []).filter((t) => titles.has(t));
      const first = films.find((f) => seen.includes(f.title));
      return { slug: c.slug, title: c.title, line: c.line, count: seen.length, total: (c.films ?? []).length, cover: first ? posterUrl(first) : null };
    })
    .filter((c) => c.count >= 2)
    .sort((a, b) => b.count - a.count);

  // The longest run of back-to-back diary entries from one box set.
  let best = { len: 0 };
  for (const c of collections.filter((c) => c.kind === 'franchise')) {
    const set = new Set(c.films ?? []);
    for (let i = 0; i < films.length; i++) {
      let j = i;
      while (j < films.length && set.has(films[j].title)) j++;
      if (j - i > best.len) best = { len: j - i, set: c.title, items: films.slice(i, j).map(withPoster) };
    }
  }
  const marathon = best.len >= 3 ? best : null;
  const inSet = new Set(collections.filter((c) => c.kind === 'franchise').flatMap((c) => c.films ?? []));

  // Release years.
  const dated = films.filter((f) => f.ry);
  const oldest = dated.reduce((a, f) => (f.ry < a.ry ? f : a), dated[0]);
  const newest = dated.filter((f) => f.ry === Math.max(...dated.map((d) => d.ry)));
  const decadeMap = new Map();
  for (const f of dated) decadeMap.set(Math.floor(f.ry / 10) * 10, (decadeMap.get(Math.floor(f.ry / 10) * 10) ?? 0) + 1);
  const decades = [...decadeMap].sort((a, b) => a[0] - b[0]).map(([decade, count]) => ({ decade, count }));
  const topDecade = decades.reduce((a, d) => (d.count > a.count ? d : a), decades[0]);
  const avgYear = Math.round(dated.reduce((n, f) => n + f.ry, 0) / Math.max(1, dated.length));
  const fresh = dated.filter((f) => f.ry >= year - 1).map(withPoster);

  // Watched more than once this year: the "song on repeat".
  const counts = new Map();
  for (const f of films) counts.set(f.title, (counts.get(f.title) ?? 0) + 1);
  const onRepeat = [...counts].filter(([, n]) => n > 1).map(([t, n]) => ({ ...withPoster(films.find((f) => f.title === t)), times: n }));
  const rewatches = films.filter((f) => f.rw);
  const uniqueRewatches = [...new Map(rewatches.map((f) => [f.title, withPoster(f)])).values()];

  const uzbek = films.filter((f) => f.uz).map(withPoster);

  // Faces of the year, from the TMDB cast lists (only once the build has fetched them).
  const faces = new Map();
  for (const f of films) for (const n of castOf(f).slice(0, 6)) faces.set(n, (faces.get(n) ?? 0) + 1);
  const leads = [...faces].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  // A movie-goer "type", picked from what the year was mostly made of.
  const inSets = films.filter((f) => inSet.has(f.title)).length;
  const share = (n) => n / Math.max(1, films.length);
  const personality =
    share(inSets) >= 0.35 ? { name: 'The Marathoner', blurb: 'You don’t watch a film, you watch the whole saga. Box sets, back to back, credits barely rolling before the next one starts.' }
    : share(rewatches.length) >= 0.3 ? { name: 'The Comfort Rewatcher', blurb: 'You know how it ends, and that’s the point. Old favourites, again and again.' }
    : avgYear < 2000 ? { name: 'The Archivist', blurb: 'The classics are your multiplex. You live in the decades before streaming.' }
    : { name: 'The Explorer', blurb: 'A bit of everything, from everywhere. No two nights alike.' };

  // Rough time in the dark: about two hours a film; series counted at ten hours a season.
  const hours = Math.round(featureCount * 2 + seasons * 10);

  // Weeks of the year so far (all 52 once the year is over), for minutes a week.
  const now = new Date();
  const weeks = now.getFullYear() > year ? 52 : Math.max(1, (now - new Date(year, 0, 1)) / 6.048e8);
  const minutesPerWeek = Math.round((hours * 60) / weeks);

  const last = films.at(-1);
  return {
    year,
    total: films.length,
    featureCount,
    seriesCount: series.length,
    seasons,
    hours,
    minutesPerWeek,
    prevYear: year - 1,
    prevTotal: prev.length,
    history: Object.keys(diary).map(Number).sort().filter((y) => y <= year).map((y) => ({ year: y, count: diary[y].length })),
    franchises,
    marathon,
    oldest: oldest && withPoster(oldest),
    newest: newest.map(withPoster),
    decades,
    topDecade,
    avgYear,
    fresh,
    onRepeat,
    rewatchCount: rewatches.length,
    rewatches: uniqueRewatches,
    uzbek,
    series: series.map(withPoster),
    leads,
    personality,
    first: films[0] && withPoster(films[0]),
    last: last && withPoster(last),
    credits: films.map((f) => ({ title: f.title, ry: f.ry, tv: f.tv, rw: f.rw, uz: f.uz })),
    posters: films.map(withPoster).filter((f) => f.src),
  };
}
