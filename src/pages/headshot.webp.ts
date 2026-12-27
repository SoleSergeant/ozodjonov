// The headshot, cropped, resized and saved as WebP at build time (the uploaded original is far
// bigger than its ~270px-wide frame). Rebuilt whenever the photo changes.
import type { APIRoute } from 'astro';
import { headshot } from '../lib/headshot';

export const GET: APIRoute = async () => {
  const webp = await (await headshot()).resize({ width: 720, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  return new Response(new Uint8Array(webp), { headers: { 'Content-Type': 'image/webp' } });
};
