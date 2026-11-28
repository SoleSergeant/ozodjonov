// Served on every address (www, blog., movie., cv.). The one sitemap lists the pages of all of them.
import type { APIRoute } from 'astro';
import { hosts } from '../lib/urls.js';

export const GET: APIRoute = () =>
  new Response(
    ['User-agent: *', 'Disallow: /keystatic', 'Disallow: /api/', 'Disallow: /suggestions', '', `Sitemap: ${hosts.main}/sitemap.xml`, ''].join('\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
