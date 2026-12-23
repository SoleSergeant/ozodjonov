import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { json } from '../../../../lib/server';
import { guardApi, loadPhoto, MAX_BYTES, PHOTO_ID, removePhoto, savePhoto, usage } from '../../../../lib/island';

export const prerender = false;

const failed = () => json({ error: 'Couldn’t reach the database. Try again in a moment.' }, 502);
const missing = () => json({ error: 'Not found.' }, 404);
// Upstash accepts requests up to 1 MB, so a stored photo has to stay under that.
const MAX_PHOTO = 900_000;

/** GET /api/island/photo/<id>  ->  the picture.  /photo/usage  ->  how much space is used. */
export const GET: APIRoute = async ({ params, request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  try {
    if (params.id === 'usage') return json({ usage: await usage() });
    if (!PHOTO_ID.test(params.id ?? '')) return missing();
    const image = await loadPhoto(params.id!);
    if (!image) return missing();
    return new Response(Buffer.from(image, 'base64'), {
      // Only the owner's own browser may keep a copy; a photo never changes once saved.
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Robots-Tag': 'noindex' },
    });
  } catch {
    return failed();
  }
};

/** POST /api/island/photo/new  (a JPEG)  ->  { id } */
export const POST: APIRoute = async ({ params, request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  if (params.id !== 'new') return missing();
  if (request.headers.get('content-type') !== 'image/jpeg') return json({ error: 'Send a JPEG.' }, 400);
  const bytes = Buffer.from(await request.arrayBuffer());
  let image = '';
  try {
    // Re-encoding also drops anything hidden in the file, such as where it was taken.
    for (const quality of [78, 60, 40]) {
      image = (await sharp(bytes, { limitInputPixels: 20_000_000 })
        .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality }).toBuffer()).toString('base64');
      if (image.length <= MAX_PHOTO) break;
    }
  } catch {
    return json({ error: 'That picture could not be opened.' }, 400);
  }
  if (image.length > MAX_PHOTO) return json({ error: 'That picture is too big.' }, 413);
  try {
    const used = await usage();
    if (used.bytes + image.length > MAX_BYTES || used.files >= used.maxFiles) return json({ error: 'The photo space is full.' }, 507);
    return json({ id: await savePhoto(image) }, 201);
  } catch {
    return failed();
  }
};

/** DELETE /api/island/photo/<id> */
export const DELETE: APIRoute = async ({ params, request, url, clientAddress }) => {
  const blocked = await guardApi(request, url, clientAddress);
  if (blocked) return blocked;
  if (!PHOTO_ID.test(params.id ?? '')) return missing();
  try {
    await removePhoto(params.id!);
    return json({ deleted: true });
  } catch {
    return failed();
  }
};
