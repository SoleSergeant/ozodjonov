// Adding and changing entries: the quick pad for phones, the full form, and checking a screenshot.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { amountOf, fold } from '../money/parse';
import { readReceipt, type Receipt } from '../money/receipt';
import { looksRepeated, shopCategories } from '../money/stats';
import { digits, INCOME, inSoums, money, timeOf, type Entry, type Kind, type Pay, type Currency } from '../money/types';
import { textOf } from '../receipt/read';
import type { Shared } from '../phone';
import { useApp } from './context';
import { newId } from './Money';
import { Field, Icon, InSoums, plain, Problem, Seg, Sheet, Sum, Tile, useWork, WasDollars } from './parts';

const KINDS: [Kind, string][] = [['spent', 'Spent'], ['received', 'Received']];
const PAYS: [Pay, string][] = [['card', 'Card'], ['cash', 'Cash']];
const typed = (amount: number) => (amount ? digits(amount).replace(/\u00a0/g, ' ') : '');

export const blank = (today: string, pay: Pay = 'card'): Entry => ({
  type: 'entry', id: newId(), date: today, time: timeOf(new Date()), amount: 0, cur: 'UZS', kind: 'spent', cat: '', shop: '', pay, note: '', updated: 0,
});

/** Phones: type the amount, tap a category, done. */
export function Pad({ onClose, onMore }: { onClose: () => void; onMore: (e: Entry) => void }) {
  const { store, today, toast, receipt } = useApp();
  const lastPay = useMemo(() => [...store.entries].sort((a, b) => b.updated - a.updated).find((e) => !e.auto)?.pay ?? 'card', []);
  const [text, setText] = useState('');
  const [e, setE] = useState(() => blank(today, lastPay));
  const amount = Math.round(Number(text || 0) * 100);
  const press = (k: string) => setText((t) => {
    if (k === 'back') return t.slice(0, -1);
    if (k === '.' && (t.includes('.') || !t)) return t;
    if (/\.\d\d$/.test(t) || (t + k).replace('.', '').length > 11) return t;
    return (t + k).replace(/^0+(?=\d)/, '');
  });
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (/^\d$/.test(ev.key)) press(ev.key);
      else if (ev.key === 'Backspace') press('back');
      else if ((ev.key === '.' || ev.key === ',') && e.cur === 'USD') press('.');
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [e.cur]);
  const save = async (cat: string) => {
    if (!amount) return;
    const entry = inSoums({ ...e, amount, cat }, store.rate?.rate);
    const twice = looksRepeated(store.entries, entry);
    await store.save(entry);
    toast(`Saved ${plain(entry.amount, entry.cur)}${twice ? '. You saved the same amount a moment ago' : ''}`, () => store.remove(entry));
    onClose();
  };
  const usd = e.cur === 'USD';
  const [whole, part] = text.split('.');
  return (
    <Sheet title="Add" onClose={onClose} full>
      <Seg label="Kind" value={e.kind} options={KINDS} onChange={(kind) => setE({ ...e, kind })} />
      <div className="amount" aria-live="polite">
        <p className="sum">{usd && '$'}{digits(Number(whole || 0) * 100)}{part !== undefined && `.${part}`}</p>
        <button type="button" className="link" onClick={() => { setE({ ...e, cur: usd ? 'UZS' : 'USD' }); setText(''); }}>{usd ? 'dollars' : 'so’m'}, change</button>
        {usd && <InSoums amount={amount} />}
      </div>
      <Seg label="Paid with" value={e.pay} options={PAYS} onChange={(pay) => setE({ ...e, pay })} />
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', usd ? '.' : '000', '0'].map((k) => <button key={k} type="button" onClick={() => press(k)}>{k}</button>)}
        <button type="button" aria-label="Delete the last digit" onClick={() => press('back')}><Icon name="backspace" size={28} /></button>
      </div>
      {e.kind === 'spent' ? (
        <>
          <p className="ask">{amount ? 'Tap a category to save' : 'Type the amount first'}</p>
          <div className="cats">{store.settings.categories.filter((c) => !c.hidden).map((c) => (
            <button key={c.id} type="button" disabled={!amount} onClick={() => save(c.id)}><Tile icon={c.icon} color={c.color} big />{c.name}</button>
          ))}</div>
        </>
      ) : <button type="button" className="main" disabled={!amount} onClick={() => save(INCOME)}>Save</button>}
      <div className="pair">
        <button type="button" className="text" onClick={() => onMore({ ...e, amount })}>Shop, date, note</button>
        <label className="text">From a screenshot<input type="file" accept="image/*" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) receipt(f); }} /></label>
      </div>
    </Sheet>
  );
}

