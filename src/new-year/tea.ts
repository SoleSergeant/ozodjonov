// The opening: the host pours three bowls back into the pot, then gives the guest the fourth, half full.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function pourTea(wish: Promise<{ wish: string; name: string } | null>, done: () => void) {
  const table = $('tea-table'), bowl = $('bowl'), step = $('tea-step'), drink = $<HTMLButtonElement>('drink');
  let run = true, level = 0, tilt = 0, ready = false, empty = false;
  const show = () => {
    bowl.style.setProperty('--level', String(Math.sqrt(Math.max(0, level))));
    bowl.style.setProperty('--tilt', String(tilt));
  };
  const tween = (ms: number, f: (t: number) => void) => new Promise<void>((end) => {
    const start = performance.now();
    const frame = (now: number) => {
      if (!run) return;
      const t = Math.min(1, (now - start) / ms);
      f(ease(t));
      if (t < 1) requestAnimationFrame(frame); else end();
    };
    requestAnimationFrame(frame);
  });

  const leave = () => {
    if (!run) return;
    run = false;
    removeEventListener('deviceorientation', tip);
    done();
  };
  const finish = async () => {
    if (empty) return;
    empty = true; ready = false; level = 0;
    table.classList.add('drunk');
    const w = await wish;
    $('bowl-wish').textContent = w ? w.wish : 'Yangi yilingiz muborak! May your table never be empty.';
    $('bowl-name').textContent = w ? w.name : 'Muhammadjon';
    step.textContent = w ? `${w.name} left this wish at the bottom. Now leave one for the next guest.` : 'There was a wish at the bottom. Now leave one for the next guest.';
    drink.textContent = 'Come to the cloth';
    drink.disabled = false;
    $('skip-tea').hidden = true;
    void tween(calm ? 1 : 500, (t) => { tilt *= 1 - t; show(); });
  };

  // Tilting the bowl, by hand or with the phone, empties it.
  let last = 0;
  const sip = (now: number) => {
    if (!run || empty) return;
    const dt = Math.min(50, now - (last || now));
    last = now;
    if (ready && tilt > 0.12) { level -= (tilt * dt) / 1100; if (level <= 0.02) { void finish(); return; } }
    show();
    requestAnimationFrame(sip);
  };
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

  drink.addEventListener('click', () => {
    if (empty) return leave();
    if (!ready) return;
    ready = false; drink.disabled = true;
    const start = level;
    void tween(calm ? 1 : 1300, (t) => { tilt = Math.sin(Math.min(1, t * 1.4) * (Math.PI / 2)); level = start * (1 - t); show(); }).then(finish);
  });
  $('skip-tea').addEventListener('click', leave);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });

  void (async () => {
    if (!calm) {
      await tween(500, () => {});
      for (const text of ['The first bowl goes back into the pot.', 'So does the second.', 'And the third.', '']) {
        if (text) step.textContent = text;
        table.classList.add('pouring');
        await tween(350, () => {});
        table.classList.add('flowing');
        await tween(text ? 650 : 1100, (t) => { level = t; show(); });
        table.classList.remove('flowing');
        await tween(200, () => {});
        if (!text) break;
        table.classList.add('back');
        await tween(520, (t) => { level = 1 - t; tilt = -t; show(); });
        table.classList.remove('back');
        await tween(260, (t) => { tilt = t - 1; show(); });
      }
      table.classList.remove('pouring');
    }
    level = 1; tilt = 0; ready = true; show();
    step.textContent = 'This one is yours. Pull the bowl towards you to drink.';
    drink.disabled = false;
    requestAnimationFrame(sip);
  })();
}
