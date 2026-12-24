// The app's data on this device: unlocking, saving, and keeping in step with the server.
import * as c from './crypto.ts';
import type { Disk, LocalRow } from './disk.ts';
import { dueEntries } from '../money/stats.ts';
import { CATEGORIES, type Doc, type Draft, type Entry, type Settings } from '../money/types.ts';

export type Status = 'starting' | 'setup' | 'owner-only' | 'locked' | 'open' | 'unreachable';
export type Sync = 'synced' | 'working' | 'offline';
type Vault = { salt: string; rounds: number; wrapped: string };
type Answer = { ok: boolean; status: number; data: any };

export const IDLE_MS = 12 * 60 * 60 * 1000;
export class AppError extends Error {}
const OFFLINE = 'You’re offline, or the app can’t be reached. Try again in a moment.';

export class Store {
  status: Status = 'starting';
  sync: Sync = 'synced';
  entries: Entry[] = [];
  drafts: Draft[] = [];
  settings: Settings = { type: 'settings', id: 'settings', categories: CATEGORIES, repeats: [], updated: 0 };
  idleMs = IDLE_MS;
  rate?: { rate: number; date: string }; // so'm for one dollar, the last one known here
  version = 0; // goes up with every change, for React

  private docs = new Map<string, Doc>();
  private rows = new Map<string, LocalRow>();
  private key?: CryptoKey;
  private token?: string;
  private cursor = 0;
  private listeners = new Set<() => void>();
  private running?: Promise<void>;
  private again = false;
  private ratedAt = 0;
  private disk: Disk;
  private base: string;
  private http: typeof fetch;
  onSaved?: () => void; // tells other tabs

