// The guestbook and film suggestions inside /keystatic, read from /api/inbox.
import { useEffect, useState, type ReactNode } from 'react';

type Entry = { id: string; name: string; place: string; message: string; at: number };
type Suggestion = {
  id: string; kind: 'movie' | 'tv' | 'text'; title: string; year: string; poster: string | null;
  count: number; last: number; notes: { note: string; name: string; at: number }[];
};

const when = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function useInbox<T>(box: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  async function call(init?: RequestInit) {
    const res = await fetch('/api/inbox?box=' + box, { cache: 'no-store', ...init });
    if (!res.ok) {
      throw new Error(res.status === 403
        ? 'Your sign-in has run out, or this isn’t the owner’s account. Reload the page and sign in again.'
        : 'The inbox can’t be reached. Try again in a moment.');
    }
    return res.json();
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const load = () => run(async () => setData(await call()));
  const act = (action: string, id: string) =>
    run(async () => {
      await call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ box, action, id }) });
      setData(await call());
    });
  useEffect(() => { load(); }, []);
  return { data, error, busy, load, act };
}

// Styles are in src/admin/theme.css.
function Frame({ intro, error, busy, loaded, load, children }: { intro: string; error: string; busy: boolean; loaded: boolean; load: () => void; children: ReactNode }) {
  return (
    <section className="inbox">
      <p>{intro} Changes here happen straight away; you don’t need to press Save.</p>
      <button type="button" disabled={busy} onClick={load}>Refresh</button>
      {(error || (busy && !loaded)) && <p role="status">{error || 'Loading…'}</p>}
      {children}
    </section>
  );
}

export function GuestbookInbox() {
  const { data, error, busy, load, act } = useInbox<{ pending: Entry[]; approved: Entry[] }>('guestbook');
  const group = (title: string, items: Entry[], none: string, waiting: boolean) => (
    <div className="group">
      <h3>{title} ({items.length})</h3>
      <div className="items">
        {items.length === 0 && <p className="none">{none}</p>}
        {items.map((e) => (
          <article key={e.id}>
            <p>{e.message}</p>
            <p className="quiet">{[e.name, e.place, when(e.at)].filter(Boolean).join(', ')}</p>
            <div className="actions">
              {waiting && <button type="button" className="go" disabled={busy} onClick={() => act('approve', e.id)}>Approve</button>}
              <button type="button" disabled={busy} onClick={() => confirm(`Delete the message from ${e.name}?`) && act('delete', e.id)}>Delete</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
  return (
    <Frame intro="Messages visitors left in your guestbook. A message is public only after you approve it." {...{ error, busy, load }} loaded={!!data}>
      {data && group('Waiting for you', data.pending, 'No new messages.', true)}
      {data && group('On your site', data.approved, 'Nothing approved yet.', false)}
    </Frame>
  );
}

export function SuggestionInbox() {
  const { data, error, busy, load, act } = useInbox<{ suggestions: Suggestion[] }>('suggestions');
  return (
    <Frame intro="Films visitors think you should watch, newest first. Only you can see these." {...{ error, busy, load }} loaded={!!data}>
      {data && (
        <div className="items">
          {data.suggestions.length === 0 && <p className="none">No suggestions yet.</p>}
          {data.suggestions.map((s) => (
            <article key={s.id} className="film">
              {s.poster && <img src={s.poster} alt="" width={76} height={114} loading="lazy" />}
              <div>
                <h3>
                  {s.kind === 'text' ? s.title : <a href={`https://www.themoviedb.org/${s.kind}/${s.id.split('-')[1]}`} target="_blank" rel="noopener">{s.title}</a>}
                  {s.year && ` (${s.year})`}
                </h3>
                <p className="quiet">Suggested by {s.count} {s.count === 1 ? 'person' : 'people'}, last on {when(s.last)}</p>
                {s.notes.map((n, i) => <p key={i}>{n.note && `“${n.note}” `}<span className="quiet">{n.name || 'Anonymous'}, {when(n.at)}</span></p>)}
                <button type="button" disabled={busy} onClick={() => confirm(`Delete the suggestion “${s.title}”?`) && act('delete', s.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </Frame>
  );
}
