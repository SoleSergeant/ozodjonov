// The photo from Site settings, cropped to head and shoulders. Used on the pages
// (pages/headshot.webp.ts) and in the link previews (lib/og.ts).
import sharp from 'sharp';
import path from 'node:path';
import { site } from '../data/site.js';

// The part of the photo to show, as fractions of its width and height.
// shortcut: tuned to the current photo; adjust if the photo changes.
const CROP = { left: 0.327, top: 0.015, width: 0.331, height: 0.57 };

export async function headshot() {
  // Turned upright first, so the fractions are of the photo as it is seen.
  const { data, info } = await sharp(path.join(process.cwd(), 'public', site.photo)).rotate().toBuffer({ resolveWithObject: true });
  return sharp(data).extract({
    left: Math.round(info.width * CROP.left),
    top: Math.round(info.height * CROP.top),
    width: Math.round(info.width * CROP.width),
    height: Math.round(info.height * CROP.height),
  });
}
