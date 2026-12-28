// Sews a naqsh stitch by stitch: one colour of thread at a time, the pale outlines last, as an embroiderer would.
const load = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const CELL = 11; // pixels of the picture under one stitch
type Stitch = { x: number; y: number; thread: number; band: number; colour: string };

/** Finds the stitches in the picture and puts them in the order they are sewn. */
function plan(data: Uint8ClampedArray, w: number, h: number): Stitch[] {
  const all: Stitch[] = [], many = [0, 0, 0, 0, 0];
  for (let y = CELL / 2; y < h; y += CELL) for (let x = CELL / 2; x < w; x += CELL) {
    // A thin line may only touch the corner of a stitch.
    const i = [[0, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]].map(([p, q]) => (Math.floor(y + q) * w + Math.floor(x + p)) * 4).find((k) => data[k + 3] > 90);
    if (i === undefined) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const thread = r > 150 && b > 110 ? 4 : b > r ? 2 : g > r * 0.9 ? 3 : g > r * 0.52 ? 1 : 0; // ivory, teal, green, yellow, red
    many[thread]++;
    all.push({ x, y, thread, band: Math.floor(y / (CELL * 3)), colour: `rgb(${r} ${g} ${b})` });
  }
  const turn = (t: number) => (t === 4 ? 1 : -many[t]);
  return all.sort((p, q) => turn(p.thread) - turn(q.thread) || p.band - q.band || (p.band % 2 ? q.x - p.x : p.x - q.x) || p.y - q.y);
}

