import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Store } from '../vault/store';
import { addDays, dayOf, type Currency, type Entry } from '../money/types';
import { Ctx, type App as AppContext, type Site } from './context';
import { blank, EntrySheet, Pad, ReceiptSheet } from './Edit';
import { Gate } from './Gate';
import { Island } from './Island';
import { CategoryPage, History, Home, Insights, QuickLine } from './Money';
import { Settings } from './Settings';
import { Blog, Movies, Suggestions } from './Website';
import { Wishes } from './Wishes';
import { Icon } from './parts';
import { phone, type Shared } from '../phone';

const MONEY = [['home', 'Home', 'home'], ['history', 'History', 'list'], ['insights', 'Insights', 'chart-bar']] as const;
const SITE = [['movies', 'Movies', 'movie'], ['suggestions', 'Suggestions', 'bulb'], ['wishes', 'Wishes', 'gift'], ['blog', 'Blog', 'writing']] as const;
const ISLAND = ['island', 'Ship', 'sailboat'] as const;
const hash = () => decodeURIComponent(location.hash.slice(1)) || 'home';

/** `inAdmin`: shown inside Keystatic, which has its own menu and its own website tools. */
export function App({ store, inAdmin, shared }: { store: Store; inAdmin: boolean; shared?: Shared }) {
  useSyncExternalStore(store.subscribe, () => store.version);
  if (store.status !== 'open') return <Gate store={store} />;
  return <Main store={store} inAdmin={inAdmin} shared={shared} />;
}