  constructor(disk: Disk, base = '', http: typeof fetch = (...a) => fetch(...a)) {
    this.disk = disk;
    this.base = base;
    this.http = http;
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  private changed() {
    this.version++;
    const live = [...this.docs.values()].filter((d) => !d.deleted);
    this.entries = live.filter((d) => d.type === 'entry');
    this.drafts = live.filter((d) => d.type === 'draft').sort((a, b) => b.updated - a.updated);
    const s = this.docs.get('settings');
    if (s?.type === 'settings') this.settings = s;
    this.listeners.forEach((f) => f());
  }
  private to(status: Status) { this.status = status; this.changed(); }

  // ---- talking to the server

  async call(path: string, body?: unknown): Promise<Answer> {
    let res: Response;
    try {
      res = await this.http(this.base + path, {
        method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new AppError(OFFLINE);
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 503) throw new AppError(data.error || OFFLINE);
    return { ok: res.ok, status: res.status, data };
  }
  /** For the Website part: the answer, or an error to show. */
  async ask<T>(path: string, body?: unknown): Promise<T> {
    const a = await this.call(path, body);
    if (a.status === 401) { await this.lock(true); throw new AppError('Unlock the app again.'); }
    if (!a.ok) throw new AppError(a.data.error || 'That didn’t work. Try again in a moment.');
    return a.data;
  }

  // ---- unlocking

  async start(now = Date.now()) {
    const vault = await this.disk.get<Vault>('vault');
    const key = await this.disk.get<CryptoKey>('key');
    this.token = await this.disk.get<string>('token');
    if (vault && key && now - ((await this.disk.get<number>('used')) ?? 0) < this.idleMs) return this.enter(key);
    if (vault) return void (await this.lock());
    try {
      const { data } = await this.call('/api/app/vault');
      this.to(data.exists ? 'locked' : data.owner ? 'setup' : 'owner-only');
    } catch {
      this.to('unreachable');
    }
  }

  /** Prepares the first password. Nothing is saved until `confirm` is called, once the code is written down. */
  async prepare(password: string) {
    const code = c.newRecoveryCode();
    const salt = c.newSalt();
    const [mine, recovery] = await Promise.all([c.fromPassword(password, salt), c.fromRecoveryCode(code)]);
    const { key, wrapped } = await c.newDataKey(mine, recovery);
    const confirm = async () => {
      const a = await this.call('/api/app/vault', {
        action: 'create', salt, rounds: c.ROUNDS, auth: mine.auth, wrapped: wrapped[0], recoveryAuth: recovery.auth, recoveryWrapped: wrapped[1],
      });
      if (!a.ok) throw new AppError(a.data.error || 'That didn’t work. Try again.');
      await this.remember({ salt, rounds: c.ROUNDS, wrapped: wrapped[0] }, a.data.token, key);
    };
    return { code, confirm };
  }

  async unlock(password: string) {
    const saved = await this.disk.get<Vault>('vault');
    let info: { salt: string; rounds: number } | undefined;
    try {
      const a = await this.call('/api/app/vault');
      if (a.data.exists) info = a.data;
    } catch (e) {
      if (!saved) throw e;
    }
    if (info) {
      const secret = await c.fromPassword(password, info.salt, info.rounds);
      const a = await this.call('/api/app/vault', { action: 'open', auth: secret.auth });
      if (!a.ok) throw new AppError(a.status === 401 ? 'That password isn’t right.' : a.data.error);
      return this.remember({ salt: info.salt, rounds: info.rounds, wrapped: a.data.wrapped }, a.data.token, await c.unwrap(secret, a.data.wrapped));
    }
    if (!saved) throw new AppError(OFFLINE);
    const key = await c.unwrap(await c.fromPassword(password, saved.salt, saved.rounds), saved.wrapped).catch(() => null);
    if (!key) throw new AppError('That password isn’t right.');
    await this.remember(saved, this.token, key);
  }

  /** Sets a new password, proving it's the owner with the recovery code or the current password. */
  async newPassword(proof: { code: string } | { password: string }, password: string) {
    let old: c.Secret;
    if ('code' in proof) old = await c.fromRecoveryCode(proof.code);
    else {
      const { data } = await this.call('/api/app/vault');
      old = await c.fromPassword(proof.password, data.salt, data.rounds);
    }
    const sent = 'code' in proof ? { recoveryAuth: old.auth } : { auth: old.auth };
    const opened = await this.call('/api/app/vault', { action: 'open', ...sent });
    const wrong = 'code' in proof ? 'That recovery code isn’t right.' : 'Your current password isn’t right.';
    if (!opened.ok) throw new AppError(opened.status === 401 ? wrong : opened.data.error);
    const salt = c.newSalt();
    const mine = await c.fromPassword(password, salt);
    const wrapped = await c.rewrap(old, opened.data.wrapped, mine);
    const a = await this.call('/api/app/vault', { action: 'reset', ...sent, next: { salt, rounds: c.ROUNDS, auth: mine.auth, wrapped } });
    if (!a.ok) throw new AppError(a.data.error || 'That didn’t work. Try again.');
    await this.remember({ salt, rounds: c.ROUNDS, wrapped }, a.data.token, await c.unwrap(mine, wrapped));
  }

  private async remember(vault: Vault, token: string | undefined, key: CryptoKey) {
    this.token = token;
    await this.disk.set({ vault, token, key, used: Date.now() });
    await this.enter(key);
  }

  private async enter(key: CryptoKey) {
    this.key = key;
    this.cursor = (await this.disk.get<number>('cursor')) ?? 0;
    this.rate = await this.disk.get('rate');
    await this.reload();
    this.to('open');
    void this.loadRate();
    await this.syncNow();
    await this.addDue();
  }

  /** Reads this device's records again (at the start, and when another tab saved something). */
  async reload() {
    const key = this.key;
    if (!key) return;
    for (const row of await this.disk.rows()) {
      if (this.rows.get(row.id)?.box === row.box) { this.rows.set(row.id, row); continue; }
      // A record that can't be opened is left out rather than blocking everything else.
      const doc = await c.decrypt<Doc>(key, row.id, row.box).catch(() => null);
      if (doc) { this.rows.set(row.id, row); this.docs.set(row.id, doc); }
    }
    this.changed();
  }

  async lock(signedOut = false) {
    // The island opens with this app's sign-in, so it closes with it.
    if (this.key) void this.call('/api/app/island', { close: true }).catch(() => {});
    this.key = undefined;
    this.docs.clear();
    this.rows.clear();
    if (signedOut) this.token = undefined;
    await this.disk.set({ key: undefined, ...(signedOut ? { token: undefined } : {}) });
    this.to('locked');
  }

  /** Forgets this device. Refused while something here hasn't reached the server. */
  async forget() {
    await this.syncNow();
    if ([...this.rows.values()].some((r) => r.dirty)) throw new AppError('Some changes haven’t been synced yet. Connect to the internet and try again.');
    await this.call('/api/app/vault', { action: 'close' }).catch(() => {});
    await this.lock(true);
    await this.disk.wipe();
    this.cursor = 0;
  }

  /** Today's dollar rate. Asked for again after ten minutes; offline, the last known one stays. */
  loadRate = async () => {
    if (Date.now() - this.ratedAt < 600_000) return;
    this.ratedAt = Date.now();
    try {
      const { ok, data } = await this.call('/api/app/rate');
      if (!ok || !(data.rate > 0)) throw new AppError('no rate');
      this.rate = { rate: data.rate, date: data.date };
      await this.disk.set({ rate: this.rate });
      this.changed();
    } catch {
      this.ratedAt = 0;
    }
  };

  used = () => this.disk.set({ used: Date.now() });
  async lockIfIdle(now = Date.now()) {
    if (this.status === 'open' && now - ((await this.disk.get<number>('used')) ?? 0) >= this.idleMs) await this.lock();
  }

  // ---- saving and syncing

  get = (id: string) => this.docs.get(id);
  get waiting() { return [...this.rows.values()].filter((r) => r.dirty).length; }

  async save(...docs: Doc[]) {
    if (!this.key) throw new AppError('Unlock the app first.');
    const rows: LocalRow[] = [];
    for (const d of docs) {
      const doc = { ...d, updated: d.updated === 1 ? 1 : Math.max(Date.now(), (this.docs.get(d.id)?.updated ?? 0) + 1) } as Doc;
      rows.push({ id: d.id, seq: this.rows.get(d.id)?.seq ?? 0, box: await c.encrypt(this.key, d.id, doc), dirty: true });
      this.docs.set(d.id, doc);
      this.rows.set(d.id, rows.at(-1)!);
    }
    await this.disk.putRows(rows);
    this.changed();
    this.onSaved?.();
    void this.syncNow();
  }
  remove = (doc: Doc) => this.save({ ...doc, deleted: true });

  async addDue() {
    if (this.status !== 'open') return;
    const due = dueEntries(this.settings.repeats, (id) => this.docs.has(id));
    if (due.length) await this.save(...due);
  }

  /** One sync at a time; a change made meanwhile starts another. */
  syncNow = (): Promise<void> => {
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      do {
        this.again = false;
        await this.syncOnce();
      } while (this.again && this.sync !== 'offline');
    })().finally(() => { this.running = undefined; });
    return this.running;
  };

  private async syncOnce() {
    if (!this.key) return;
    if (this.sync !== 'working') { this.sync = 'working'; this.changed(); }
    try {
      for (let round = 0; round < 5; round++) {
        await this.pullAll();
        if (!(await this.pushAll())) break;
      }
      this.sync = this.waiting ? 'offline' : 'synced';
    } catch {
      this.sync = 'offline';
    }
    if (this.key) this.changed();
  }

  private async records(body?: unknown) {
    const a = await this.call(`/api/app/records${body ? '' : `?since=${this.cursor}`}`, body);
    if (a.status === 401) { await this.lock(true); throw new AppError('signed out'); }
    if (!a.ok) throw new AppError('sync failed');
    return a.data;
  }

  private async pullAll() {
    for (let more = true; more;) {
      const page = await this.records();
      const key = this.key;
      if (!key) return;
      const keep: LocalRow[] = [];
      for (const r of page.rows as { id: string; seq: number; box: string }[]) {
        const mine = this.rows.get(r.id);
        if (mine && mine.seq >= r.seq) continue;
        const theirs = await c.decrypt<Doc>(key, r.id, r.box).catch(() => null);
        if (!theirs) continue;
        const now = this.rows.get(r.id); // may have been edited while this one was being opened
        const ours = this.docs.get(r.id);
        if (now?.dirty && ours && ours.updated > theirs.updated) keep.push({ ...now, seq: r.seq });
        else { keep.push({ ...r, dirty: false }); this.docs.set(r.id, theirs); }
        this.rows.set(r.id, keep.at(-1)!);
      }
      if (keep.length) await this.disk.putRows(keep);
      if (page.next !== this.cursor) await this.disk.set({ cursor: page.next });
      this.cursor = page.next;
      more = page.more;
    }
  }

  /** True when another device changed something first, so everything has to be fetched again. */
  private async pushAll(): Promise<boolean> {
    let behind = false;
    const dirty = [...this.rows.values()].filter((r) => r.dirty);
    while (dirty.length) {
      const batch: LocalRow[] = [];
      for (let size = 0; dirty.length && batch.length < 50 && (!batch.length || size + dirty[0].box.length < 500_000);) {
        size += dirty[0].box.length;
        batch.push(dirty.shift()!);
      }
      const { seqs } = await this.records({ rows: batch.map(({ id, seq, box }) => ({ id, seq, box })) });
      const keep: LocalRow[] = [];
      batch.forEach((sent, i) => {
        if (seqs[i] <= 0) { behind ||= seqs[i] === 0; return; }
        const now = this.rows.get(sent.id);
        if (!now) return;
        keep.push({ ...now, seq: seqs[i], dirty: now.box !== sent.box });
        this.rows.set(sent.id, keep.at(-1)!);
      });
      if (keep.length) await this.disk.putRows(keep);
    }
    return behind;
  }
}
