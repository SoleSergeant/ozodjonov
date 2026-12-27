import type { APIRoute } from 'astro';
import { pngIcon } from '../lib/icons';

// iOS shows the icon on a square tile and doesn't do transparency, so it sits on the icon's own white.
export const GET: APIRoute = async () =>
  new Response(new Uint8Array(await pngIcon(180, { background: '#ffffff', padding: 22 })), {
    headers: { 'Content-Type': 'image/png' },
  });
