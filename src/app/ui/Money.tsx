// Home, History, Insights and one category.
import { useMemo, useState, type FormEvent } from 'react';
import { byCategory, byDay, byMonth, byShop, byWeek, compare, looksRepeated, running, shopCategories, total } from '../money/stats';
import { fold, parseLine } from '../money/parse';
import { addMonths, daysIn, digits, inSoums, money, timeOf, toDate, type Currency, type Entry } from '../money/types';
import { Columns, MonthLines, scaleOf } from './charts';
import { useApp } from './context';
import { categoryOf, dayName, Icon, InSoums, monthName, plain, Row, Seg, Sum, Tile } from './parts';

export const newId = () => crypto.randomUUID();

/** Every month from the first entry to this one, newest first. */
function useMonths() {
  const { store, today } = useApp();
  return useMemo(() => {
    const first = store.entries.reduce((m, e) => (e.date.slice(0, 7) < m ? e.date.slice(0, 7) : m), today.slice(0, 7));
    const out: string[] = [];
    for (let m = today.slice(0, 7); m >= first && out.length < 240; m = addMonths(m, -1)) out.push(m);
    return out;
  }, [store.version, today]);
}
export function MonthPicker() {
  const { month, setMonth, today } = useApp();
  const months = useMonths();
  return (
    <label className="picker">
      <span>{monthName(month, today)}</span><Icon name="chevron-down" size={18} />
      <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
        {months.map((m) => <option key={m} value={m}>{monthName(m, today)}</option>)}
      </select>
    </label>
  );
}
function useCurrency() {
  const { store } = useApp();
  const [cur, setCur] = useState<Currency>('UZS');
  const both = useMemo(() => store.entries.some((e) => e.cur === 'USD'), [store.version]);
  return { cur: both ? cur : 'UZS' as Currency, pick: both && <Seg label="Currency" value={cur} options={[['UZS', 'So’m'], ['USD', 'Dollars']]} onChange={setCur} /> };
}

/** "25000 taxi", then Enter. */
export function QuickLine() {
  const { store, today, yesterday, toast, receipt } = useApp();
  const [text, setText] = useState('');
  const shops = useMemo(() => shopCategories(store.entries), [store.version]);
  const pay = useMemo(() => [...store.entries].sort((a, b) => b.updated - a.updated).find((e) => !e.auto)?.pay ?? 'card', [store.version]);
  const line = parseLine(text, { today, categories: store.settings.categories, pay, shops });
  const missing = text.trim() && !line;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!line) return;
    const entry: Entry = inSoums({ type: 'entry', id: newId(), time: timeOf(new Date()), note: '', updated: 0, ...line }, store.rate?.rate);
    const twice = looksRepeated(store.entries, entry);
    await store.save(entry);
    setText('');
    toast(`Saved ${plain(entry.amount, entry.cur)}${twice ? '. You saved the same amount a moment ago' : ''}`, () => store.remove(entry));
  };
  return (
    <form className="quick" onSubmit={save}>
      <div className="line">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="25000 taxi" aria-label="Add a payment, for example 25000 taxi" autoComplete="off" spellCheck={false} autoFocus />
        {line && (
          <span className="chips" aria-live="polite">
            <span>{line.kind === 'received' && '+'}{plain(line.amount, line.cur)}</span>
            <span>{categoryOf(store.settings.categories, line.cat).name}</span>
            {line.shop && fold(line.shop) !== fold(categoryOf(store.settings.categories, line.cat).name) && <span>{line.shop}</span>}
            <span>{line.pay === 'card' ? 'Card' : 'Cash'}</span>
            <span>{dayName(line.date, today, yesterday)}</span>
          </span>
        )}
        <button className="main" disabled={!line}>Save</button>
      </div>
      {line?.cur === 'USD' ? <InSoums amount={line.amount} /> : <p>
        {missing ? 'Add an amount, for example 25000.' : 'Type an amount and what it was for, then press Enter. You can also paste a payment screenshot, or '}
        {!missing && <label className="link">choose one<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) receipt(f); }} /></label>}
        {!missing && '.'}
      </p>}
    </form>
  );
}

function Days({ entries, limit }: { entries: Entry[]; limit?: number }) {
  const { store, today, yesterday, edit } = useApp();
  return (
    <>
      {byDay(entries).slice(0, limit).map(({ date, list }) => {
        const spent = total(list, 'UZS', date), dollars = total(list, 'USD', date);
        return (
          <section key={date}>
            <h3 className="head">{dayName(date, today, yesterday)}<span>{[spent && digits(spent), dollars && money(dollars, 'USD')].filter(Boolean).join(' and ')}</span></h3>
            <div className="card">{list.map((e) => <Row key={e.id} e={e} categories={store.settings.categories} onClick={() => edit(e)} />)}</div>
          </section>
        );
      })}
    </>
  );
}

