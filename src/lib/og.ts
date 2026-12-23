// Link preview cards (1200x630), drawn at build time in the site's light look: the logo, a big
// title, a line or two, the address, and on the right the photo or a few posters.
// Text is set in Onest from src/assets/fonts, so it looks the same on Vercel as locally.
import sharp from 'sharp';
import path from 'node:path';
import { site } from '../data/site.js';

const FONTS = path.join(process.cwd(), 'src/assets/fonts');
const FG = '#12141c', DIM = '#5d6272', ACCENT = '#3346e8';
const PAD = 72;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export type Line = { text: string; size: number; bold?: boolean; color?: 'dim' | 'accent'; gap?: number };

const setText = ({ text, size, bold, color }: Line, width: number) =>
  sharp({
    text: {
      // Big bold text is set a little tighter, as on the site (letter_spacing is in 1/1024 pt).
      text: `<span foreground="${color === 'accent' ? ACCENT : color === 'dim' ? DIM : FG}" line_height="${bold ? 0.86 : 1.1}" letter_spacing="${bold ? Math.round(size * -0.035 * 1024) : 0}">${esc(text)}</span>`,
      font: `Onest Card ${bold ? 'Bold ' : ''}${size}`,
      fontfile: path.join(FONTS, bold ? 'Onest-Bold.ttf' : 'Onest-Regular.ttf'),
      width,
      dpi: 72,
      rgba: true,
      wrap: 'word',
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });

const box = (w: number, h: number, r: number, fill: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" fill="${fill}"/></svg>`);

const rounded = (img: sharp.Sharp, w: number, h: number, r: number) =>
  img.resize(w, h, { fit: 'cover' }).composite([{ input: box(w, h, r, '#fff'), blend: 'dest-in' }]).png().toBuffer();

/** The headshot, cropped to the same framing as components/Headshot.astro. */
async function photo(w: number, h: number) {
  const file = path.join(process.cwd(), 'public', site.photo);
  const zoom = 1.45, W = Math.round(w * zoom), H = Math.round(h * zoom);
  const big = await sharp(file).rotate().resize(W, H, { fit: 'cover' }).toBuffer();
  const crop = await sharp(big).extract({ left: Math.round((W - w) * 0.51), top: Math.round((H - h) * 0.42), width: w, height: h }).toBuffer();
  return rounded(sharp(crop), w, h, 40);
}

const download = async (url: string) => {
  // Posters uploaded in the admin are files of this site.
  if (url.startsWith('/')) return path.join(process.cwd(), 'public', url);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};

export async function card(opts: { lines: Line[]; address: string; photo?: boolean; posters?: string[] }) {
  const layers: sharp.OverlayOptions[] = [];
  let width = 1200 - PAD * 2;

  if (opts.photo && site.photo) {
    layers.push({ input: await photo(378, 434), left: 1200 - PAD - 378, top: 98 });
    width = 630;
  } else if (opts.posters?.length) {
    // Four posters in a white box. If they can't be fetched, the card is just the words.
    try {
      const files = await Promise.all(opts.posters.slice(0, 4).map(download));
      const w = 182, h = 222, gap = 14, edge = 20;
      const imgs = await Promise.all(files.map((f) => rounded(sharp(f), w, h, 18)));
      const W = w * 2 + gap + edge * 2, H = h * 2 + gap + edge * 2, left = 1200 - PAD - W, top = Math.round((630 - H) / 2);
      layers.push({ input: box(W, H, 38, '#fff'), left, top });
      imgs.forEach((input, i) => layers.push({ input, left: left + edge + (i % 2) * (w + gap), top: top + edge + (i >> 1) * (h + gap) }));
      width = 580;
    } catch (err) {
      console.warn(`[og] posters left out of a link preview: ${(err as Error).message}`);
    }
  }

  // The words, centred between the logo and the address.
  const set = await Promise.all(opts.lines.map((line) => setText(line, width)));
  // Text is cut off at its lowest letter, so a title without a g or y comes out shorter. Measuring
  // it again with a j on the end tells how much, and keeps the space under every title the same.
  const under = await Promise.all(opts.lines.map(async (line, i) => {
    if (!line.bold) return 0;
    const extra = (await setText({ ...line, text: `${line.text}j` }, width)).info.height - set[i].info.height;
    return extra > 0 && extra < line.size * 0.4 ? extra : 0;
  }));
  const total = set.reduce((sum, { info }, i) => sum + info.height + under[i] + (i ? (opts.lines[i].gap ?? 0) : 0), 0);
  let y = Math.max(132, Math.round(322 - total / 2));
  set.forEach(({ data, info }, i) => {
    if (i) y += opts.lines[i].gap ?? 0;
    layers.push({ input: data, left: PAD, top: y });
    y += info.height + under[i];
  });

  const logo = await sharp(path.join(process.cwd(), 'public/logo.svg'), { density: 144 }).resize({ height: 46 }).png().toBuffer();
  layers.push({ input: logo, left: PAD - 4, top: 60 });
  const address = await setText({ text: opts.address, size: 27, color: 'accent' }, 620);
  layers.push({ input: address.data, left: PAD, top: 570 - address.info.height });

  return sharp(box(1200, 630, 0, '#f4f5f8')).composite(layers).png({ compressionLevel: 9 }).toBuffer();
}
