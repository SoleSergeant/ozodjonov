// Link preview images: /og/home.png, /og/blog.png, /og/movies.png, /og/suggest.png, /og/cv.png
// and /og/blog/<post>.png. Base.astro picks the right one for each page.
import type { APIRoute } from 'astro';
import { card } from '../../lib/og';
import { getPosts, opening } from '../../lib/posts';
import { formatDate, posterUrl, runtime, uniqueFilms } from '../../lib/films.js';
import { allEntries } from '../../data/movies.js';
import { site } from '../../data/site.js';
import cv from '../../content/cv.json';

export async function getStaticPaths() {
  const posts = await getPosts();
  return [
    ...['home', 'blog', 'movies', 'suggest', 'cv'].map((kind) => ({ params: { card: kind }, props: { kind } })),
    ...posts.map((post, i) => ({ params: { card: `blog/${post.id}` }, props: { kind: 'post', post, scene: posts.length - i } })),
  ];
}

// The newest films that have a poster, for the movie cards.
const posters = uniqueFilms.map(posterUrl).filter((p): p is string => !!p).slice(0, 4);

export const GET: APIRoute = async ({ props }) => {
  const { kind, post, scene } = props as { kind: string; post?: any; scene?: number };
  let png: Buffer;
  if (kind === 'post') {
    const title: string = post.data.title;
    png = await card({
      address: 'blog.ozodjonov.com',
      lines: [
        { text: `Scene ${scene} · ${formatDate(post.data.date)} · ${runtime(post.body ?? '')} min`, size: 28, color: 'dim' },
        { text: title, size: title.length > 44 ? 68 : 86, bold: true, gap: 30 },
        { text: opening(post, 140), size: 32, color: 'dim', gap: 24 },
      ],
    });
  } else if (kind === 'blog') {
    png = await card({
      address: 'blog.ozodjonov.com',
      lines: [
        { text: 'Thinking out loud.', size: 96, bold: true },
        { text: `Essays by ${site.fullName}. Every post is a scene.`, size: 34, color: 'dim', gap: 26 },
      ],
    });
  } else if (kind === 'movies') {
    png = await card({
      address: 'movie.ozodjonov.com',
      posters,
      lines: [
        { text: 'Film diary', size: 92, bold: true },
        { text: `${allEntries.length} films and series, ${allEntries.filter((f) => f.rw).length} rewatches.`, size: 34, color: 'dim', gap: 24 },
      ],
    });
  } else if (kind === 'suggest') {
    png = await card({
      address: 'movie.ozodjonov.com/suggest',
      posters,
      lines: [
        { text: 'What should I watch next?', size: 74, bold: true },
        { text: "One title. One line why. That's it.", size: 34, color: 'dim', gap: 24 },
      ],
    });
  } else if (kind === 'cv') {
    png = await card({
      address: 'cv.ozodjonov.com',
      photo: true,
      lines: [
        { text: site.fullName, size: 82, bold: true },
        { text: cv.headline, size: 36, color: 'accent', gap: 26 },
        { text: cv.location ?? '', size: 32, color: 'dim', gap: 14 },
      ],
    });
  } else {
    png = await card({
      address: 'ozodjonov.com',
      photo: true,
      lines: [
        { text: site.fullName, size: 82, bold: true },
        { text: 'I am not the person I want to be. But I know who I am. And I know I can’t be him.', size: 32, color: 'dim', gap: 24 },
      ],
    });
  }
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
