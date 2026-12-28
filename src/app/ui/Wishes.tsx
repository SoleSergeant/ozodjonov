// New Year wishes from /new-year: reading, approving, and hearing about new ones.
import { useEffect, useState } from 'react';
import { longFor } from '../../lib/places';
import cloth from '../../new-year/art/cloth.webp';
import { look } from '../../new-year/motifs';
import type { Wish } from '../../lib/wishes';
import { phone } from '../phone';
import { useApp } from './context';
import { Problem, Sheet, Toggle, useWork } from './parts';
import { Status } from './Website';

type Placed = Wish & { x: number; y: number }; // the site gives every wish a place
const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Where a wish will lie: the part of the cloth around the place its guest chose, with everything already there. */
function Spot({ wish, sewn }: { wish: Placed; sewn: Placed[] }) {
  const wide = 1480, left = Math.max(-46, Math.min(longFor([...sewn, wish]) + 46 - wide, wish.x - wide / 2));
  const wideOf = (w: Placed) => (126 * (w.size ?? 100)) / 100;
  const piece = (w: Placed) => <image key={w.id} href={look(w)?.picture} x={w.x - wideOf(w) / 2} y={w.y - wideOf(w) / 2} width={wideOf(w)} height={wideOf(w)} />;
  return (
    <svg className="spot" viewBox={`${left} -46 ${wide} 992`} role="img" aria-label={`Where ${wish.name}’s wish will lie on the cloth`}>
      <image href={cloth.src} width="1440" height="900" />
      <g opacity=".55">{sewn.map(piece)}</g>
      <circle cx={wish.x} cy={wish.y} r={wideOf(wish) / 2 + 17} />
      {piece(wish)}
    </svg>
  );
}

/** Turns telling this device on and off. */
function Tell() {
  const { store } = useApp();
  const { busy, error, run } = useWork();
  const [on, setOn] = useState<boolean | null>(null);
  const ask = <T,>(body: object) => store.ask<T>('/api/app/wishes', body);
  const canPush = !phone && 'serviceWorker' in navigator && 'PushManager' in window;
  const device = async () => (await navigator.serviceWorker.getRegistration('/app')) ?? Promise.reject(new Error('Reload the app, then try again.'));
  useEffect(() => {
    if (phone) {
      const look = () => setOn(phone!.wishes?.() === 'on');
      look();
      addEventListener('phone-wishes', look); // the app may only now be getting its pass (App.tsx)
      return () => removeEventListener('phone-wishes', look);
    }
    if (canPush) device().then((r) => r.pushManager.getSubscription()).then((s) => setOn(!!s), () => setOn(false));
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
      {phone && on && phone.canNotify?.() === false && <Problem text="Android is blocking this app’s notifications. Allow them in the phone’s settings: Apps, Money, Notifications." />}
      {phone && on && <p className="dim">The phone looks for new ones about every 15 minutes, and less often while it’s asleep.</p>}
    </div>
  );
}

export function Wishes() {
  const { store, site, setSite, loadSite, toast } = useApp();
  const [asked, setAsked] = useState<Wish | null>(null);
  const { busy, error, run } = useWork();
  useEffect(() => { void loadSite(); }, []); // new ones may have come since the app was opened
  // They are on the screen now, so nothing has to say that they wait.
  const newest = site?.wishes.pending[0]?.at ?? 0;
  useEffect(() => {
    if (!site) return;
    phone?.wishesSeen?.(newest);
    if (!phone) void navigator.serviceWorker?.getRegistration('/app').then((r) => r?.getNotifications({ tag: 'wish' })).then((all) => all?.forEach((n) => n.close())).catch(() => {});
  }, [!site, newest]);
  const act = (action: 'approve' | 'delete', w: Wish) => run(async () => {
    await store.ask('/api/app/wishes', { action, id: w.id });
    const { pending, sewn } = site!.wishes;
    const without = (list: Wish[]) => list.filter((x) => x.id !== w.id);
    setSite({ ...site!, wishes: { pending: without(pending), sewn: action === 'approve' ? [w, ...without(sewn)] : without(sewn) } });
    setAsked(null);
    toast(action === 'approve' ? `${w.name} is on the cloth now` : 'Wish deleted');
  });
  const sewnNow = (site?.wishes.sewn ?? []) as Placed[];
  const item = (w: Wish, waiting: boolean) => (
    <article key={w.id} className="card pad wish">
      <img src={look(w)?.picture} alt={w.motif === 'own' ? 'A naqsh they drew' : look(w)?.name ?? ''} width="64" height="64" />
      <div className="grow">
        <p className="said">{w.wish}</p>
        <p className="dim">{w.name}, {when(w.at)}</p>
        {waiting && <Spot wish={w as Placed} sewn={sewnNow} />}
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
      {site?.wishes.pending.length === 0 && <div className="card pad empty"><h3>Nothing is waiting</h3><p>New wishes appear here first. After you approve one, everyone sees the name and what they brought. Only you ever see the message.</p></div>}
      {site?.wishes.pending.map((w) => item(w, true))}
      {!!site?.wishes.sewn.length && <h3 className="head">On the cloth<span>{site.wishes.sewn.length}</span></h3>}
      {site?.wishes.sewn.map((w) => item(w, false))}
      {asked && <Sheet title="Delete this wish?" onClose={() => setAsked(null)}><p>{asked.name}’s wish will be gone for good, and its place will be free for someone else.</p>{error && <Problem text={error} />}<div className="actions"><button type="button" className="danger solid" disabled={busy} onClick={() => act('delete', asked)}>Delete</button><button type="button" className="text" onClick={() => setAsked(null)}>Keep it</button></div></Sheet>}
    </div>
  );
}
