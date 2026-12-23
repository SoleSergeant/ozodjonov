import { useState } from 'react';
import { amountOf } from '../money/parse';
import { dueDays } from '../money/stats';
import { addDays, INCOME, toDate, type Category, type Currency, type Kind, type Pay, type Repeat } from '../money/types';
import { phone } from '../phone';
import { useApp } from './context';
import { checkPair, PasswordPair } from './Gate';
import { newId } from './Money';
import { categoryOf, COLORS, Field, Icon, ICONS, plain, Problem, Seg, Sheet, Tile, Toggle, useWork } from './parts';

function CategorySheet({ start, onClose }: { start: Category; onClose: () => void }) {
  const { store } = useApp();
  const [c, setC] = useState(start);
  const { busy, error, run } = useWork();
  const save = () => run(async () => {
    const name = c.name.trim();
    if (!name) throw new Error('Give the category a name.');
    const list = store.settings.categories;
    if (list.some((x) => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase())) throw new Error('You already have a category with this name.');
    const next = { ...c, name };
    await store.save({ ...store.settings, categories: list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? next : x)) : [...list, next] });
    onClose();
  });
  return (
    <Sheet title={start.name || 'New category'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Name"><input value={c.name} maxLength={24} onChange={(e) => setC({ ...c, name: e.target.value })} autoFocus={!start.name} /></Field>
        <fieldset><legend>Icon</legend><div className="swatches">{ICONS.map((i) => <button key={i} type="button" aria-label={i} aria-pressed={i === c.icon} onClick={() => setC({ ...c, icon: i })}><Tile icon={i} color={c.color} /></button>)}</div></fieldset>
        <fieldset><legend>Colour</legend><div className="swatches">{COLORS.map((x) => <button key={x} type="button" aria-label={x} aria-pressed={x === c.color} onClick={() => setC({ ...c, color: x })}><Tile icon={c.icon} color={x} /></button>)}</div></fieldset>
        <Toggle label="Show when adding" checked={!c.hidden} onChange={(v) => setC({ ...c, hidden: !v })} />
        {error && <Problem text={error} />}
        <button className="main" disabled={busy}>Save</button>
      </form>
    </Sheet>
  );
}

function RepeatSheet({ start, onClose }: { start: Repeat | null; onClose: () => void }) {
  const { store, today, toast } = useApp();
  const [r, setR] = useState<Repeat>(start ?? { id: newId(), every: 'month', from: today, amount: 0, cur: 'UZS', kind: 'spent', cat: '', shop: '', pay: 'card' });
  const [amount, setAmount] = useState(start ? String(start.amount / 100) : '');
  const { busy, error, run } = useWork();
  const others = store.settings.repeats.filter((x) => x.id !== r.id);
  const save = () => run(async () => {
    const value = amountOf(amount);
    if (!r.shop.trim()) throw new Error('Give it a name, for example Rent.');
    if (!value) throw new Error('Type the amount, for example 25000.');
    if (r.kind === 'spent' && !r.cat) throw new Error('Choose a category.');
    if (!r.from) throw new Error('Choose the first day.');
    const next = { ...r, shop: r.shop.trim(), amount: value, cat: r.kind === 'received' ? INCOME : r.cat };
    // Changing an item only affects future days; what it already added stays as it is.
    const changed = start && (start.from !== next.from || start.every !== next.every);
    await store.save({ ...store.settings, repeats: [...others, changed ? { ...next, id: newId(), from: next.from > today ? next.from : nextDay(next, addDays(today, 1)) } : next] });
    await store.addDue();
    onClose();
  });
  return (
    <Sheet title={start ? start.shop : 'New repeating item'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Seg<Kind> label="Kind" value={r.kind} options={[['spent', 'Spent'], ['received', 'Received']]} onChange={(kind) => setR({ ...r, kind })} />
        <Field label="Name"><input value={r.shop} maxLength={60} placeholder="Rent" onChange={(e) => setR({ ...r, shop: e.target.value })} /></Field>
        <div className="two">
          <Field label="Amount"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Currency"><select value={r.cur} onChange={(e) => setR({ ...r, cur: e.target.value as Currency })}><option value="UZS">So’m</option><option value="USD">Dollars</option></select></Field>
        </div>
        {r.kind === 'spent' && <Field label="Category"><select value={r.cat} onChange={(e) => setR({ ...r, cat: e.target.value })}><option value="">Choose</option>{store.settings.categories.filter((c) => !c.hidden || c.id === r.cat).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <div className="two">
          <Field label="Repeats"><select value={r.every} onChange={(e) => setR({ ...r, every: e.target.value as Repeat['every'] })}><option value="month">Every month</option><option value="week">Every week</option></select></Field>
          <Field label="First day"><input type="date" value={r.from} min={start ? undefined : addDays(today, -366)} onChange={(e) => setR({ ...r, from: e.target.value })} /></Field>
        </div>
        <Seg<Pay> label="Paid with" value={r.pay} options={[['card', 'Card'], ['cash', 'Cash']]} onChange={(pay) => setR({ ...r, pay })} />
        {error && <Problem text={error} />}
        <div className="actions">
          <button className="main" disabled={busy}>Save</button>
          {start && <button type="button" className="danger" onClick={() => run(async () => {
            const old = store.settings;
            await store.save({ ...old, repeats: others });
            toast('Stopped repeating. What it already added stays', () => store.save({ ...store.settings, repeats: [...store.settings.repeats, start] }));
            onClose();
          })}>Stop repeating</button>}
        </div>
      </form>
    </Sheet>
  );
}
/** The first day on or after `day` that an item falls on. */
export function nextDay(r: Pick<Repeat, 'every' | 'from'>, day: string) {
  return dueDays(r, addDays(day > r.from ? day : r.from, 31)).find((d) => d >= day) ?? r.from;
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const { store, toast } = useApp();
  const [old, setOld] = useState('');
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const { busy, error, run } = useWork();
  return (
    <Sheet title="Change password" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run(async () => { checkPair(pair); await store.newPassword({ password: old }, pair[0]); toast('Password changed. Other devices need the new one'); onClose(); }); }}>
        <Field label="Current password"><input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} autoFocus /></Field>
        <PasswordPair value={pair} onChange={setPair} />
        <p className="dim">Your recovery code stays the same.</p>
        {error && <Problem text={error} />}
        <button className="main" disabled={busy}>{busy ? 'One moment…' : 'Change password'}</button>
      </form>
    </Sheet>
  );
}

