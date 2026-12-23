// Copies the text reader (Tesseract) and its languages into public/ocr, so payment screenshots
// are read in the browser without asking any other website.
import { copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const to = new URL('public/ocr/', root);
await mkdir(to, { recursive: true });
const copy = (from, name) => copyFile(new URL(`node_modules/${from}/${name}`, root), new URL(name, to));
await Promise.all([
  copy('tesseract.js/dist', 'worker.min.js'),
  ...['', '-simd', '-relaxedsimd'].map((kind) => copy('tesseract.js-core', `tesseract-core${kind}-lstm.wasm.js`)),
  ...['eng', 'rus', 'uzb', 'uzb_cyrl'].map((l) => copy(`@tesseract.js-data/${l}/4.0.0_best_int`, `${l}.traineddata.gz`)),
]);
