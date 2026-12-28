import { createRoot } from 'react-dom/client';
import { browserDisk } from './vault/disk';
import { Store } from './vault/store';
import { App } from './ui/App';
import { Quick } from './ui/Quick';
import { closeSheet, phone, sharedFromPhone } from './phone';
import { dayOf } from './money/types';
import '@fontsource-variable/onest';
import './app.css';

const store = new Store(browserDisk());
const params = new URLSearchParams(location.search);
// On a phone that asks for a fingerprint, the password isn't needed again every 12 hours.
if (phone?.secure()) store.idleMs = Infinity;
(globalThis as { ozBack?: () => boolean }).ozBack = closeSheet;

// Other open tabs hear about changes, and lock together.
const channel = new BroadcastChannel('oz-app');
store.onSaved = () => channel.postMessage('saved');
channel.onmessage = (e) => { if (e.data === 'locked' ? store.status === 'open' : false) void store.lock(); else if (e.data === 'saved') void store.reload(); };
let was = store.status;
store.subscribe(() => {
  if (was === 'open' && store.status === 'locked') channel.postMessage('locked');
  was = store.status;
});
if (phone) {
  let told = '', open = false;
  store.subscribe(() => {
    const today = dayOf(new Date());
    if (store.status !== 'open') return;
    if (!open && !params.has('check')) { open = true; phone!.opened(); }
    const day = store.entries.some((e) => e.date === today && !e.auto) ? today : '';
    if (told !== day) phone!.logged((told = day)); // empty again after an undo
  });
}

const wake = async () => {
  if (document.visibilityState !== 'visible') return;
  await store.lockIfIdle();
  void store.syncNow();
};
let touched = 0;
for (const type of ['pointerdown', 'keydown']) {
  addEventListener(type, () => {
    if (store.status !== 'open' || Date.now() - touched < 60_000) return;
    touched = Date.now();
    void store.lockIfIdle().then(() => { if (store.status === 'open') void store.used(); });
  });
}
for (const type of ['focus', 'online']) addEventListener(type, wake);
document.addEventListener('visibilitychange', wake);
setInterval(wake, 60_000);

// A picture or text shared from another app: from the Android app, or see public/app-sw.js.
async function sharedPicture() {
  if (phone) return sharedFromPhone();
  if (!params.has('shared')) return undefined;
  history.replaceState(null, '', '/app');
  const cache = await caches.open('app-shared');
  const file = await (await cache.match('/app/shared-picture'))?.blob();
  await cache.delete('/app/shared-picture');
  return file;
}

const root = createRoot(document.querySelector('.oz')!);
void sharedPicture().catch(() => undefined).then((shared) => {
  if (params.has('check')) {
    // The Android app asks, unseen, before its evening reminder: was anything added today, on any device?
    return store.start().then(() => phone?.checked(store.status === 'open' ? store.entries.filter((e) => e.date === dayOf(new Date()) && !e.auto).length : -1));
  }
  if (params.has('quick')) root.render(<Quick store={store} shared={shared} close={() => (phone ? phone.close() : location.assign('/app'))} />);
  else root.render(<App store={store} inAdmin={params.get('in') === 'admin'} shared={shared} />);
  return store.start();
});

// A tapped notification, while the app was already open.
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data === 'wishes') location.hash = 'wishes'; });
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/app-sw.js', { scope: '/app' }).then(async () => {
    const { active } = await navigator.serviceWorker.ready;
    const files = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && u.pathname.startsWith('/_astro/')).map((u) => u.pathname);
    active?.postMessage({ files });
  }).catch(() => {});
}