/** Only in the Android app. */
function OnThisPhone() {
  const [time, setTime] = useState(() => phone!.reminder());
  const [note, setNote] = useState('');
  const set = (t: string) => { setTime(t); phone!.setReminder(t); };
  return (
    <>
      <h3 className="head">On this phone</h3>
      <div className="card">
        <div className="row"><Toggle label="Remind me in the evening" checked={!!time} onChange={(on) => set(on ? '21:00' : '')} /></div>
        {time && <div className="row"><Field label="Time"><input type="time" value={time} onChange={(e) => { if (e.target.value) set(e.target.value); }} /></Field></div>}
        <button type="button" className="row add" onClick={() => { if (!phone!.addButton()) setNote('Hold an empty place on your home screen, choose Widgets, then Money.'); }}><Icon name="plus" />Put an Add button on my home screen</button>
      </div>
      <p className="dim foot">{note || 'The reminder comes only when nothing was added that day, on any device.'}</p>
    </>
  );
}

export function Settings() {
  const { store, today } = useApp();
  const [open, setOpen] = useState<{ category: Category } | { repeat: Repeat | null } | 'password' | null>(null);
  const { error, run } = useWork();
  const close = () => setOpen(null);
  const { categories, repeats } = store.settings;
  const when = (r: Repeat) => `${r.every === 'month' ? 'Every month' : 'Every week'}, next on ${toDate(nextDay(r, addDays(today, 1))).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  return (
    <div className="middle">
      <header className="bar"><h1>Settings</h1></header>
      <h3 className="head">Repeating items</h3>
      <div className="card">
        {repeats.map((r) => { const c = categoryOf(categories, r.cat); return <button key={r.id} type="button" className="row" onClick={() => setOpen({ repeat: r })}><Tile icon={c.icon} color={c.color} /><span className="grow"><b>{r.shop}</b><small>{when(r)}</small></span><b className={r.kind === 'received' ? 'in' : ''}>{r.kind === 'received' && '+'}{plain(r.amount, r.cur)}</b></button>; })}
        <button type="button" className="row add" onClick={() => setOpen({ repeat: null })}><Icon name="plus" />{repeats.length ? 'Add another' : 'Add rent, a subscription or pay'}</button>
      </div>
      <h3 className="head">Categories</h3>
      <div className="card">
        {categories.map((c) => <button key={c.id} type="button" className="row" onClick={() => setOpen({ category: c })}><Tile icon={c.icon} color={c.color} /><span className="grow"><b>{c.name}</b>{c.hidden && <small>Hidden when adding</small>}</span><Icon name="chevron-right" size={18} /></button>)}
        <button type="button" className="row add" onClick={() => setOpen({ category: { id: newId(), name: '', icon: 'dots', color: 'grey' } })}><Icon name="plus" />New category</button>
      </div>
      {phone && <OnThisPhone />}
      <h3 className="head">This device</h3>
      <div className="card">
        <button type="button" className="row add" onClick={() => setOpen('password')}><Icon name="lock" />Change password</button>
        <button type="button" className="row add" onClick={() => store.lock()}><Icon name="lock" />Lock now</button>
        <button type="button" className="row add" onClick={() => run(() => store.forget())}><Icon name="trash" />Remove my data from this device</button>
      </div>
      {error && <Problem text={error} />}
      <p className="dim foot">{phone?.secure() ? 'Your fingerprint or screen lock opens the app here.' : 'The app locks by itself after 12 hours without use.'} Removing your data from this device doesn’t delete it anywhere else.</p>
      {open && open !== 'password' && 'category' in open && <CategorySheet start={open.category} onClose={close} />}
      {open && open !== 'password' && 'repeat' in open && <RepeatSheet start={open.repeat} onClose={close} />}
      {open === 'password' && <PasswordSheet onClose={close} />}
    </div>
  );
}
