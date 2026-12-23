// Turns a typed line such as "25000 taxi" into a payment.
import { addDays, type Category, type Currency, type Kind, type Pay } from './types.ts';

export type Line = { amount: number; cur: Currency; kind: Kind; cat: string; shop: string; pay: Pay; date: string };
type Context = { today: string; categories: Category[]; pay: Pay; shops: Map<string, string> };

export const fold = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[‘’ʻʼ`´]/g, "'").trim();

const OTHER_NAMES: Record<string, string> = {
  cafe: 'cafe', café: 'cafe', coffee: 'cafe', lunch: 'cafe', kafe: 'cafe', tushlik: 'cafe',
  groceries: 'food', market: 'food', bozor: 'food', ovqat: 'food', taksi: 'taxi', такси: 'taxi', bus: 'taxi',
  books: 'study', book: 'study', kitob: 'study', internet: 'phone', telefon: 'phone', pharmacy: 'health', dorixona: 'health',
  clothes: 'shopping', kiyim: 'shopping', cinema: 'fun', kino: 'fun', rent: 'home',
};

/** "25 000", "25k", "1.2m", "25,000.00", "12.50" -> smallest units, or null. */
export function amountOf(text: string): number | null {
  const m = /^([\d.,\s\u00a0]+)\s*(k|m|ming|mln)?$/i.exec(text.trim());
  if (!m) return null;
  let n = m[1].replace(/[\s\u00a0]/g, '');
  // The last . or , is a decimal point only when one or two digits follow it (or a k/m does).
  const cut = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','));
  const tail = cut < 0 ? 0 : n.length - cut - 1;
  const decimal = cut >= 0 && ((tail > 0 && tail < 3) || (!!m[2] && tail > 0 && n.replace(/\d/g, '').length === 1));
  n = decimal ? `${n.slice(0, cut).replace(/[.,]/g, '')}.${n.slice(cut + 1)}` : n.replace(/[.,]/g, '');
  if (!/^\d*\.?\d+$/.test(n)) return null;
  const unit = m[2]?.toLowerCase();
  const value = Math.round(Number(n) * (unit === 'k' || unit === 'ming' ? 1e3 : unit ? 1e6 : 1) * 100);
  return Number.isSafeInteger(value) && value > 0 && value < 1e14 ? value : null;
}

const NUMBER = /(^|\s)(\+)?\s*(\$)?\s*(\d{1,3}(?:[ \u00a0]\d{3})+(?!\d)(?:[.,]\d{1,2})?|\d[\d.,]*)\s*(ming|mln|k|m)?(?=\s|$|\$|so|сум|сўм|usd|uzs)\s*(so['‘’ʻʼ`]?m|sum|сум|сўм|uzs|usd|\$|dollars?)?(?=\s|$)/i;

export function parseLine(text: string, ctx: Context): Line | null {
  const m = NUMBER.exec(text);
  if (!m) return null;
  const amount = amountOf(m[4] + (m[5] ?? ''));
  if (!amount) return null;
  const line: Line = {
    amount, kind: m[2] ? 'received' : 'spent', pay: ctx.pay, date: ctx.today, cat: '', shop: '',
    cur: m[3] || /^(usd|\$|dollar)/i.test(m[6] ?? '') ? 'USD' : 'UZS',
  };
  const rest: string[] = [];
  const words = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.split(/\s+/).filter(Boolean);
  for (const word of words) {
    const w = fold(word);
    if (w === 'card' || w === 'cash') line.pay = w;
    else if (w === 'karta') line.pay = 'card';
    else if (w === 'naqd') line.pay = 'cash';
    else if (w === 'yesterday' || w === 'kecha') line.date = addDays(ctx.today, -1);
    else if (w === 'today' || w === 'bugun') line.date = ctx.today;
    else if (w === 'received') line.kind = 'received';
    else rest.push(word);
  }
  const all = fold(rest.join(' '));
  // A shop used before keeps its category, even when its name contains a category ("Bahor market").
  const known = ctx.shops.get(all);
  const named = (w: string) => ctx.categories.find((c) => !c.hidden && fold(c.name) === w)?.id
    ?? ctx.categories.find((c) => !c.hidden && c.id === OTHER_NAMES[w])?.id;
  if (line.kind === 'received') {
    line.cat = 'income';
    line.shop = rest.join(' ');
  } else if (known && !named(all)) {
    line.cat = known;
    line.shop = rest.join(' ');
  } else {
    const whole = named(all);
    const at = whole ? -1 : rest.findIndex((w) => ctx.categories.some((c) => !c.hidden && fold(c.name) === fold(w)));
    line.cat = whole ?? (at >= 0 ? named(fold(rest[at]))! : rest.map((w) => named(fold(w))).find(Boolean) ?? 'other');
    line.shop = whole ? '' : rest.filter((_, i) => i !== at).join(' ');
    if (whole && OTHER_NAMES[all] && !ctx.categories.some((c) => fold(c.name) === all)) line.shop = rest.join(' ');
  }
  if (line.shop) line.shop = line.shop[0].toUpperCase() + line.shop.slice(1);
  return line;
}