function Shares({ cur, period, limit }: { cur: Currency; period: string; limit?: number }) {
  const { store, go } = useApp();
  const list = byCategory(store.entries, cur, period);
  const max = list[0]?.amount || 1;
  return (
    <div className="card">
      {list.slice(0, limit).map((s) => (
        <button key={s.id} type="button" className="share" onClick={() => go(`category/${s.id}/${period}/${cur}`)}>
          <span><b>{categoryOf(store.settings.categories, s.id).name}</b><small>{s.part < 0.01 ? 'under 1' : Math.round(s.part * 100)}%</small><b>{money(s.amount, cur)}</b></span>
          <u style={{ width: `${(s.amount / max) * 100}%` }} />
        </button>
      ))}
    </div>
  );
}

export function Home() {
  const { store, month, today, go } = useApp();
  const { cur, pick } = useCurrency();
  const { entries } = store;
  const now = today.startsWith(month);
  const spent = total(entries, cur, month);
  const received = total(entries, cur, month, 'received');
  const diff = compare(entries, cur, month, today);
  const before = addMonths(month, -1);
  const than = now ? 'this time last month' : monthName(before, today);
  const lines = useMemo(() => ({
    now: running(entries, cur, month, now ? Number(today.slice(8)) : daysIn(month)),
    before: diff === null ? null : running(entries, cur, before),
  }), [store.version, cur, month, today]);
  const inMonth = entries.filter((e) => e.date.startsWith(month));
  return (
    <div className="home">
      <div>
        <header className="bar"><MonthPicker />{pick}</header>
        <p className="dim over">You’ve spent</p>
        <Sum amount={spent} cur={cur} />
        {diff !== null && <p className={diff < 0 ? 'note good' : 'note'}>{diff === 0 ? `The same as ${than}` : `${money(Math.abs(diff), cur)} ${diff < 0 ? 'less' : 'more'} than ${than}`}</p>}
        {received > 0 && <p className="dim received">You received {plain(received, cur)}</p>}
        {(spent > 0 || diff !== null) && (
          <div className="card pad"><MonthLines {...lines} cur={cur} month={month} name={monthName(month, today).split(' ')[0]} nameBefore={monthName(before, today).split(' ')[0]} /></div>
        )}
        {spent > 0 && (
          <div className="wide">
            <h3 className="head">Where it went<button type="button" className="link" onClick={() => go('insights')}>See all</button></h3>
            <Shares cur={cur} period={month} limit={4} />
          </div>
        )}
      </div>
      <div>
        {inMonth.length ? <Days entries={inMonth} limit={4} /> : (
          <div className="card pad empty"><h3>{now ? 'Nothing here yet' : 'No entries this month'}</h3><p>{now ? <>Add your first payment: <span className="wide">type 25000 taxi in the line above and press Enter.</span><span className="narrow">tap the plus button below.</span></> : 'Choose another month above.'}</p></div>
        )}
        {inMonth.length > 0 && <button type="button" className="text" onClick={() => go('history')}>See everything</button>}
      </div>
    </div>
  );
}

export function History() {
  const { store } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [count, setCount] = useState(40);
  const { categories } = store.settings;
  const list = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return store.entries.filter((e) => {
      if (cat && e.cat !== cat) return false;
      if (!words.length) return true;
      const text = fold([e.shop, e.note, categoryOf(categories, e.cat).name, e.pay, e.date, String(e.amount / 100), digits(e.amount).replace(/\u00a0/g, '')].join(' '));
      return words.every((w) => text.includes(w));
    });
  }, [store.version, q, cat]);
  const used = new Set(store.entries.map((e) => e.cat));
  return (
    <div className="middle">
      <header className="bar"><h1>History</h1></header>
      <div className="filters">
        <label className="search"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop, note or amount" aria-label="Search your entries" /></label>
        <label className="picker boxed"><span>{cat ? categoryOf(categories, cat).name : 'All'}</span><Icon name="chevron-down" size={18} />
          <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">All</option>
            {[...categories.map((c) => c.id), 'income'].filter((id) => used.has(id)).map((id) => <option key={id} value={id}>{categoryOf(categories, id).name}</option>)}
          </select>
        </label>
      </div>
      {(q || cat) && list.length > 0 && <p className="dim found">{list.length} {list.length === 1 ? 'entry' : 'entries'}, {plain(list.reduce((n, e) => n + (e.kind === 'spent' && e.cur === 'UZS' ? e.amount : 0), 0), 'UZS')} spent</p>}
      <Days entries={list} limit={count} />
      {!list.length && <div className="card pad empty"><h3>{q || cat ? 'Nothing found' : 'No entries yet'}</h3><p>{q || cat ? 'Try another word or category.' : 'Your payments will appear here, grouped by day.'}</p></div>}
      {byDay(list).length > count && <button type="button" className="text" onClick={() => setCount(count + 60)}>Show older entries</button>}
    </div>
  );
}

