// This device's own storage (IndexedDB). Records are kept encrypted here as well.
export type LocalRow = { id: string; seq: number; box: string; dirty: boolean };
export interface Disk {
  rows(): Promise<LocalRow[]>;
  putRows(rows: LocalRow[]): Promise<void>;
  get<T>(key: string): Promise<T | undefined>;
  set(values: Record<string, unknown>): Promise<void>; // undefined removes
  wipe(): Promise<void>;
}

const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export function browserDisk(name = 'oz-app'): Disk {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => (db ??= new Promise((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('rows', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
  const write = async (store: string, work: (s: IDBObjectStore) => void) => {
    const tx = (await open()).transaction(store, 'readwrite');
    work(tx.objectStore(store));
    await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
  };
  return {
    rows: async () => done((await open()).transaction('rows').objectStore('rows').getAll()),
    putRows: (rows) => write('rows', (s) => rows.forEach((r) => s.put(r))),
    get: async (key) => done((await open()).transaction('kv').objectStore('kv').get(key)),
    set: (values) => write('kv', (s) => Object.entries(values).forEach(([k, v]) => (v === undefined ? s.delete(k) : s.put(v, k)))),
    wipe: async () => { await write('rows', (s) => s.clear()); await write('kv', (s) => s.clear()); },
  };
}
