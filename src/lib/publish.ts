// Saves movies and blog posts to the website's files on GitHub, the same way the Keystatic admin
// does: every save is a commit, and Vercel rebuilds the site.
// Kept free of imports so tests/ can run it directly.
const REPO = 'https://api.github.com/repos/SoleSergeant/ozodjonov';
const BRANCH = 'main';

export class PublishError extends Error {}

const words = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, max) : '';
export const isDay = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().startsWith(v);
};
const RATINGS = ['', '0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'];

type Film = { title: string; watched?: string; released?: number; rating?: string; verdict?: string; rewatch?: boolean; uzbek?: boolean; series?: boolean };

/** The film as the diary files store it, or null when something is wrong with it. */
export function cleanFilm(b: any): (Film & { watched: string }) | null {
  const title = words(b?.title, 160);
  const released = Number(b?.released);
  if (!title || !isDay(b.watched) || !RATINGS.includes(b.rating ?? '')) return null;
  const verdict = words(b.verdict, 300);
  return {
    title, watched: b.watched,
    ...(Number.isInteger(released) && released > 1880 && released < 2100 ? { released } : {}),
    rating: b.rating ?? '', ...(verdict ? { verdict } : {}),
    rewatch: b.rewatch === true, uzbek: b.uzbek === true, series: b.series === true,
  };
}

/** Puts a film where it belongs by date. Films without a date stay where they are. */
export function insertFilm(films: Film[], film: Film & { watched: string }): Film[] {
  const later = films.findIndex((f) => f.watched && f.watched > film.watched);
  const at = later < 0 ? films.length : later;
  return [...films.slice(0, at), film, ...films.slice(at)];
}

export type Post = { title: string; description: string; date: string; tags: string[]; body: string };
export function cleanPost(b: any): Post | null {
  const title = words(b?.title, 160);
  const body = typeof b?.body === 'string' ? b.body.replace(/\r\n?/g, '\n').trim() : '';
  if (!title || !body || body.length > 200_000 || !isDay(b.date)) return null;
  const tags = (Array.isArray(b.tags) ? b.tags : []).map((t: unknown) => words(t, 40)).filter(Boolean).slice(0, 12);
  return { title, body, date: b.date, description: words(b.description, 300), tags };
}

/** The address part of a post's title, made the way Keystatic makes it. */
export const slugOf = (title: string) =>
  title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80);

// A JSON string is also a valid YAML string, whatever is in it.
export const postFile = (p: Post) =>
  `---\ntitle: ${JSON.stringify(p.title)}\n${p.description ? `description: ${JSON.stringify(p.description)}\n` : ''}date: ${p.date}\ntags: ${JSON.stringify(p.tags)}\ndraft: false\n---\n${p.body}\n`;

const utf8 = {
  to: (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('')),
  from: (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0))),
};

async function github(token: string, path: string, body?: object) {
  const res = await fetch(`${REPO}/contents/${path}${body ? '' : `?ref=${BRANCH}`}`, {
    method: body ? 'PUT' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'ozodjonov-app', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401 || res.status === 403) throw new PublishError('GitHub didn’t accept the sign-in. Open the website admin, sign in, and try again.');
  return res;
}
async function read(token: string, path: string): Promise<{ text: string; sha: string } | null> {
  const res = await github(token, path);
  if (res.status === 404) return null;
  if (!res.ok) throw new PublishError('GitHub can’t be reached. Try again in a moment.');
  const file = await res.json();
  return { text: utf8.from(file.content), sha: file.sha };
}
/** False when the file changed since it was read. */
async function write(token: string, path: string, text: string, message: string, sha?: string): Promise<boolean> {
  const res = await github(token, path, { message, branch: BRANCH, content: utf8.to(text), ...(sha ? { sha } : {}) });
  if (res.status === 409 || res.status === 422) return false;
  if (!res.ok) throw new PublishError('GitHub couldn’t save that. Try again in a moment.');
  return true;
}

export async function addFilm(token: string, film: Film & { watched: string }): Promise<'added' | 'there'> {
  const year = film.watched.slice(0, 4);
  const path = `src/content/diary/${year}.json`;
  for (let i = 0; i < 4; i++) {
    const file = await read(token, path);
    const diary = file ? JSON.parse(file.text) : { year, films: [] };
    if (diary.films.some((f: Film) => f.title === film.title && f.watched === film.watched)) return 'there';
    diary.films = insertFilm(diary.films, film);
    if (await write(token, path, `${JSON.stringify(diary, null, 2)}\n`, `Add ${film.title} to the film diary`, file?.sha)) return 'added';
  }
  throw new PublishError('The diary is being changed somewhere else. Try again in a moment.');
}

export async function addPost(token: string, post: Post): Promise<string> {
  const slug = slugOf(post.title);
  if (!slug) throw new PublishError('Give the post a title with letters or numbers.');
  const path = `src/content/blog/${slug}.md`;
  if (await read(token, path)) throw new PublishError('There is already a post with this title. Change the title, or edit the old post in the website admin.');
  if (!(await write(token, path, postFile(post), `Publish “${post.title}”`))) throw new PublishError('GitHub couldn’t save that. Try again in a moment.');
  return slug;
}
