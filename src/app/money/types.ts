export type Currency = 'UZS' | 'USD';
export type Kind = 'spent' | 'received';
export type Pay = 'card' | 'cash';

/** One payment. Amounts are whole numbers in the smallest unit (tiyin, cents). */
export type Entry = {
  type: 'entry';
  id: string;
  date: string; // 2026-12-23, in the owner's own time zone
  time: string; // 18:42
  amount: number;
  cur: Currency;
  kind: Kind;
  cat: string;
  shop: string;
  pay: Pay;
  note: string;
  auto?: boolean;
  was?: { amount: number; rate: number }; // typed in dollars: the cents, and the so'm for one dollar that day
  updated: number;
  deleted?: boolean;
};

export type Category = { id: string; name: string; icon: string; color: string; hidden?: boolean };
export type Repeat = Pick<Entry, 'amount' | 'cur' | 'kind' | 'cat' | 'shop' | 'pay'> & {
  id: string; every: 'month' | 'week'; from: string;
};
export type Settings = { type: 'settings'; id: 'settings'; categories: Category[]; repeats: Repeat[]; updated: number; deleted?: boolean };
export type Draft = {
  type: 'draft'; id: string; title: string; description: string; date: string; tags: string[]; body: string;
  updated: number; deleted?: boolean;
};
export type Doc = Entry | Settings | Draft;

export const CATEGORIES: Category[] = [
  { id: 'food', name: 'Food', icon: 'basket', color: 'green' },
  { id: 'taxi', name: 'Taxi', icon: 'car', color: 'yellow' },
  { id: 'cafe', name: 'Cafe', icon: 'coffee', color: 'orange' },
  { id: 'study', name: 'Study', icon: 'book', color: 'indigo' },
  { id: 'shopping', name: 'Shopping', icon: 'bag', color: 'pink' },
  { id: 'home', name: 'Home', icon: 'home', color: 'purple' },
  { id: 'phone', name: 'Phone', icon: 'phone', color: 'cyan' },
  { id: 'health', name: 'Health', icon: 'heart', color: 'pink' },
  { id: 'fun', name: 'Fun', icon: 'movie', color: 'indigo' },
  { id: 'other', name: 'Other', icon: 'dots', color: 'grey' },
];
export const INCOME = 'income'; // the category of everything received

// ---- dates, always as plain local days

const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const timeOf = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export const toDate = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12);
export const addDays = (day: string, n: number) => {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
};
/** Moves a month ("2026-12") by n months. */
export const addMonths = (month: string, n: number) => {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1, 12);
  return dayOf(d).slice(0, 7);
};
export const daysIn = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();

// ---- amounts as text

/** 2140000 so'm -> "2 140 000"; cents only when there are any. */
export function digits(amount: number): string {
  const whole = Math.trunc(Math.abs(amount) / 100);
  const part = Math.abs(amount) % 100;
  return String(whole).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + (part ? `.${two(part)}` : '');
}
/** What was typed in dollars, in whole so'm. Without a rate it stays in dollars. */
export const inSoums = <T extends Pick<Entry, 'amount' | 'cur' | 'was'>>(e: T, rate?: number): T =>
  e.cur === 'USD' && rate ? { ...e, cur: 'UZS', amount: Math.round((e.amount * rate) / 100) * 100, was: { amount: e.amount, rate } } : e;
export const money = (amount: number, cur: Currency) => (cur === 'USD' ? `$${digits(amount)}` : digits(amount));
