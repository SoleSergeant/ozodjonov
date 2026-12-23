// Reads the text of a payment screenshot inside the browser. The picture never leaves this device.
let worker: Promise<import('tesseract.js').Worker> | undefined;

function start(base: string) {
  return (worker ??= (async () => {
    const { createWorker } = await import('tesseract.js');
    const w = await createWorker(['uzb', 'uzb_cyrl', 'rus', 'eng'], 1, {
      workerPath: `${base}/ocr/worker.min.js`, corePath: `${base}/ocr`, langPath: `${base}/ocr`, workerBlobURL: false, gzip: true,
    });
    await w.setParameters({ tessedit_pageseg_mode: '6' as never, preserve_interword_spaces: '1' }); // one block of lines
    return w;
  })().catch((e) => { worker = undefined; throw e; }));
}

/** Grey, dark on light, and large enough for small text to be read. */
async function prepare(file: Blob) {
  const image = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 1500 / image.width), Math.sqrt(12e6 / (image.width * image.height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const p = data.data;
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += p[i] = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
  const dark = sum / (p.length / 4) < 115;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = dark ? 255 - p[i] : p[i];
  ctx.putImageData(data, 0, 0);
  return canvas;
}

export async function textOf(file: Blob, base = ''): Promise<string> {
  const [w, canvas] = await Promise.all([start(base), prepare(file)]);
  return (await w.recognize(canvas)).data.text;
}
