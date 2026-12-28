// New Year wishes from /new-year: reading, approving, and hearing about new ones.
import { useEffect, useState } from 'react';
import { look } from '../../new-year/motifs';
import type { Wish } from '../../lib/wishes';
import { phone } from '../phone';
import { useApp } from './context';
import { Problem, Sheet, Toggle, useWork } from './parts';
import { Status } from './Website';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Turns telling this device on and off. */
function Tell() {
  const { store } = useApp();
  const { busy, error, run } = useWork();
  const [on, setOn] = useState<boolean | null>(null);
  const ask = <T,>(body: object) => store.ask<T>('/api/app/wishes', body);
  const canPush = !phone && 'serviceWorker' in navigator && 'PushManager' in window;
  const device = async () => (await navigator.serviceWorker.getRegistration('/app')) ?? Promise.reject(new Error('Reload the app, then try again.'));
  useEffect(() => {
    if (phone) setOn(phone.wishes?.() === 'on');
    else if (canPush) device().then((r) => r.pushManager.getSubscription()).then((s) => setOn(!!s), () => setOn(false));
  }, []);

  if (phone && !phone.setWishes) return <p className="notice">To hear about new wishes on this phone, install version 1.2 of the app.</p>;
  if (!phone && !canPush) return <p className="notice">This browser can’t show notifications. On an iPhone, add the app to your Home Screen first and open it from there.</p>;
  const set = (want: boolean) => run(async () => {
    if (phone) phone.setWishes!(want ? (await ask<{ token: string }>({ action: 'phone' })).token : 'off');
    else if (want) {
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in the browser’s settings, then try again.');
      const [r, { key }] = await Promise.all([device(), ask<{ key: string }>({ action: 'key' })]);
      const s = (await r.pushManager.getSubscription()) ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }).catch(() => { throw new Error('This browser couldn’t turn notifications on. Try again, or use Chrome.'); }));
      await ask({ action: 'tell', address: s.endpoint });
    } else {
      const s = await (await device()).pushManager.getSubscription();
      if (s) { await ask({ action: 'quiet', address: s.endpoint }); await s.unsubscribe(); }
    }
    setOn(want);
  });
  return (
    <div className="card pad">
      <Toggle label="Tell me about new wishes on this device" checked={!!on} onChange={(v) => { if (!busy) void set(v); }} />
      {error && <Problem text={error} />}
      {phone && on && <p className="dim">The phone looks for new ones about every 15 minutes, and less often while it’s asleep.</p>}
    </div>
  );
}

export function Wishes() {
  const { store, site, setSite, loadSite, toast } = useApp();
  const [asked, setAsked] = useState<Wish | null>(null);
  const { busy, error, run } = useWork();
  useEffect(() => { void loadSite(); }, []); // new ones may have come since the app was opened
  const act = (action: 'approve' | 'delete', w: Wish) => run(async () => {
    await store.ask('/api/app/wishes', { action, id: w.id });
    const { pending, sewn } = site!.wishes;
    const without = (list: Wish[]) => list.filter((x) => x.id !== w.id);
    setSite({ ...site!, wishes: { pending: without(pending), sewn: action === 'approve' ? [w, ...without(sewn)] : without(sewn) } });
    setAsked(null);
    toast(action === 'approve' ? `${w.name}’s wish is on the cloth` : 'Wish deleted');
  });
  const item = (w: Wish, waiting: boolean) => (
    <article key={w.id} className="card pad wish">
      <img src={look(w)?.picture} alt={w.motif === 'own' ? 'A naqsh they drew' : look(w)?.name ?? ''} width="64" height="64" />
      <div className="grow">
        <p className="said">{w.wish}</p>
        <p className="dim">{w.name}, {when(w.at)}</p>
        <div className="actions">
          {waiting && <button type="button" className="soft" disabled={busy} onClick={() => act('approve', w)}>Approve</button>}
          <button type="button" className="text" disabled={busy} onClick={() => setAsked(w)}>Delete</button>
        </div>
      </div>
    </article>
  );
  return (
    <div className="middle">
      <header className="bar"><h1>Wishes</h1><a className="link" href="https://www.ozodjonov.com/new-year" target="_blank" rel="noopener">See the cloth</a></header>
      <Tell />
      <Status publish={false} />
      {error && !asked && <Problem text={error} />}
      {site && <h3 className="head">Waiting for you<span>{site.wishes.pending.length}</span></h3>}
      {site?.wishes.pending.length === 0 && <div className="card pad empty"><h3>Nothing is waiting</h3><p>New wishes appear here first. Nobody else sees them until you approve them.</p></div>}
      {site?.wishes.pending.map((w) => item(w, true))}
      {!!site?.wishes.sewn.length && <h3 className="head">On the cloth<span>{site.wishes.sewn.length}</span></h3>}
      {site?.wishes.sewn.map((w) => item(w, false))}
      {asked && <Sheet title="Delete this wish?" onClose={() => setAsked(null)}><p>{asked.name}’s wish will be gone from the cloth for good.</p>{error && <Problem text={error} />}<div className="actions"><button type="button" className="danger solid" disabled={busy} onClick={() => act('delete', asked)}>Delete</button><button type="button" className="text" onClick={() => setAsked(null)}>Keep it</button></div></Sheet>}
    </div>
  );
}
