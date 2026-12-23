// The home-screen button, the Quick Settings tile and the Share menu open only this: adding one
// payment. It shows no totals or history, because it opens without the app's fingerprint lock.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Store } from '../vault/store';
import { addDays, dayOf, type Entry } from '../money/types';
import type { Shared } from '../phone';
import { Ctx, type App } from './context';
import { blank, EntrySheet, Pad, ReceiptSheet } from './Edit';
import { Gate } from './Gate';
import { Icon } from './parts';

export function Quick({ store, shared, close }: { store: Store; shared?: Shared; close: () => void }) {
  useSyncExternalStore(store.subscribe, () => store.version);
  const today = dayOf(new Date());
  const [sheet, setSheet] = useState<'pad' | { entry: Entry } | { file: Shared } | null>(shared ? { file: shared } : 'pad');
  const [saved, setSaved] = useState<{ text: string; undo?: () => void } | null>(null);
  const app = useMemo<App>(() => ({
    store, today, yesterday: addDays(today, -1), month: today.slice(0, 7), setMonth() {}, to: 'quick', go() {},
    edit: (entry) => setSheet({ entry }), add: () => setSheet('pad'), receipt: (file) => setSheet({ file }),
    toast: (text, undo) => setSaved({ text, undo }), siteError: '', loadSite: async () => {}, setSite() {},
  }), [store, today]);
  // Closing waits for the entry to be sent, up to four seconds; otherwise it goes next time.
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(close, saved.undo ? 4000 : 1200);
    return () => clearTimeout(t);
  }, [saved]);
  if (store.status !== 'open') return <Gate store={store} />;
  // Sheets say "saved" and then ask to be closed; without a save, closing leaves.
  const done = () => setSheet(null);
  return (
    <Ctx.Provider value={app}>
      {sheet === 'pad' && <Pad onClose={done} onMore={(e) => setSheet({ entry: { ...blank(today), ...e } })} />}
      {sheet && sheet !== 'pad' && 'entry' in sheet && <EntrySheet key={sheet.entry.id} entry={sheet.entry} onClose={done} />}
      {sheet && sheet !== 'pad' && 'file' in sheet && <ReceiptSheet file={sheet.file} onClose={done} />}
      {!sheet && <After saved={saved} close={close} undone={() => setSaved({ text: 'Removed' })} />}
    </Ctx.Provider>
  );
}

function After({ saved, close, undone }: { saved: { text: string; undo?: () => void } | null; close: () => void; undone: () => void }) {
  useEffect(() => { if (!saved) close(); }, []);
  if (!saved) return null;
  return (
    <main className="gate"><div className="card pad" role="status">
      <span className="mark"><Icon name="check" size={24} /></span><h1>{saved.text}</h1>
      {saved.undo && <button type="button" className="quiet" onClick={() => { saved.undo!(); undone(); }}>Undo</button>}
      <button type="button" className="main" onClick={close}>Done</button>
    </div></main>
  );
}
