// Totals and comparisons. Every function takes the live entries and works in one currency.
import { fold } from './parse.ts';
import { addDays, addMonths, daysIn, dayOf, toDate, type Currency, type Entry, type Kind, type Repeat } from './types.ts';

const of = (entries: Entry[], cur: Currency, kind: Kind = 'spent') => entries.filter((e) => !e.deleted && e.cur === cur && e.kind === kind);
const sum = (entries: Entry[]) => entries.reduce((n, e) => n + e.amount, 0);

/** Everything in a period: "2026-12-23", "2026-12" or "2026". */
export const total = (entries: Entry[], cur: Currency, period: string, kind: Kind = 'spent') =>
  sum(of(entries, cur, kind).filter((e) => e.date.startsWith(period)));

/** The running total for each day of a month, up to and including `last`. */
export function running(entries: Entry[], cur: Currency, month: string, last = daysIn(month)): number[] {
  const days = Array<number>(last).fill(0);
  for (const e of of(entries, cur)) {
    const d = Number(e.date.slice(8));
    if (e.date.startsWith(month) && d <= last) days[d - 1] += e.amount;
  }
  let n = 0;
  return days.map((d) => (n += d));
}

/**
 * This month against the last one on the same day; a finished month against the whole one before.
 * Null when there is nothing earlier to compare with.
 */
export function compare(entries: Entry[], cur: Currency, month: string, today: string): number | null {
  const before = addMonths(month, -1);
  if (!of(entries, cur).some((e) => e.date.startsWith(before))) return null;
  const day = today.startsWith(month) ? Number(today.slice(8)) : 31;
  const then = running(entries, cur, before, Math.min(day, daysIn(before))).at(-1) ?? 0;
  return total(entries, cur, month) - then;
}

export type Share = { id: string; amount: number; count: number; part: number };
function group(entries: Entry[], key: (e: Entry) => string): Share[] {
  const all = sum(entries);
  const map = new Map<string, Share>();
  for (const e of entries) {
    const row = map.get(key(e)) ?? { id: key(e), amount: 0, count: 0, part: 0 };
    row.amount += e.amount;
    row.count++;
    map.set(row.id, row);
  }
  return [...map.values()].map((r) => ({ ...r, part: all ? r.amount / all : 0 })).sort((a, b) => b.amount - a.amount);
}

export const byCategory = (entries: Entry[], cur: Currency, period: string) =>
  group(of(entries, cur).filter((e) => e.date.startsWith(period)), (e) => e.cat);

/** The places inside one category, whatever way their names were typed. */
export function byShop(entries: Entry[], cur: Currency, period: string, cat: string): Share[] {
  const list = of(entries, cur).filter((e) => e.date.startsWith(period) && e.cat === cat);
  const names = new Map(list.map((e) => [fold(e.shop), e.shop]));
  return group(list, (e) => fold(e.shop)).map((r) => ({ ...r, id: names.get(r.id) ?? r.id }));
}

export const byMonth = (entries: Entry[], cur: Currency, last: string, count: number) =>
  Array.from({ length: count }, (_, i) => addMonths(last, i - count + 1)).map((month) => ({ month, amount: total(entries, cur, month) }));

/** 1–7, 8–14, 15–21, 22–28 and what's left of the month. */
export function byWeek(entries: Entry[], cur: Currency, month: string, cat: string) {
  const list = of(entries, cur).filter((e) => e.date.startsWith(month) && e.cat === cat);
  const end = daysIn(month);
  return [1, 8, 15, 22, 29].filter((d) => d <= end).map((from) => {
    const to = Math.min(from + 6, end);
    return { from, to, amount: sum(list.filter((e) => Number(e.date.slice(8)) >= from && Number(e.date.slice(8)) <= to)) };
  });
}

/** Newest first, grouped by day. */
export function byDay(entries: Entry[]) {
  const days = new Map<string, Entry[]>();
  const sorted = entries.filter((e) => !e.deleted).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time) || b.updated - a.updated);
  for (const e of sorted) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return [...days].map(([date, list]) => ({ date, list }));
}

/** Each shop's latest category, by folded name. */
export function shopCategories(entries: Entry[]) {
  const map = new Map<string, string>();
  for (const e of [...entries].sort((a, b) => a.updated - b.updated)) if (!e.deleted && e.shop && e.kind === 'spent') map.set(fold(e.shop), e.cat);
  return map;
}

/** The same amount, category and shop within ten minutes. */
export const looksRepeated = (entries: Entry[], e: Pick<Entry, 'amount' | 'cur' | 'shop' | 'cat' | 'date' | 'time' | 'id'>) => {
  const at = (x: { date: string; time: string }) => +new Date(`${x.date}T${x.time}:00`);
  return entries.some((x) => !x.deleted && x.id !== e.id && x.amount === e.amount && x.cur === e.cur && x.cat === e.cat && fold(x.shop) === fold(e.shop) && Math.abs(at(x) - at(e)) <= 600_000);
};

/** The days a repeating item falls on, from its first day to today. The 31st becomes a short month's last day. */
export function dueDays(r: Pick<Repeat, 'every' | 'from'>, today: string): string[] {
  const out: string[] = [];
  if (r.every === 'week') for (let d = r.from; d <= today; d = addDays(d, 7)) out.push(d);
  else {
    const day = toDate(r.from).getDate();
    for (let m = r.from.slice(0, 7); ; m = addMonths(m, 1)) {
      const at = `${m}-${String(Math.min(day, daysIn(m))).padStart(2, '0')}`;
      if (at > today) break;
      out.push(at);
    }
  }
  return out;
}

/** Entries still to be added. Their ids depend only on the item and the day, so two devices can't add one twice. */
export function dueEntries(repeats: Repeat[], known: (id: string) => boolean, today = dayOf(new Date())): Entry[] {
  return repeats.flatMap((r) => dueDays(r, today).map((date): Entry => ({
    type: 'entry', id: `repeat-${r.id}-${date}`, date, time: '00:00', amount: r.amount, cur: r.cur, kind: r.kind,
    cat: r.cat, shop: r.shop, pay: r.pay, note: '', auto: true, updated: 1,
  }))).filter((e) => !known(e.id));
}
