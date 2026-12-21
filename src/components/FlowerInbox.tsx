import { useEffect, useState } from 'react';

type Page = { more: boolean; photos: { id: string; image: string; at: number }[] };

export function FlowerInbox() {
  const [page, setPage] = useState<Page>();
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setPage(undefined);
    setError('');
    fetch('/api/flower-photos?offset=' + offset, { signal: controller.signal, cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error(res.status === 403 ? 'Sign in as the site owner to view photos.' : 'Inbox unavailable.');
        setPage(await res.json());
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [offset, refresh]);

  async function remove(id: string) {
    if (!confirm('Permanently delete this photo?')) return;
    const result = await fetch('/api/flower-photos?id=' + id, { method: 'DELETE' }).catch(() => null);
    if (!result?.ok) return setError('Could not delete photo.');
    setOffset(0);
    setRefresh(n => n + 1);
  }

  return <section>
    <p>Private photos expire after 30 days. No GitHub save is needed.</p>
    <p role="status">{error || (!page ? 'Loading…' : !page.photos.length ? 'No photos here yet.' : '')}</p>
    {page?.photos.map(({ id, at, image }) => <figure key={id}>
      <img style={{ width: '100%', maxWidth: 480 }} alt="Flower applicant" src={'data:image/jpeg;base64,' + image} />
      <figcaption>{new Date(at).toLocaleString()} <button type="button" onClick={() => remove(id)}>Delete</button></figcaption>
    </figure>)}
    <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
    <button type="button" disabled={!offset} onClick={() => setOffset(offset - 4)}>Previous</button>
    <button type="button" onClick={() => setRefresh(n => n + 1)}>Refresh</button>
    <button type="button" disabled={!page?.more} onClick={() => setOffset(offset + 4)}>Next</button>
    </div>
  </section>;
}
