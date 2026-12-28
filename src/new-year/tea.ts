// The opening: the host pours three bowls back into the pot, then gives the guest the fourth, half full.
import { liquid, type Tea } from './liquid';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;
const smooth = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const linear = (t: number) => t;
const FULL = 0.8; // half a bowl, as a sign of respect
// Where the end of the spout is in each picture of the pot, from its middle, in widths of the picture (scripts/new-year-art/pot.py).
const TIP = [0.358, 0.388, 0.412, 0.431, 0.444, 0.452, 0.454, 0.45];
const POT = 1.5; // width of the pot's picture, in bowls
type Pose = { x: number; y: number; turn: number; tip: number };

export function pourTea(wish: Promise<{ wish: string; name: string } | null>, done: () => void) {
  const table = $<HTMLElement>('tea-table'), bowl = $<HTMLElement>('bowl'), pot = $<HTMLElement>('pot'), step = $<HTMLElement>('tea-step'), drink = $<HTMLButtonElement>('drink');
  const streams = $<SVGSVGElement>('stream').querySelectorAll('path');
  const tea: Tea = { level: 0, slope: [0, 0], pour: 0, steam: 0, hit: [-0.12, -0.12] };
  let run = true, ready = false, empty = false, tilt = 0, back = 0, flow = 0, fall = 0; // tilt: towards the guest, back: towards the pot
  let speed = [0, 0], paint: Awaited<ReturnType<typeof liquid>> = null;
  void liquid($<HTMLCanvasElement>('liquid'), bowl.querySelector('img')!).then((f) => { paint = f; bowl.classList.toggle('flat', !f); });

  // The pot pours along its spout. On a narrow screen it comes in from above.
  const narrow = matchMedia('(max-width: 860px)').matches, turn = narrow ? 62 : 36, a = (turn * Math.PI) / 180;
  const over = (tip: number, away: number): Pose => {
    const reach = TIP[Math.round(tip)] * POT + 0.1 + away;
    return { x: tea.hit[0] / 2 - Math.cos(a) * reach, y: tea.hit[1] / 2 - Math.sin(a) * reach, turn, tip };
  };
  const gone: Pose = { x: -Math.cos(a) * 2.6, y: -Math.sin(a) * 2.6, turn: turn - 26, tip: 0 };
  let pose = gone;

  const tween = (ms: number, f: (t: number) => void, ease = smooth) => new Promise<void>((end) => {
    const start = performance.now();
    const frame = (now: number) => {
      if (!run) return;
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      f(ease(t));
      if (t < 1) requestAnimationFrame(frame); else end();
    };
    requestAnimationFrame(frame);
  });
  const move = (to: Pose, ms: number, ease = smooth) => {
    const from = pose;
    return tween(ms, (t) => { pose = Object.fromEntries((Object.keys(to) as (keyof Pose)[]).map((k) => [k, from[k] + (to[k] - from[k]) * t])) as Pose; }, ease);
  };

  // ---- one loop draws everything
  let last = 0;
  const draw = (now: number) => {
    if (!run) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000), s = now / 1000;
    last = now;
    if (ready && !empty && tilt > 0.12) { tea.level -= tilt * dt * 0.75; if (tea.level <= 0.02) void finish(); }
    // The tea keeps moving for a moment after the bowl stops.
    const want = [-back * Math.cos(a) * 0.5, tilt * 0.5 - back * Math.sin(a) * 0.5];
    for (const i of [0, 1] as const) {
      speed[i] += ((want[i] - tea.slope[i]) * 150 - speed[i] * (calm ? 24 : 7)) * dt;
      tea.slope[i] += speed[i] * dt;
    }
    tea.pour += (flow - tea.pour) * Math.min(1, dt * (flow ? 14 : 2.6));
    tea.steam += ((tea.level > 0.3 && !calm ? 1 : 0) - tea.steam) * Math.min(1, dt * 1.2);
    paint?.(tea, s);
    bowl.style.setProperty('--level', String(Math.sqrt(Math.max(0, tea.level / FULL))));
    bowl.style.transform = `perspective(900px) translate(${-back * 5}%, ${tilt * 7 - back * 5}%) rotateX(${(tilt - back * Math.sin(a)) * -26}deg) rotateY(${-back * Math.cos(a) * 26}deg)`;
    const bob = calm ? 0 : Math.sin(s * 2.1) * 0.006; // a hand is never quite still
    pot.style.transform = `translate(-50%, -50%) translate(calc(var(--size) * ${pose.x + bob}), calc(var(--size) * ${pose.y - bob})) rotate(${pose.turn}deg)`;
    pot.style.backgroundPositionY = `${(Math.round(pose.tip) / (TIP.length - 1)) * 100}%`;
    // The stream, from the spout to the tea: `fall` is how far its front has come, and its tail follows when the pouring stops.
    const reach = TIP[Math.round(pose.tip)] * POT, r = (pose.turn * Math.PI) / 180;
    const x = (pose.x + bob + Math.cos(r) * reach) * 100, y = (pose.y - bob + Math.sin(r) * reach) * 100, ex = tea.hit[0] * 50, ey = tea.hit[1] * 50;
    const shake = Math.sin(s * 31) * 0.35 + Math.sin(s * 19) * 0.3, mx = (x + ex) / 2 + shake + 1.4, my = (y + ey) / 2 - shake - 1.6;
    for (const p of streams) { p.setAttribute('d', `M${x} ${y}Q${mx} ${my} ${ex} ${ey}`); p.style.strokeDashoffset = String(1 - fall); p.style.opacity = fall ? '1' : '0'; }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);

  const leave = () => {
    if (!run) return;
    run = false;
    removeEventListener('deviceorientation', tip);
    removeEventListener('keydown', key);
    done();
  };
  const finish = async () => {
    if (empty) return;
    empty = true; ready = false; tea.level = 0;
    const w = await wish;
    step.textContent = w ? `${w.name} left you this wish. Leave one for the next guest.` : 'Now leave a wish for the next guest.';
    drink.textContent = 'Go to the cloth';
    drink.disabled = false;
    $<HTMLElement>('skip-tea').hidden = true;
    const from = tilt;
    void tween(calm ? 1 : 600, (t) => { tilt = from * (1 - t); }, out);
  };

  // Tilting the bowl, by hand or with the phone, empties it.
  let from: number | null = null;
  bowl.addEventListener('pointerdown', (e) => { if (ready) { from = e.clientY; bowl.setPointerCapture(e.pointerId); } });
  bowl.addEventListener('pointermove', (e) => { if (from !== null && ready) tilt = Math.max(0, Math.min(1, (e.clientY - from) / 130)); });
  const drop = () => { from = null; if (ready) tilt = 0; };
  bowl.addEventListener('pointerup', drop);
  bowl.addEventListener('pointercancel', drop);
  let level0: number | null = null;
  const tip = (e: DeviceOrientationEvent) => {
    if (e.beta === null || !ready || from !== null) return;
    level0 ??= e.beta;
    const lean = Math.abs(e.beta - level0);
    tilt = lean > 18 ? Math.min(1, (lean - 18) / 30) : 0;
  };
  addEventListener('deviceorientation', tip);
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
  addEventListener('keydown', key);

  drink.addEventListener('click', () => {
    if (empty) return leave();
    if (!ready) return;
    ready = false; drink.disabled = true;
    const start = tea.level;
    void tween(calm ? 1 : 1700, (t) => { tilt = Math.sin(Math.min(1, t * 1.5) * (Math.PI / 2)); tea.level = start * (1 - Math.max(0, t - 0.12) / 0.88); }, linear).then(finish);
  });
  $<HTMLElement>('skip-tea').addEventListener('click', leave);

  void (async () => {
    const pour = async (ms: number, to: number) => {
      await move(over(6, 0), 380);
      flow = 1;
      await tween(130, (t) => { fall = t; }, (t) => t * t);
      const start = tea.level;
      await tween(ms, (t) => { tea.level = start + (to - start) * t; }, linear);
      flow = 0;
      await Promise.all([move(over(1, 0.1), 340, out), tween(170, (t) => { fall = 1 - t; })]);
    };
    if (!calm) {
      await tween(350, () => {});
      await move(over(1, 0.1), 850, out);
      for (let i = 0; i < 3; i++) {
        await pour(520, 0.55);
        await Promise.all([
          tween(460, (t) => { back = t; }),
          tween(620, (t) => { tea.level = 0.55 * (1 - t); }, (t) => Math.max(0, (t - 0.25) / 0.75)),
        ]);
        void tween(420, (t) => { back = 1 - t; });
        await tween(170, () => {});
      }
      await tween(260, () => {});
      await pour(1500, FULL);
      void move(gone, 900, (t) => t * t * (2 - t));
    }
    void wish.then((w) => {
      $('bowl-wish').textContent = w ? w.wish : 'Choyingiz issiq, yo‘lingiz oq bo‘lsin.';
      $('bowl-name').textContent = w ? w.name : 'Muhammadjon';
    });
    tea.level = FULL; ready = true; table.classList.add('ready');
    step.textContent = 'This one is yours. Pull the bowl towards you.';
    drink.disabled = false;
  })();
}