/** Every detail of one entry. */
function Form({ start, isNew, onDone, choices }: { start: Entry; isNew: boolean; onDone: () => void; choices?: Receipt['amounts'] }) {
  const { store, toast, today, to } = useApp();
  const [e, setE] = useState(start);
  const [amount, setAmount] = useState(typed(start.amount));
  const [sure, setSure] = useState(!isNew || !!start.cat);
  const { busy, error, run } = useWork();
  const shops = useMemo(() => shopCategories(store.entries), []);
  // Quick add opens without the phone app's lock, so it doesn't list the shops used before.
  const names = useMemo(() => (to === 'quick' ? [] : [...new Set(store.entries.map((x) => x.shop).filter(Boolean))]), []);
  // An entry already saved in dollars stays in dollars.
  const keepDollars = !isNew && start.cur === 'USD';
  const set = (change: Partial<Entry>) => setE((old) => ({ ...old, ...change }));
  const setShop = (shop: string) => set({ shop, ...(!sure && shops.has(fold(shop)) ? { cat: shops.get(fold(shop)) } : {}) });
  const save = (ev: FormEvent) => {
    ev.preventDefault();
    void run(async () => {
      const value = amountOf(amount);
      if (!value) throw new Error('Type the amount, for example 25000.');
      if (e.kind === 'spent' && (!e.cat || e.cat === INCOME)) throw new Error('Choose a category.');
      if (!e.date) throw new Error('Choose a date.');
      const typedIn: Entry = { ...e, amount: value, was: value === start.amount && e.cur === start.cur ? start.was : undefined, shop: e.shop.trim(), note: e.note.trim(), cat: e.kind === 'received' ? INCOME : e.cat, time: e.time || '00:00' };
      const entry = keepDollars ? typedIn : inSoums(typedIn, store.rate?.rate);
      const twice = isNew && looksRepeated(store.entries, entry);
      await store.save(entry);
      toast(`${isNew ? 'Saved' : 'Changed to'} ${plain(entry.amount, entry.cur)}${twice ? '. You saved the same amount a moment ago' : ''}`, isNew ? () => store.remove(entry) : () => store.save(start));
      onDone();
    });
  };
  return (
    <form onSubmit={save} className="form">
      {choices && choices.length > 1 && (
        <div className="choose">
          <Sum amount={amountOf(amount) ?? 0} cur={e.cur} />
          <Seg label="Which amount" value={`${e.cur}${amountOf(amount)}`} onChange={(v) => { const c = choices.find((x) => `${x.cur}${x.amount}` === v)!; setAmount(typed(c.amount)); set({ cur: c.cur }); }}
            options={choices.slice(0, 3).map((c) => [`${c.cur}${c.amount}`, `${money(c.amount, c.cur)}${c.label === 'total' ? ' total' : ''}`])} />
        </div>
      )}
      <Seg label="Kind" value={e.kind} options={KINDS} onChange={(kind) => set({ kind })} />
      <div className="two">
        <Field label="Amount"><input inputMode="decimal" value={amount} onChange={(ev) => setAmount(ev.target.value)} autoFocus={isNew && !start.amount} /></Field>
        <Field label="Currency"><select value={e.cur} onChange={(ev) => set({ cur: ev.target.value as Currency })}><option value="UZS">So’m</option><option value="USD">Dollars</option></select></Field>
      </div>
      {e.cur === 'USD' && !keepDollars && <InSoums amount={amountOf(amount) ?? 0} />}
      {start.was && e.cur === 'UZS' && amountOf(amount) === start.amount && <WasDollars was={start.was} />}
      <Field label={e.kind === 'spent' ? 'Shop' : 'From'}><input value={e.shop} maxLength={80} list="shops" onChange={(ev) => setShop(ev.target.value)} /></Field>
      <datalist id="shops">{names.map((n) => <option key={n} value={n} />)}</datalist>
      {e.kind === 'spent' && (
        <fieldset><legend>Category</legend>
          <div className="picks">{store.settings.categories.filter((c) => !c.hidden || c.id === e.cat).map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === e.cat} onClick={() => { set({ cat: c.id }); setSure(true); }}><Tile icon={c.icon} color={c.color} />{c.name}</button>
          ))}</div>
        </fieldset>
      )}
      <Seg label="Paid with" value={e.pay} options={PAYS} onChange={(pay) => set({ pay })} />
      <div className="two">
        <Field label="Date"><input type="date" value={e.date} max={today > e.date ? today : undefined} onChange={(ev) => set({ date: ev.target.value })} /></Field>
        <Field label="Time"><input type="time" value={e.time} onChange={(ev) => set({ time: ev.target.value })} /></Field>
      </div>
      <Field label="Note"><input value={e.note} maxLength={300} onChange={(ev) => set({ note: ev.target.value })} /></Field>
      {error && <Problem text={error} />}
      <div className="actions">
        <button className="main" disabled={busy}>Save</button>
        {!isNew && <button type="button" className="danger" onClick={() => run(async () => { await store.remove(start); toast('Deleted', () => store.save(start)); onDone(); })}><Icon name="trash" size={19} />Delete</button>}
      </div>
    </form>
  );
}

