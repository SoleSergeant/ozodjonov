// Small pieces every screen uses.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { INCOME, inSoums, toDate, type Category, type Currency, type Entry, digits, money } from '../money/types';
import { useApp } from './context';

const files = import.meta.glob<string>(
  '/node_modules/@tabler/icons/icons/outline/{home,list,chart-bar,plus,x,search,adjustments-horizontal,chevron-left,chevron-right,chevron-down,calendar,backspace,basket,car,coffee,book-2,device-mobile,shopping-bag,dots,cash,heart,movie,plane,bus,gift,paw,ball-football,school,tool,scissors,music,photo,trash,lock,cloud-check,cloud-off,refresh,bulb,writing,pencil,copy,check,world,bold,italic,link,quote,h-2,eye,repeat,sailboat}.svg',
  { query: '?raw', import: 'default', eager: true },
);
const svg = new Map(Object.entries(files).map(([path, text]) => [path.split('/').pop()!.slice(0, -4), text.replace(/<!--[\s\S]*?-->/, '').replace(/\sclass="[^"]*"/, '')]));
const NAMES: Record<string, string> = { book: 'book-2', phone: 'device-mobile', bag: 'shopping-bag' };
export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const text = svg.get(NAMES[name] ?? name) ?? svg.get('dots')!;
  return <span className="svg" aria-hidden="true" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: text }} />;
}
export const ICONS = ['basket', 'car', 'bus', 'coffee', 'book', 'school', 'bag', 'home', 'phone', 'heart', 'movie', 'music', 'gift', 'plane', 'paw', 'ball-football', 'scissors', 'tool', 'dots'];
export const COLORS = ['green', 'yellow', 'orange', 'indigo', 'pink', 'purple', 'cyan', 'grey'];

export const Tile = ({ icon, color, big }: { icon: string; color: string; big?: boolean }) => (
  <span className={`tile ${color}${big ? ' big' : ''}`}><Icon name={icon} size={big ? 26 : 22} /></span>
);
export const categoryOf = (list: Category[], id: string): Category =>
  id === INCOME ? { id, name: 'Received', icon: 'cash', color: 'good' } : list.find((c) => c.id === id) ?? { id, name: 'Other', icon: 'dots', color: 'grey' };

// ---- words

export const monthName = (month: string, today: string) =>
  toDate(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', ...(month.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
export const dayName = (day: string, today: string, yesterday: string) =>
  day === today ? 'Today' : day === yesterday ? 'Yesterday'
    : toDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });

export const Sum = ({ amount, cur, size }: { amount: number; cur: Currency; size?: number }) => (
  <p className="sum" style={size ? { fontSize: size } : undefined}>{money(amount, cur)}{cur === 'UZS' && <small> so’m</small>}</p>
);
export const plain = (amount: number, cur: Currency) => (cur === 'USD' ? money(amount, cur) : `${digits(amount)} so’m`);

export function Row({ e, categories, onClick }: { e: Entry; categories: Category[]; onClick: () => void }) {
  const cat = categoryOf(categories, e.cat);
  const received = e.kind === 'received';
  const under = [e.shop ? cat.name : '', e.pay === 'card' ? 'Card' : 'Cash', e.was ? money(e.was.amount, 'USD') : ''].filter(Boolean).join(', ');
  return (
    <button type="button" className="row" onClick={onClick}>
      <Tile icon={cat.icon} color={cat.color} />
      <span className="grow"><b>{e.shop || cat.name}</b><small>{under[0] + under.slice(1).toLowerCase()}{e.auto && ', added automatically'}</small></span>
      <b className={received ? 'in' : ''}>{received && '+'}{money(e.amount, e.cur)}</b>
    </button>
  );
}

const perDollar = (rate: number) => `1 dollar = ${plain(Math.round(rate) * 100, 'UZS')}`;
/** Under an amount typed in dollars: what it is in so'm, which is what gets saved. */
export function InSoums({ amount }: { amount: number }) {
  const { store } = useApp();
  useEffect(() => { void store.loadRate(); }, []);
  if (!store.rate) return <p className="soums">The dollar rate can’t be reached, so this will be saved in dollars.</p>;
  const { rate, date } = store.rate;
  return <p className="soums" aria-live="polite">{amount > 0 && <b>{plain(inSoums({ amount, cur: 'USD' }, rate).amount, 'UZS')}</b>}<small>{perDollar(rate)}, Central Bank, {toDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</small></p>;
}
export const WasDollars = ({ was }: { was: NonNullable<Entry['was']> }) => <p className="soums"><small>{money(was.amount, 'USD')}, {perDollar(was.rate)}</small></p>;

// ---- controls

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

/** A panel over the page: from the bottom on phones, in the middle on laptops. */
export function Sheet({ title, onClose, children, full }: { title: string; onClose: () => void; children: ReactNode; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className={full ? 'sheet full' : 'sheet'} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="inside">
        <header className="bar"><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={onClose}><Icon name="x" size={24} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);
export const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>
);

/** Runs something that can fail; shows that it's busy, and why it failed. */
export function useWork() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError((e as Error).message || 'That didn’t work. Try again.'); } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}
export const Problem = ({ text }: { text: string }) => <p className="problem" role="alert">{text}</p>;

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, width] as const;
}
