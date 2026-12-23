import type { APIRoute } from 'astro';
import { pngIcon } from '../lib/icons';

// The private app's icon when it's added to a phone's home screen (public/app.webmanifest).
export const getStaticPaths = () => ['192', '512'].map((size) => ({ params: { size } }));
export const GET: APIRoute = async ({ params }) =>
  new Response(new Uint8Array(await pngIcon(Number(params.size), { background: '#ffffff', padding: Math.round(Number(params.size) * 0.2) })), {
    headers: { 'Content-Type': 'image/png' },
  });
