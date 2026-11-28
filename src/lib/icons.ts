// Raster icons drawn from public/favicon.svg at build time, for browsers that can't use the SVG
// (older ones ask for /favicon.ico; iPhones and iPads use /apple-touch-icon.png).
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const svg = () => readFile(path.join(process.cwd(), 'public/favicon.svg'));

export async function pngIcon(size: number, opts: { background?: string; padding?: number } = {}) {
  const { background, padding = 0 } = opts;
  const inner = size - padding * 2;
  const icon = await sharp(await svg(), { density: 384 }).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: icon, left: padding, top: padding }])
    .png()
    .toBuffer();
}

/** A .ico file holding PNG images (supported by every browser since IE Vista-era). */
export function ico(images: { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // colour planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}