export function Insights() {
  const { store, month, setMonth, today } = useApp();
  const { cur, pick } = useCurrency();
  const [span, setSpan] = useState<'month' | 'year'>('month');
  const period = span === 'month' ? month : month.slice(0, 4);
  const spent = total(store.entries, cur, period);
  const months = byMonth(store.entries, cur, span === 'year' ? `${period}-12` : month < addMonths(today.slice(0, 7), -5) ? addMonths(month, 2) : today.slice(0, 7), span === 'year' ? 12 : 6);
  return (
    <div className="middle">
      <header className="bar"><h1>Insights</h1><MonthPicker /></header>
      <div className="filters"><Seg label="Period" value={span} options={[['month', 'Month'], ['year', 'Year']]} onChange={setSpan} />{pick}</div>
      <p className="dim over">Spent in {span === 'year' ? period : monthName(month, today)}</p>
      <Sum amount={spent} cur={cur} />
      {spent > 0 && <><h3 className="head">Where it went</h3><Shares cur={cur} period={period} /></>}
      <h3 className="head">Spent each month<span>{scaleOf(months.map((m) => m.amount), cur).name}</span></h3>
      <div className="card pad">
        <Columns cur={cur} on={month} items={months.map((m) => ({ key: m.month, amount: m.amount, name: toDate(`${m.month}-01`).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3) }))}
          onPick={(m) => { if (m <= today.slice(0, 7)) setMonth(m); }} />
      </div>
    </div>
  );
}

export function CategoryPage({ id, period, cur }: { id: string; period: string; cur: Currency }) {
  const { store, today, go } = useApp();
  const cat = categoryOf(store.settings.categories, id);
  const list = store.entries.filter((e) => e.cat === id && e.cur === cur && e.date.startsWith(period));
  const spent = total(list, cur, period);
  const isMonth = period.length === 7;
  const before = isMonth ? addMonths(period, -1) : '';
  const past = isMonth ? total(store.entries.filter((e) => e.cat === id), cur, before) : 0;
  const parts = isMonth
    ? byWeek(store.entries, cur, period, id).map((w) => ({ key: String(w.from), name: w.from === w.to ? `${w.from}` : `${w.from}–${w.to}`, amount: w.amount }))
    : byMonth(list, cur, `${period}-12`, 12).map((m) => ({ key: m.month, name: toDate(`${m.month}-01`).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3), amount: m.amount }));
  const day = Number(today.slice(8));
  const on = isMonth ? (today.startsWith(period) ? String([29, 22, 15, 8, 1].find((d) => d <= day)) : '') : today.slice(0, 7);
  const shops = byShop(store.entries, cur, period, id);
  return (
    <div className="middle">
      <header className="bar"><button type="button" className="icon" aria-label="Back to Insights" onClick={() => go('insights')}><Icon name="chevron-left" size={26} /></button><h1>{cat.name}</h1></header>
      <p className="dim over">Spent in {isMonth ? monthName(period, today) : period}</p>
      <Sum amount={spent} cur={cur} />
      {past > 0 && <p className="dim received">{money(past, cur)} in all of {monthName(before, today)}</p>}
      <h3 className="head">{isMonth ? 'By week' : 'By month'}<span>{scaleOf(parts.map((p) => p.amount), cur).name}</span></h3>
      <div className="card pad"><Columns items={parts} cur={cur} on={on} /></div>
      {shops.some((s) => s.id) && (
        <><h3 className="head">Where you paid</h3>
          <div className="card">{shops.map((s) => (
            <div key={s.id} className="row"><Tile icon={cat.icon} color={cat.color} /><span className="grow"><b>{s.id || 'No name'}</b><small>{s.count} {s.count === 1 ? 'payment' : 'payments'}</small></span><b>{money(s.amount, cur)}</b></div>
          ))}</div></>
      )}
      <Days entries={list} limit={isMonth ? 31 : 20} />
    </div>
  );
}
