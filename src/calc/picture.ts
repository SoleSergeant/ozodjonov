// Finds the maths in the text read from a picture of a question.
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Letter = { text: string; bbox: Box };

/** A line of letters with small raised ones turned into powers: 2x2 → 2x². */
export function raise(words: Letter[][]): string {
  const all = words.flat().filter((l) => /[0-9a-zA-Z]/.test(l.text));
  if (!all.length) return '';
  const full = all.map((l) => l.bbox).filter((b) => b.y1 - b.y0 > 0).sort((a, b) => b.y1 - b.y0 - (a.y1 - a.y0));
  const tall = full[Math.floor(full.length / 4)], height = tall.y1 - tall.y0;
  const bases = all.map((l) => l.bbox.y1).sort((a, b) => a - b), base = bases[Math.floor(bases.length * 0.6)];
  let before = false; // a power needs something to sit on
  return words.map((w) => w.map((l) => {
    const h = l.bbox.y1 - l.bbox.y0, up = /^[0-9]$/.test(l.text) && before && h < height * 0.85 && l.bbox.y1 < base - height * 0.25;
    if (/\S/.test(l.text)) before = /[0-9a-zA-Z)]/.test(l.text);
    return up ? '⁰¹²³⁴⁵⁶⁷⁸⁹'[+l.text] : l.text;
  }).join('')).join(' ').replace(/ (?=[⁰¹²³⁴⁵⁶⁷⁸⁹])/g, '');
}

const MATHS = /[0-9xXπ√()+\-−–—=×÷/^²³⁰¹⁴⁵⁶⁷⁸⁹!.*·]/;
const KEEP = /^(sin|cos|tan|log|ln|pi|sqrt|x|y|e)$/i;
function clean(line: string): string {
  let s = line.replace(/\[\s*\d+\s*\]\s*$/, '').replace(/^\s*(?:\(?[a-h]\)|\(?(?:i{1,3}|iv|v)\)|\d{1,2}[.)]|Q\d+)\s+/i, '').replace(/^\s*(\d{1,2})\s{1,}(?=[A-Z][a-z])/, '');
  s = s.replace(/[“”"'`’|]/g, '').replace(/[—–]/g, '−').replace(/(?<=\d|\s|^)[×✕](?=\s*\d)/g, '×').replace(/\bO(?=\b|\d)/g, '0').replace(/(?<=\d)[lI](?=\d|\b)/g, '1');
  // Drop the sentence round the maths: words of two letters or more that aren't maths.
  const bits = s.split(/\s+/).filter(Boolean).map((w) => {
    const letters = w.match(/[A-Za-z]+/g) ?? [];
    const ok = letters.every((l) => KEEP.test(l) || /^(?:x|X|sinx|cosx|tanx|lnx)$/.test(l));
    return ok && (MATHS.test(w) || KEEP.test(w)) ? w : '\n';
  });
  const runs = bits.join(' ').split('\n').map((r) => r.trim().replace(/[.,;:]+$/, '').trim()).filter(Boolean);
  const best = runs.sort((a, b) => score(b) - score(a))[0] ?? '';
  // A raised 2 is often read as * or a plain 2, and × as x.
  const algebra = /=|(?:^|[^\d\s])\s*x/i.test(best);
  return best.replace(/X/g, 'x').replace(/(?<=[x)])\s?[*"°](?=\s*(?:[+−\-=]|$))/g, '²')
    .replace(/(?<=\d)\s?x\s?(?=\d)(?![23](?![\d.]))/g, '×').replace(/(?<=\d)\s?x\s?(?=[23](?![\d.]))/g, algebra ? 'x' : '×')
    .replace(/x([2-9])(?![\d.])/g, (_, d) => `x${'⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]}`).replace(/^y\s*=\s*/i, '').replace(/\s*([+−\-=×÷/^()])\s*/g, '$1').replace(/-/g, '−').replace(/\s+/g, ' ').trim();
}
const score = (s: string) => (/[=]/.test(s) ? 3 : 0) + (/[+\-−×÷/]/.test(s) ? 2 : 0) + (/[x²³√]|sin|cos|tan|log|ln/i.test(s) ? 2 : 0) + Math.min(s.length, 20) / 20 - (/^[\d.]+$/.test(s) ? 2 : 0);

/** The likeliest pieces of maths in a picture, best first. */
export function findMaths(lines: string[]): string[] {
  const found = lines.map(clean).filter((s) => s.length > 1 && /\d|x/.test(s) && score(s) >= 2);
  return [...new Set(found)].sort((a, b) => score(b) - score(a)).slice(0, 4);
}
