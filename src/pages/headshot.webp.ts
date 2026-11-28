// The headshot from Site settings, resized and saved as WebP at build time (the uploaded
// original is several MB of pixels for a ~220px-wide frame). Rebuilt whenever the photo changes.
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import path from 'node:path';
import { site } from '../data/site.js';

export const GET: APIRoute = async () => {
  const file = path.join(process.cwd(), 'public', site.photo);
  const webp = await sharp(file).rotate().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  return new Response(new Uint8Array(webp), { headers: { 'Content-Type': 'image/webp' } });
};