export const EntrySheet = ({ entry, onClose }: { entry: Entry; onClose: () => void }) => {
  const { store } = useApp();
  const isNew = useMemo(() => !store.get(entry.id), []);
  return <Sheet title={isNew ? 'Add' : 'Change entry'} onClose={onClose}><Form start={entry} isNew={isNew} onDone={onClose} /></Sheet>;
};

/** Reads a payment screenshot (or shared text), then asks before saving anything. */
export function ReceiptSheet({ file, onClose }: { file: Shared; onClose: () => void }) {
  const { store, today } = useApp();
  const [found, setFound] = useState<{ receipt: Receipt; entry: Entry } | null>(null);
  const [failed, setFailed] = useState('');
  const words = typeof file === 'string';
  const picture = useMemo(() => (typeof file === 'string' ? '' : URL.createObjectURL(file)), [file]);
  useEffect(() => {
    let gone = false;
    (typeof file === 'string' ? Promise.resolve(file) : textOf(file)).then((text) => {
      if (gone) return;
      const r = readReceipt(text);
      const date = r.date && r.date <= today && r.date > '2015' ? r.date : today;
      setFound({
        receipt: r,
        entry: {
          ...blank(date), time: r.time || timeOf(new Date()), shop: r.shop,
          ...(r.sure ? { amount: r.amounts[0].amount, cur: r.amounts[0].cur } : {}),
          cat: shopCategories(store.entries).get(fold(r.shop)) ?? '',
        },
      });
      if (!r.amounts.length) setFailed(`No amount was found in this ${words ? 'text' : 'picture'}. Type it yourself.`);
    }).catch(() => {
      if (gone) return;
      setFailed('This picture couldn’t be read. Type the details yourself.');
      setFound({ receipt: { amounts: [], sure: false, shop: '', date: '', time: '' }, entry: blank(today) });
    });
    return () => { gone = true; URL.revokeObjectURL(picture); };
  }, [file]);
  return (
    <Sheet title="Check and save" onClose={onClose}>
      {words ? <p className="shared">{file.slice(0, 600)}</p> : <img className="shot" src={picture} alt="The screenshot you chose" />}
      {!found && <p className="reading" role="status"><Icon name="refresh" size={20} />Reading the screenshot. The first time takes a little longer.</p>}
      {failed && <Problem text={failed} />}
      {found && !found.receipt.sure && found.receipt.amounts.length > 1 && <p>There are several amounts. Which one did you pay?</p>}
      {found && <Form start={found.entry} isNew onDone={onClose} choices={found.receipt.amounts} />}
    </Sheet>
  );
}