export async function sew(slot: HTMLElement, src: string, colour: string, ms = 5200): Promise<void> {
  const canvas = slot.querySelector('canvas')!, needle = slot.querySelector<HTMLElement>('.needle')!, thread = slot.querySelector('path')!, outline = slot.querySelector<HTMLElement>('.outline')!;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = await load(src);
  const w = (canvas.width = img.naturalWidth), h = (canvas.height = img.naturalHeight);
  x.drawImage(img, 0, 0);
  if (still()) return;
  const stitches = plan(x.getImageData(0, 0, w, h).data, w, h);
  x.clearRect(0, 0, w, h);
  if (!stitches.length) { x.drawImage(img, 0, 0); return; }
  thread.style.stroke = colour;
  slot.classList.add('sewing');

  const put = (s: Stitch) => {
    x.save();
    x.beginPath();
    x.ellipse(s.x, s.y, CELL * 1.35, CELL * 0.85, s.band % 2 ? 0.6 : -0.6, 0, 7);
    x.clip();
    x.drawImage(img, 0, 0);
    x.restore();
  };
  // The thread is a string of points that drag behind the needle. All in hundredths of the slot.
  const rope = Array.from({ length: 16 }, () => ({ x: 62, y: 62, px: 62, py: 62 }));
  const long = Math.max(1, Math.round(stitches.length / 26)); // stitches between two dips of the needle
  let sewn = 0, tx = 62, ty = 62, before = 0;
  await new Promise<void>((end) => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / ms), dt = Math.min(2, (now - (before || now)) / 16.7);
      before = now;
      const at = (t < 0.5 ? 2 * t * t * 0.9 + t * 0.1 : 1 - (2 * (1 - t) ** 2 * 0.9 + (1 - t) * 0.1)) * stitches.length; // sets off and finishes gently
      while (sewn < Math.floor(at)) put(stitches[sewn++]);
      const s = stitches[Math.min(sewn, stitches.length - 1)], sx = (s.x / w) * 100, sy = (s.y / h) * 100;
      const follow = 1 - 0.72 ** dt;
      tx += (sx - tx) * follow; ty += (sy - ty) * follow;
      const phase = ((at / long) % 1) * Math.PI * 2, dive = Math.max(0, Math.sin(phase)) * 13, lift = Math.max(0, -Math.sin(phase)); // under the cloth, then up again
      const lean = Math.sin(phase + 0.8) * 9 + (sx - tx) * 0.5;
      needle.style.transform = `translate(${tx / 0.6 + (dive - 13 * 0.2) - lift * 7}%, ${ty / 0.6 + (dive * -1 + 13 * 0.2) * -1 - lift * 7}%) rotate(${lean}deg) scale(${1 + lift * 0.06})`;
      needle.style.clipPath = `polygon(${11 + dive * 2}% 0, 100% 0, 100% 100%, 0 100%, 0 ${11 + dive * 2}%)`;
      needle.style.filter = `drop-shadow(${2 + lift * 7}px ${3 + lift * 9}px ${2 + lift * 4}px rgb(0 0 0 / .5))`;
      outline.style.opacity = String(1 - t);
      const turn = (lean * Math.PI) / 180, reach = 39 * (1 + lift * 0.06), ex = tx + (Math.cos(turn) - Math.sin(turn)) * reach + dive * 0.6 - lift * 4, ey = ty + (Math.sin(turn) + Math.cos(turn)) * reach + dive * 0.6 - lift * 4;
      for (const p of rope) {
        const vx = (p.x - p.px) * 0.9, vy = (p.y - p.py) * 0.9;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + 0.05 * dt;
      }
      const a = rope[0], z = rope.at(-1)!, part = (Math.hypot(ex - sx, ey - sy) * (1.12 + lift * 0.12)) / (rope.length - 1);
      for (let k = 0; k < 10; k++) {
        a.x = sx; a.y = sy; z.x = ex; z.y = ey;
        for (let i = 1; i < rope.length; i++) {
          const p = rope[i - 1], q = rope[i], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, fix = ((d - part) / d) * 0.5;
          p.x += dx * fix; p.y += dy * fix; q.x -= dx * fix; q.y -= dy * fix;
        }
      }
      a.x = sx; a.y = sy; z.x = ex; z.y = ey;
      let d = `M${sx.toFixed(1)} ${sy.toFixed(1)}`;
      for (let i = 1; i < rope.length - 1; i++) d += `Q${rope[i].x.toFixed(1)} ${rope[i].y.toFixed(1)} ${((rope[i].x + rope[i + 1].x) / 2).toFixed(1)} ${((rope[i].y + rope[i + 1].y) / 2).toFixed(1)}`;
      thread.setAttribute('d', `${d}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
      thread.style.stroke = s.colour;
      if (t < 1) { requestAnimationFrame(frame); return; }
      x.clearRect(0, 0, w, h); x.drawImage(img, 0, 0); // whatever fell between two stitches
      end();
    };
    requestAnimationFrame(frame);
  });
  // The thread is pulled through, and the needle leaves.
  await Promise.all([
    needle.animate([{}, { opacity: 0, translate: '34px 26px' }], { duration: 320, easing: 'cubic-bezier(.23, 1, .32, 1)' }).finished,
    thread.animate([{ opacity: 1 }, { opacity: 0 }], 220).finished,
    canvas.animate([{ transform: 'scale(1)' }, { transform: 'scale(.965)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.77, 0, .175, 1)' }).finished,
  ]);
  slot.classList.remove('sewing');
  needle.removeAttribute('style'); outline.removeAttribute('style');
}

/** Sets a plate down: it comes in over the table, touches with one edge, rocks, and settles. */
export async function serve(slot: HTMLElement, src: string): Promise<void> {
  const canvas = slot.querySelector('canvas')!, img = await load(src);
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  if (still()) return;
  slot.classList.add('serving');
  const shadow = (x: number, y: number, blur: number, a: number) => `drop-shadow(${x}px ${y}px ${blur}px rgb(0 0 0 / ${a}))`;
  const tilt = (move: string, x: number, y: number, turn: number, size: number) => `perspective(600px) translate(${move}) rotateX(${x}deg) rotateY(${y}deg) rotate(${turn}deg) scale(${size})`;
  await canvas.animate([
    { transform: tilt('85%, -60%', 14, -16, 46, 1.6), opacity: 0, filter: shadow(50, 70, 30, 0.35), easing: 'cubic-bezier(.23, 1, .32, 1)' },
    { opacity: 1, offset: 0.12 },
    { transform: tilt('0%, -5%', 9, -7, 6, 1.18), filter: shadow(20, 30, 18, 0.45), offset: 0.55, easing: 'cubic-bezier(.77, 0, .175, 1)' },
    { transform: tilt('0%, 0%', -5, 5, 2, 1), filter: shadow(3, 4, 4, 0.5), offset: 0.74, easing: 'ease-in-out' },
    { transform: tilt('0%, 0%', 2.4, -2.4, 0.6, 1), filter: shadow(2, 2, 3, 0.4), offset: 0.86, easing: 'ease-in-out' },
    { transform: tilt('0%, 0%', 0, 0, 0, 1), opacity: 1, filter: shadow(0, 0, 0, 0) },
  ], 1900).finished;
  slot.classList.remove('serving');
}
