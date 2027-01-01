// Loads and saves the days through the site's private API.
const API = '/api/island';
let docs = null, onDocs = () => {}, onTrouble = () => {}, saving = 0, retry = 0;

async function call(path, options) {
  const res = await fetch(API + path, { cache: 'no-store', ...options });
  if (res.ok) return res.json();
  const error = new Error(`Island ${res.status}`);
  error.code = res.status === 507 ? 'full' : res.status === 503 ? 'off' : 'failed';
  // Only a clear no means nothing was saved. After a dropped connection or a 5xx it may have been.
  error.refused = res.status >= 400 && res.status < 500;
  throw error;
}

async function load() {
  clearTimeout(retry);
  if (saving) return;
  try {
    const fresh = (await call('')).docs;
    // A save that started meanwhile is newer than what was just read.
    if (saving) return;
    if (docs && JSON.stringify(docs) === JSON.stringify(fresh)) return;
    docs = fresh;
    onDocs(docs);
  } catch (e) {
    onTrouble(e.code === 'off');
    if (!docs && e.code !== 'off') retry = setTimeout(load, 8000);
  }
}

async function change(work, apply) {
  saving++;
  try { await work(); } finally { saving--; }
  docs = { ...docs };
  apply();
  onDocs(docs);
}

export const store = {
  subscribe(next, trouble) {
    onDocs = next; onTrouble = trouble; load();
    // Pick up days added on another device.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  },
  // `saved` runs once it is stored, just before the page is drawn again.
  set: (id, doc, saved) => change(
    () => call('?id=' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) }),
    () => { docs[id] = doc; if (saved) saved(); }),
  remove: id => change(() => call('?id=' + id, { method: 'DELETE' }), () => { delete docs[id]; }),
  photos: {
    upload: blob => call('/photo/new', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob }),
    delete: id => call('/photo/' + id, { method: 'DELETE' }),
    list: () => call('/photo/usage'),
  },
};