function Main({ store, inAdmin, shared }: { store: Store; inAdmin: boolean; shared?: Shared }) {
  const [today, setToday] = useState(() => dayOf(new Date()));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [to, setTo] = useState(hash);
  const [sheet, setSheet] = useState<{ entry: Entry } | { file: Shared } | 'pad' | null>(shared ? { file: shared } : null);
  const [note, setNote] = useState<{ text: string; undo?: () => void; id: number } | null>(null);
  const [site, setSite] = useState<Site>();
  const [siteError, setSiteError] = useState('');
  const main = useRef<HTMLElement>(null);
  const page = to.split('/')[0];

  useEffect(() => {
    const move = () => { setTo(hash()); main.current?.scrollTo(0, 0); scrollTo(0, 0); };
    const day = () => {
      const now = dayOf(new Date());
      setToday((old) => { if (old !== now) { setMonth((m) => (m === old.slice(0, 7) ? now.slice(0, 7) : m)); void store.addDue(); } return now; });
    };
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) { e.preventDefault(); setSheet({ file }); }
    };
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
      if (file) setSheet({ file });
    };
    const timer = setInterval(day, 60_000);
    addEventListener('hashchange', move);
    addEventListener('focus', day);
    addEventListener('paste', paste);
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => { clearInterval(timer); removeEventListener('hashchange', move); removeEventListener('focus', day); removeEventListener('paste', paste); removeEventListener('dragover', over); removeEventListener('drop', drop); };
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t); }, [note?.id]);

  const loadSite = useCallback(async () => {
    setSiteError('');
    try { setSite(await store.ask<Site>('/api/app/site')); } catch (e) { setSiteError((e as Error).message); }
  }, [store]);
  useEffect(() => { if (!inAdmin) void loadSite(); }, []);
  // The Android app looks for new wishes by itself. It needs a pass of its own, which can only count them.
  useEffect(() => {
    if (phone?.wishes?.() === '') void store.ask<{ token: string }>('/api/app/wishes', { action: 'phone' }).then((a) => { phone!.setWishes!(a.token); dispatchEvent(new Event('phone-wishes')); }).catch(() => {});
  }, []);
  // Back from signing in to the website admin: publishing works now.
  useEffect(() => {
    if (site?.canPublish !== false) return;
    const again = () => { if (document.visibilityState === 'visible') void loadSite(); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [site?.canPublish]);

  const app: AppContext = useMemo(() => ({
    store, today, yesterday: addDays(today, -1), month, setMonth, to, site, siteError, loadSite, setSite,
    go: (t) => { location.hash = t; },
    edit: (entry) => setSheet({ entry }),
    add: () => setSheet('pad'),
    receipt: (file) => setSheet({ file }),
    toast: (text, undo) => setNote({ text, undo, id: Date.now() }),
  }), [store, today, month, to, site, siteError, store.version]);

  const waiting: Record<string, number> = { suggestions: site?.suggestions.length ?? 0, wishes: site?.wishes.pending.length ?? 0 };
  const allWaiting = waiting.suggestions + waiting.wishes;
  const isSite = SITE.some(([id]) => id === page);
  const link = ([id, name, icon]: readonly [string, string, string]) => (
    <a key={id} href={`#${id}`} aria-current={page === id || (id === 'insights' && page === 'category') ? 'page' : undefined}><Icon name={icon} />{name}{waiting[id] > 0 && <i className="badge">{waiting[id]}</i>}</a>
  );
  const synced = store.sync === 'offline' ? (store.waiting ? `${store.waiting} waiting to sync` : 'Offline') : 'Synced';
  const [, id, period, cur] = to.split('/');
  const close = () => setSheet(null);
  return (
    <Ctx.Provider value={app}>
      <div className={inAdmin ? 'shell admin' : 'shell'}>
        <nav className="side" aria-label="Menu">
          {!inAdmin && <p>Money</p>}
          {MONEY.map(link)}
          {!inAdmin && <><p>Website</p>{SITE.map(link)}<p>My 2027</p>{link(ISLAND)}</>}
          <div className="end">
            {link(['settings', 'Settings', 'adjustments-horizontal'])}
            <button type="button" className="sync" onClick={() => store.syncNow()} title="Sync now"><Icon name={store.sync === 'offline' ? 'cloud-off' : 'cloud-check'} size={20} />{synced}</button>
          </div>
        </nav>
        {!inAdmin && <Island shown={page === 'island'} />}
        <main ref={main} hidden={page === 'island' && !inAdmin}>
          {isSite && <div className="sitetabs">{SITE.map(link)}</div>}
          {!isSite && page !== 'settings' && <QuickLine />}
          {page === 'history' ? <History /> : page === 'insights' ? <Insights />
            : page === 'category' && period ? <CategoryPage id={id} period={period} cur={cur === 'USD' ? 'USD' : 'UZS' as Currency} />
            : page === 'settings' ? <Settings /> : page === 'movies' ? <Movies /> : page === 'suggestions' ? <Suggestions /> : page === 'wishes' ? <Wishes /> : page === 'blog' ? <Blog /> : <Home />}
        </main>
        <nav className={inAdmin ? 'tabs' : 'tabs six'} aria-label="Menu">
          {MONEY.map(link)}
          {!inAdmin
            ? <a href="#movies" aria-current={isSite ? 'page' : undefined}><Icon name="world" />Website{allWaiting > 0 && <i className="badge">{allWaiting}</i>}</a>
            : link(['settings', 'Settings', 'adjustments-horizontal'])}
          {!inAdmin && link(ISLAND)}
          <button type="button" className="plus" aria-label="Add a payment" onClick={() => setSheet('pad')}><Icon name="plus" size={28} /></button>
        </nav>
        {!inAdmin && page !== 'island' && <a className="gear" href="#settings" aria-label="Settings" title={synced}><Icon name={store.sync === 'offline' ? 'cloud-off' : 'adjustments-horizontal'} size={24} /></a>}
        {sheet === 'pad' && <Pad onClose={close} onMore={(entry) => setSheet({ entry: { ...blank(today), ...entry } })} />}
        {sheet && sheet !== 'pad' && 'entry' in sheet && <EntrySheet key={sheet.entry.id} entry={sheet.entry} onClose={close} />}
        {sheet && sheet !== 'pad' && 'file' in sheet && <ReceiptSheet file={sheet.file} onClose={close} />}
        <div className="toast" role="status">{note && <div key={note.id}>{note.text}{note.undo && <button type="button" onClick={() => { note.undo!(); setNote(null); }}>Undo</button>}</div>}</div>
      </div>
    </Ctx.Provider>
  );
}
