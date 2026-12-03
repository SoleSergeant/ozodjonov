// The reading diary, read from src/content/books/<year>.json (edited in the admin under "Reading").
// Covers: an uploaded one, else the ISBN, else the match the build found on Open Library (covers.json).
import covers from './covers.json';

const files = import.meta.glob('../content/books/*.json', { eager: true, import: 'default' });

export const bookKey = (b) => `${b.title}|${b.author ?? ''}`;

const coverUrl = (b) => {
  if (b.cover) return b.cover;
  const isbn = b.isbn?.replace(/[^0-9Xx]/g, '');
  if (isbn) return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
  const id = covers[bookKey(b)];
  return id ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : null;
};

export const shelf = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [
    Number(path.match(/(\d{4})\.json$/)[1]),
    (data.books ?? []).map((b) => ({
      title: b.title,
      author: b.author || undefined,
      finished: b.finished || undefined,
      rating: b.rating ? Number(b.rating) : undefined,
      verdict: b.verdict?.trim() || undefined,
      post: b.reflection || undefined,
      reread: !!b.reread,
      cover: coverUrl(b),
    })),
  ]),
);

export const bookYears = Object.keys(shelf).map(Number).filter((y) => shelf[y].length).sort((a, b) => b - a);
export const allBooks = bookYears.flatMap((year) => shelf[year].map((b) => ({ ...b, year })));
