// Everything the ⌘K search can find, built with the site. Served on every address
// (blog., movie., cv. and www) because it ends in a file extension.
import type { APIRoute } from 'astro';
import { getPosts, excerpt } from '../lib/posts';
import { url } from '../lib/urls.js';
import { uniqueFilms, leadingMen, resolvedCollections } from '../lib/films.js';
import { allBooks } from '../data/books.js';

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const items = [
    { t: 'Home', k: 'Page', h: url('main') },
    { t: 'The blog', k: 'Page', h: url('blog') },
    { t: 'The film diary', k: 'Page', h: url('movie') },
    { t: 'Collections', k: 'Page', h: url('movie', '/collections') },
    { t: 'Suggest a film', k: 'Page', h: url('movie', '/suggest') },
    { t: 'The CV', k: 'Page', h: url('cv') },
    { t: 'The bookshelf', k: 'Page', h: url('main', '/books') },
    { t: 'Guestbook', k: 'Page', h: url('main', '/guestbook') },
    { t: 'New Year wishes', k: 'Page', h: url('main', '/new-year') },
    ...posts.map((p, i) => ({ t: p.data.title, k: `Scene ${posts.length - i}`, h: url('blog', `/${p.id}`), d: excerpt(p, 120) })),
    ...resolvedCollections.map((c) => ({ t: c.title, k: 'Collection', h: url('movie', `/collections/${c.slug}`), d: c.line })),
    ...leadingMen.map((a) => ({ t: a.name, k: 'Actor', h: url('movie', `/actors/${a.slug}`) })),
    ...uniqueFilms.map((f) => ({
      t: f.title,
      k: f.tv ? 'Series' : 'Film',
      h: f.post ? url('blog', `/${f.post}`) : `${url('movie')}?q=${encodeURIComponent(f.title)}`,
      d: [f.ry, f.verdict].filter(Boolean).join(' · ') || undefined,
    })),
    ...allBooks.map((b) => ({ t: b.title, k: 'Book', h: url('main', '/books'), d: [b.author, b.verdict].filter(Boolean).join(' · ') || undefined })),
  ];
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
