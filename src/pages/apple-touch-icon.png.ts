import type { APIRoute } from 'astro';
import { pngIcon } from '../lib/icons';

// iOS shows the icon on a square tile and doesn't do transparency, so it sits on script paper.
export const GET: APIRoute = async () =>
  new Response(new Uint8Array(await pngIcon(180, { background: '#f7f5ef', padding: 22 })), {
    headers: { 'Content-Type': 'image/png' },
  });
