// Every public page on all four addresses, at the address it's really served from.
import type { APIRoute } from 'astro';
import { getPosts } from '../lib/posts';
import { publicUrl } from '../lib/urls.js';
import { collections } from '../data/collections.js';
import { leadingMen } from '../lib/films.js';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const pages: { path: string; lastmod?: Date }[] = [
    { path: '/' },
    { path: '/blog', lastmod: posts[0]?.data.date },
    ...posts.map((p) => ({ path: `/blog/${p.id}`, lastmod: p.data.date })),
    { path: '/movies' },
    { path: '/movies/suggest' },
    { path: '/collections' },
    ...collections.map((c) => ({ path: `/collections/${c.slug}` })),
    ...leadingMen.map((a) => ({ path: `/movies/actors/${a.slug}` })),
    { path: '/cv' },
    { path: '/books' },
    { path: '/guestbook' },
    { path: '/new-year' },
  ];
  const body = pages
    .map(({ path, lastmod }) =>
      `  <url><loc>${esc(publicUrl(path))}</loc>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`,
    )
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
