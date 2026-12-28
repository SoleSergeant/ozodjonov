// Draws the pictures on /new-year into src/new-year/art. Only needed after changing the drawings:
//   node scripts/new-year-art/render.cjs   (needs Playwright, which this project doesn't install)
// Most of them have since been replaced by photographs and 3D renders: see photos.py. Those are skipped here.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = path.join(__dirname, '../../src/new-year/art');

const code = `${read('draw.js')}\n${read('scenes.js')}
const make = (w, h, s, q, f, type = 'webp') => { const v = mk(w, h, s); c = v.getContext('2d'); sd = 11; f(); return v.toDataURL('image/' + type, q); };
const MID = { anor: 11, bodom: -2, kalampir: -2, oy: 0, shox: 0 }; // where each motif's middle is
const DARK = '#1d1514';
window.pictures = {
  'cloth.webp': () => make(1440, 900, 1.7, .76, scenes.suzani),
  // On a phone: only the edge of the table, where the chalk begins.
  'cloth-phone.webp': () => make(520, 400, 2.2, .78, () => { c.translate(-520, -380); scenes.suzani(); }),
  // The unsewn cloth, repeated under the table for as long as wishes keep coming.
  'chalk.webp': () => make(500, 500, 2, .72, () => {
    linen(500, 500, DARK);
    c.globalAlpha = .5; const veil = mk(500, 500, 2), page = c; c = veil.getContext('2d');
    for (const x of [60, 310, 560]) for (const y of [195, 445, -55]) { sd = 11; medallion(x, y, 118, 0); }
    page.drawImage(veil, 0, 0, 500, 500); c = page;
  }),
  'band.webp': () => make(120, 44, 2, .85, () => {
    linen(120, 44, M.red); c.fillStyle = M.blk; c.fillRect(0, 0, 120, 4); c.fillRect(0, 40, 120, 4);
    for (const y of [7, 37]) chain(P('M-4 ' + y + 'H124'), M.ivory, 2.6);
    for (const x of [30, 90]) at(x, 22, 0, .62, () => stitch(horn, M.ivory));
    for (const x of [0, 60, 120]) at(x, 22, 0, .42, () => motifs.gul(1));
  }),
  'ikat.webp': () => make(53, 92, 2, .85, () => { c.drawImage(ikat(53, 92, '#f4eee0', ['#c2185b', '#1c2f86', '#f0b429', '#127a6b'], .4, 4), 0, 0, 53, 92); }),
  'halo.webp': () => make(150, 150, 2, .85, () => { c.translate(75, 75); ring(16, 38, (i) => stitch(petal(34, 9), i % 2 ? M.yel : M.ivory, { a: 1.57 })); }),
  'table.webp': () => make(954, 900, 1.5, .76, () => { c.translate(-486, 0); scenes.piyola(); }),
  'bowl.webp': () => make(400, 400, 2, .85, scenes.bowl),
  'pot.webp': () => make(230, 160, 2, .85, () => { c.translate(108, 82); c.rotate(-.6); food.choynak(60); }),
  'needle.webp': () => make(90, 90, 2, .9, () => {
    c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 5; c.stroke(P('M8 12 78 82')); c.strokeStyle = '#efece4'; c.lineWidth = 4; c.stroke(P('M5 5 72 72'));
    c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke(P('M6 4 70 68')); c.strokeStyle = '#6b655c'; c.lineWidth = 1.6; c.stroke(P('M61 61 68 68'));
  }),
  'share.jpg': () => make(1200, 630, 1, .84, () => {
    c.scale(1.02, 1.02); c.translate(-40, -120); scenes.suzani();
    [['anor', 800, 215], ['manti', 925, 205], ['bodom', 865, 335], ['oy', 1010, 330], ['shox', 800, 455], ['kabob', 925, 470], ['anor', 1040, 470], ['oy', 810, 590], ['bodom', 930, 620], ['kalampir', 1040, 600]].forEach(([m, x, y]) => {
      const g = c.createRadialGradient(x, y, 20, x, y, 66); g.addColorStop(.6, DARK); g.addColorStop(1, 'rgba(29,21,20,0)'); c.fillStyle = g; c.fill(circ(x, y, 66));
      if (meals[m]) meal(m, x, y, 56); else at(x, y, 0, 1.2, () => motifs[m](x < 1030 ? 1 : 0));
    });
  }, 'jpeg'),
};
for (const m of Object.keys(MID)) for (const d of [1, 0]) window.pictures[m + (d ? '' : '-chalk') + '.webp'] = () => make(110, 110, 3, .85, () => { c.translate(55, 55 - MID[m]); motifs[m](d); });
for (const m of Object.keys(meals)) window.pictures[m + '.webp'] = () => make(110, 110, 3, .85, () => { c.translate(55, 54); meal(m); });
window.pictures['plate-chalk.webp'] = () => make(110, 110, 3, .85, () => { c.translate(55, 55); [50, 37].forEach((r) => chalk(circ(0, 0, r))); ring(12, 39, () => chalk(petal(9, 3.4), 1.1)); });`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.setContent('<body></body>');
  await page.addScriptTag({ content: code });
  fs.mkdirSync(out, { recursive: true });
  const replaced = /^(cloth|cloth-phone|chalk|ikat|table|bowl|pot|share|anor|bodom|kalampir|oy|shox|somsa|manti|kabob|lagmon|holva)\./;
  for (const name of await page.evaluate(() => Object.keys(pictures))) {
    if (replaced.test(name)) continue;
    const file = Buffer.from((await page.evaluate((n) => pictures[n](), name)).split(',')[1], 'base64');
    fs.writeFileSync(path.join(out, name), file);
    console.log(name, Math.round(file.length / 1024) + ' KB');
  }
  await browser.close();
})();
