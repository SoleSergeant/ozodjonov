// Sews a naqsh: rows of stitches from top to bottom, each as wide as the naqsh is there.
const load = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const ROW = 5; // pixels of the picture in one row of thread

export async function sew(slot: HTMLElement, src: string, colour: string, ms = 4200): Promise<void> {
  const canvas = slot.querySelector('canvas')!, needle = slot.querySelector<HTMLElement>('.needle')!, thread = slot.querySelector('path')!;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = await load(src);
  const w = (canvas.width = img.naturalWidth), h = (canvas.height = img.naturalHeight);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { x.drawImage(img, 0, 0); return; }
  x.drawImage(img, 0, 0);
  const { data } = x.getImageData(0, 0, w, h);
  x.clearRect(0, 0, w, h);
  const rows: { y: number; a: number; b: number }[] = [];
  for (let y = 0; y < h; y += ROW) {
    let a = w, b = -1;
    for (let r = y; r < Math.min(h, y + ROW); r++) for (let i = 0; i < w; i++) if (data[(r * w + i) * 4 + 3] > 40) { a = Math.min(a, i); b = Math.max(b, i + 1); }
    if (b > a) rows.push({ y, a, b });
  }
  thread.style.stroke = colour;
  slot.classList.add('sewing');
  let drawn = 0;
  await new Promise<void>((end) => {
    const start = performance.now();
    const frame = (now: number) => {
      const at = Math.min(rows.length, ((now - start) / ms) * rows.length);
      for (; drawn < Math.floor(at); drawn++) { const r = rows[drawn]; x.drawImage(img, 0, r.y, w, ROW, 0, r.y, w, ROW); }
      if (at >= rows.length) { slot.classList.remove('sewing'); end(); return; }
      const r = rows[drawn], part = at - drawn, right = drawn % 2 === 0;
      const width = (r.b - r.a) * part, left = right ? r.a : r.b - width;
      if (width > 0.5) x.drawImage(img, left, r.y, width, ROW, left, r.y, width, ROW);
      // The needle dips into the cloth at both ends of a row.
      const tip = right ? r.a + width : r.b - width, dip = Math.sin(part * Math.PI) * 10;
      const nx = ((tip + dip) / w) * 100, ny = ((r.y + dip) / h) * 100;
      needle.style.left = `${nx}%`; needle.style.top = `${ny}%`;
      const px = ((right ? r.a : r.b) / w) * 100, py = (r.y / h) * 100, ex = nx + 42, ey = ny + 42;
      thread.setAttribute('d', `M${px} ${py}C${px + 26} ${py - 16} ${ex + 24} ${ey - 34} ${ex} ${ey}`);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/** Sets a plate down: it comes in from above the table, lands, and settles. */
export async function serve(slot: HTMLElement, src: string): Promise<void> {
  const canvas = slot.querySelector('canvas')!, img = await load(src);
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  slot.classList.add('serving');
  const shadow = (y: number, blur: number, a: number) => `drop-shadow(0 ${y}px ${blur}px rgb(0 0 0 / ${a}))`;
  await canvas.animate([
    { transform: 'translate(70%, -45%) rotate(50deg) scale(1.7)', opacity: 0, filter: shadow(60, 30, 0.5), easing: 'cubic-bezier(.2, .7, .3, 1)' },
    { transform: 'translate(0, -6%) rotate(4deg) scale(1.22)', opacity: 1, filter: shadow(34, 20, 0.5), offset: 0.62, easing: 'cubic-bezier(.5, 0, .8, .6)' },
    { transform: 'scale(.97)', filter: shadow(1, 2, 0.4), offset: 0.86, easing: 'ease-out' },
    { transform: 'none', opacity: 1, filter: shadow(0, 0, 0) },
  ], 1700).finished;
  slot.classList.remove('serving');
}
