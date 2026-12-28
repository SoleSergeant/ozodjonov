// Lets the private app at /app open without internet, and receive pictures from the Share menu.
// Nothing private is kept here: only the app's own files. Entries live encrypted in IndexedDB.
const CACHE = 'app-files-1';
const OCR = 'app-ocr-7'; // change when tesseract.js or its languages change

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (/^app-(files|ocr)-/.test(name) && name !== CACHE && name !== OCR) await caches.delete(name);
  await self.clients.claim();
})()));

// The page lists the files it uses: keep those, and drop the ones from earlier versions.
self.addEventListener('message', (e) => e.waitUntil((async () => {
  const files = e.data?.files;
  if (!Array.isArray(files) || !files.length) return;
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  await Promise.all(files.filter((f) => !have.has(f)).map((f) => cache.add(f).catch(() => {})));
  await Promise.all([...have].filter((f) => f.startsWith('/_astro/') && !files.includes(f)).map((f) => cache.delete(f)));
  if (!have.has('/app')) await cache.add('/app').catch(() => {});
})()));

// A New Year wish is waiting (src/lib/notify.ts). The message itself is empty on purpose.
self.addEventListener('push', (e) => e.waitUntil(self.registration.showNotification('A new wish for the cloth', {
  body: 'Open the app to read it, see its place and approve it.', tag: 'wish', renotify: true, icon: '/app-icon-192.png?v=2',
})));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find((c) => new URL(c.url).pathname.startsWith('/app'));
    if (!open) return self.clients.openWindow('/app#wishes');
    open.postMessage('wishes');
    return open.focus();
  })());
});

const keep = async (name, request) => {
  const cache = await caches.open(name);
  const old = await cache.match(request);
  if (old) return old;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
};

async function page(request) {
  const cache = await caches.open(CACHE);
  // Quick add from the phone's home screen opens at once, without waiting for the network.
  const kept = new URL(request.url).searchParams.has('quick') && (await cache.match('/app'));
  if (kept) return kept;
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put('/app', res.clone());
    return res;
  } catch {
    return (await cache.match('/app')) ?? Response.error();
  }
}

async function share(request) {
  const file = (await request.formData()).get('picture');
  if (file) await (await caches.open('app-shared')).put('/app/shared-picture', new Response(file));
  return Response.redirect('/app?shared=1', 303);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname === '/app/share') e.respondWith(share(e.request));
  else if (e.request.method !== 'GET') return;
  else if (e.request.mode === 'navigate' && /^\/app\/?$/.test(url.pathname)) e.respondWith(page(e.request));
  else if (url.pathname.startsWith('/_astro/')) e.respondWith(keep(CACHE, e.request));
  else if (url.pathname.startsWith('/ocr/')) e.respondWith(keep(OCR, e.request));
});
