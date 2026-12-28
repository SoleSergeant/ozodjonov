// Movies, suggestions and blog posts.
import { useEffect, useRef, useState } from 'react';
import type { Draft } from '../money/types';
import { toDate } from '../money/types';
import { useApp, type Site } from './context';
import { newId } from './Money';
import { Field, Icon, Problem, Sheet, Toggle, useWork } from './parts';

type Pick = { id: string; kind: 'movie' | 'tv' | 'text'; title: string; year: string; poster: string | null; seen?: boolean };
const shortDate = (day: string) => toDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function Status({ publish = true }: { publish?: boolean }) {
  const { site, siteError, loadSite } = useApp();
  if (siteError) return <div className="card pad"><Problem text={siteError} /><button type="button" className="quiet" onClick={loadSite}>Try again</button></div>;
  if (!site) return <p className="dim" role="status">Loading…</p>;
  if (publish && !site.canPublish) return <p className="notice">To publish from this device, <a href="/keystatic" target="_top">sign in to the website admin</a> with GitHub first.</p>;
  return null;
}
const Poster = ({ src, title }: { src: string | null; title: string }) => (src ? <img src={src} alt="" loading="lazy" /> : <span className="noposter">{title}</span>);
const Stars = ({ value }: { value: number }) => <span className="stars" role="img" aria-label={value ? `${value} out of 5` : 'Not rated'}><i style={{ width: `${value * 20}%` }} /></span>;

export function Movies() {
  const { store, site, setSite, today, to, go, toast } = useApp();
  const from = to.startsWith('movies/') ? site?.suggestions.find((s) => s.id === to.slice(7)) : undefined;
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Pick[] | null>(null);
  const [film, setFilm] = useState<Pick | null>(null);
  const [form, setForm] = useState({ rating: 0, watched: today, verdict: '', rewatch: false, uzbek: false, series: false });
  const { busy, error, run } = useWork();
  const finding = useWork();
  const choose = (p: Pick) => { setFilm(p); setResults(null); setQ(''); setForm({ rating: 0, watched: today, verdict: '', rewatch: !!p.seen, uzbek: false, series: p.kind === 'tv' }); };
  useEffect(() => { if (from) choose(from); }, [from?.id]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    let old = false;
    const t = setTimeout(() => finding.run(async () => {
      const r = await store.ask<{ results: Pick[] }>(`/api/app/site?q=${encodeURIComponent(q.trim())}`);
      if (!old) setResults(r.results);
    }), 350);
    return () => { old = true; clearTimeout(t); };
  }, [q]);
  const add = () => run(async () => {
    const title = film!.title.trim();
    await store.ask('/api/app/site', { action: 'film', suggestion: from?.id, film: { title, released: Number(film!.year) || undefined, ...form, rating: form.rating ? String(form.rating) : '' } });
    if (site) {
      setSite({
        ...site, suggestions: site.suggestions.filter((s) => s.id !== from?.id),
        films: [{ title, watched: form.watched, rating: form.rating, poster: film!.poster }, ...site.films].sort((a, b) => b.watched.localeCompare(a.watched)),
      });
    }
    setFilm(null);
    toast(`${title} was added. It appears on your site in a few minutes`);
    go('movies');
  });
  return (
    <div className="home">
      <div>
        <header className="bar"><h1>Add a movie</h1></header>
        <Status />
        <div className="card pad form">
          <label className="search"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" aria-label="Search for a film or series" /></label>
          {finding.error && <Problem text={finding.error} />}
          {q.trim().length > 1 && (
            <div className="results">
              {results?.map((r) => <button key={r.id} type="button" onClick={() => choose(r)}><Poster src={r.poster} title={r.title} /><span className="grow"><b>{r.title}</b><small>{[r.year, r.kind === 'tv' ? 'series' : '', r.seen ? 'already in your diary' : ''].filter(Boolean).join(', ')}</small></span></button>)}
              {results && <button type="button" onClick={() => choose({ id: '', kind: 'text', title: q.trim(), year: '', poster: null })}><span className="grow"><b>Use “{q.trim()}” as the title</b><small>For films that aren’t in the list</small></span></button>}
              {!results && !finding.error && <p className="dim">Searching…</p>}
            </div>
          )}
          {film && !(q.trim().length > 1) && (
            <form className="form" onSubmit={(e) => { e.preventDefault(); void add(); }}>
              <div className="film">
                <Poster src={film.poster} title={film.title} />
                <div className="form">
                  {film.kind === 'text' ? (
                    <><Field label="Title"><input value={film.title} onChange={(e) => setFilm({ ...film, title: e.target.value })} /></Field>
                      <Field label="Year"><input inputMode="numeric" maxLength={4} value={film.year} onChange={(e) => setFilm({ ...film, year: e.target.value })} /></Field></>
                  ) : <div><h2>{film.title}</h2><p className="dim">{film.year}</p></div>}
                  <label className="rate"><span>Your rating{form.rating ? `: ${form.rating}` : ''}</span>
                    <span className="stars big"><i style={{ width: `${form.rating * 20}%` }} /><input type="range" min={0} max={5} step={0.5} value={form.rating} aria-valuetext={form.rating ? `${form.rating} out of 5` : 'Not rated'} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} /></span>
                  </label>
                  <Field label="Watched"><input type="date" value={form.watched} max={today} required onChange={(e) => setForm({ ...form, watched: e.target.value })} /></Field>
                </div>
              </div>
              <Field label="Verdict, in one sentence"><input value={form.verdict} maxLength={300} onChange={(e) => setForm({ ...form, verdict: e.target.value })} /></Field>
              <div className="toggles">
                <Toggle label="Rewatch" checked={form.rewatch} onChange={(rewatch) => setForm({ ...form, rewatch })} />
                <Toggle label="Uzbek cinema" checked={form.uzbek} onChange={(uzbek) => setForm({ ...form, uzbek })} />
                <Toggle label="Series" checked={form.series} onChange={(series) => setForm({ ...form, series })} />
              </div>
              {error && <Problem text={error} />}
              <div className="actions"><button className="main" disabled={busy || !film.title.trim() || !form.watched}>{busy ? 'Adding…' : 'Add to website'}</button><span className="dim">Appears in a few minutes</span></div>
            </form>
          )}
          {!film && q.trim().length < 2 && <p className="dim">Find the film or series you watched. The poster and year are filled in for you.</p>}
        </div>
      </div>
      {site && (
        <div>
          <h3 className="head">In your diary<a className="link" href="https://movie.ozodjonov.com" target="_blank" rel="noopener">See all</a></h3>
          <div className="posters">{site.films.slice(0, 9).map((f) => <figure key={f.title + f.watched}><Poster src={f.poster} title={f.title} /><figcaption className="sr">{f.title}</figcaption>{f.rating > 0 && <Stars value={f.rating} />}</figure>)}</div>
        </div>
      )}
    </div>
  );
}

export function Suggestions() {
  const { store, site, setSite, go, toast } = useApp();
  const [asked, setAsked] = useState<Site['suggestions'][number] | null>(null);
  const { busy, error, run } = useWork();
  const remove = () => run(async () => {
    await store.ask('/api/app/site', { action: 'delete-suggestion', suggestion: asked!.id });
    setSite({ ...site!, suggestions: site!.suggestions.filter((s) => s.id !== asked!.id) });
    setAsked(null);
    toast('Suggestion deleted');
  });
  return (
    <div className="middle">
      <header className="bar"><h1>Suggestions</h1></header>
      <Status />
      {site?.suggestions.length === 0 && <div className="card pad empty"><h3>No suggestions yet</h3><p>Films that visitors recommend on your movie page will appear here.</p></div>}
      {site?.suggestions.map((s) => (
        <article key={s.id} className="card pad film suggestion">
          <Poster src={s.poster} title={s.title} />
          <div className="grow">
            <h2>{s.title}</h2>
            <p className="dim">{[s.year, `${s.count} ${s.count === 1 ? 'person' : 'people'}`].filter(Boolean).join(', ')}</p>
            {s.notes.map((n, i) => <p key={i} className="said">{n.note && `“${n.note}” `}<span className="dim">{n.name || 'Anonymous'}</span></p>)}
            <div className="actions"><button type="button" className="soft" onClick={() => go(`movies/${s.id}`)}>I watched it</button><button type="button" className="text" onClick={() => setAsked(s)}>Delete</button></div>
          </div>
        </article>
      ))}
      {asked && <Sheet title="Delete this suggestion?" onClose={() => setAsked(null)}><p>{asked.title} and its notes will be gone for good.</p>{error && <Problem text={error} />}<div className="actions"><button type="button" className="danger solid" disabled={busy} onClick={remove}>Delete</button><button type="button" className="text" onClick={() => setAsked(null)}>Keep it</button></div></Sheet>}
    </div>
  );
}

export function Blog() {
  const { store, site, go, to, today } = useApp();
  const id = to.startsWith('blog/') ? to.slice(5) : '';
  if (id) return <Editor key={id} id={id} />;
  return (
    <div className="middle">
      <header className="bar"><h1>Blog</h1><button type="button" className="main small" onClick={() => go(`blog/${newId()}`)}><Icon name="plus" size={20} />New post</button></header>
      <Status />
      {store.drafts.length > 0 && <><h3 className="head">Drafts</h3><div className="card">{store.drafts.map((d) => <button key={d.id} type="button" className="row" onClick={() => go(`blog/${d.id}`)}><span className="grow"><b>{d.title || 'Untitled'}</b><small>Changed {new Date(d.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Only you can see it</small></span><Icon name="chevron-right" size={18} /></button>)}</div></>}
      {site && <><h3 className="head">On your site</h3><div className="card">{site.posts.map((p) => <a key={p.slug} className="row" target="_blank" rel="noopener" href={p.draft ? `/keystatic` : `https://blog.ozodjonov.com/${p.slug}`}><span className="grow"><b>{p.title}</b><small>{p.draft ? 'Hidden draft in the website admin' : shortDate(p.date)}</small></span></a>)}</div><p className="dim foot">To change a published post, open it in <a href="/keystatic" target="_top">the website admin</a>.</p></>}
      {!store.drafts.length && !site && <p className="dim">{shortDate(today)}</p>}
    </div>
  );
}

const TOOLS: [string, string, (s: string) => [string, string]][] = [
  ['h-2', 'Heading', () => ['\n## ', '']], ['bold', 'Bold', () => ['**', '**']], ['italic', 'Italic', () => ['*', '*']],
  ['link', 'Link', () => ['[', '](https://)']], ['quote', 'Quote', () => ['\n> ', '']], ['list', 'List', () => ['\n- ', '']],
];
function Editor({ id }: { id: string }) {
  const { store, today, go, toast, site, setSite } = useApp();
  const [d, setD] = useState<Draft>(() => {
    const old = store.get(id);
    return old?.type === 'draft' && !old.deleted ? old : { type: 'draft', id, title: '', description: '', date: today, tags: [], body: '', updated: 0 };
  });
  const [tags, setTags] = useState(d.tags.join(', '));
  const [saved, setSaved] = useState(true);
  const [html, setHtml] = useState<string | null>(null);
  const [ask, setAsk] = useState<'publish' | 'delete' | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const waiting = useRef<Draft | null>(null);
  const { busy, error, run } = useWork();
  const flush = async () => { const w = waiting.current; if (w) { waiting.current = null; await store.save(w); } setSaved(true); };
  const set = (change: Partial<Draft>) => { const next = { ...d, ...change }; setD(next); waiting.current = next; setSaved(false); };
  useEffect(() => { if (saved) return; const t = setTimeout(flush, 700); return () => clearTimeout(t); }, [d]);
  useEffect(() => () => { if (waiting.current) void store.save(waiting.current); }, []);
  const wrap = (f: (s: string) => [string, string]) => {
    const t = area.current!;
    const { selectionStart: a, selectionEnd: b } = t;
    const [before, after] = f(d.body.slice(a, b));
    set({ body: d.body.slice(0, a) + before + d.body.slice(a, b) + after + d.body.slice(b) });
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(a + before.length, b + before.length); });
  };
  const preview = () => run(async () => {
    const [{ marked }, { default: clean }] = await Promise.all([import('marked'), import('dompurify')]);
    setHtml(clean.sanitize(await marked.parse(d.body)));
  });
  const publish = () => run(async () => {
    await flush();
    const { slug } = await store.ask<{ slug: string }>('/api/app/site', { action: 'post', post: d });
    if (store.get(id)) await store.remove(store.get(id)!);
    if (site) setSite({ ...site, posts: [{ slug, title: d.title.trim(), date: d.date, draft: false }, ...site.posts] });
    toast('Published. It appears on your blog in a few minutes');
    go('blog');
  });
  const empty = !d.title.trim() || !d.body.trim();
  return (
    <div className="middle editor">
      <header className="bar"><button type="button" className="icon" aria-label="Back to Blog" onClick={() => go('blog')}><Icon name="chevron-left" size={26} /></button>
        <span className="dim grow" role="status">{!store.get(id) && saved ? 'New draft' : saved ? 'Draft saved' : 'Saving…'}</span>
        <button type="button" className="quiet" onClick={() => (html === null ? preview() : setHtml(null))}><Icon name={html === null ? 'eye' : 'pencil'} size={19} />{html === null ? 'Preview' : 'Edit'}</button>
        <button type="button" className="main small" disabled={empty} onClick={() => setAsk('publish')}>Publish</button></header>
      {html !== null ? <article className="card pad prose"><h1>{d.title || 'Untitled'}</h1><div dangerouslySetInnerHTML={{ __html: html }} /></article> : (
        <div className="card pad form">
          <input className="title" value={d.title} maxLength={160} placeholder="Title" aria-label="Title" onChange={(e) => set({ title: e.target.value })} />
          <div className="tools" role="toolbar" aria-label="Formatting">{TOOLS.map(([icon, label, f]) => <button key={icon} type="button" className="icon" title={label} aria-label={label} onClick={() => wrap(f)}><Icon name={icon} size={21} /></button>)}</div>
          <textarea ref={area} value={d.body} placeholder="Write your post" aria-label="Post" onChange={(e) => set({ body: e.target.value })} />
        </div>
      )}
      <div className="card pad form">
        <Field label="Description" hint="One sentence shown in previews."><input value={d.description} maxLength={300} onChange={(e) => set({ description: e.target.value })} /></Field>
        <div className="two">
          <Field label="Tags" hint="Separate them with commas."><input value={tags} onChange={(e) => { setTags(e.target.value); set({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }); }} /></Field>
          <Field label="Date"><input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        </div>
        {store.get(id) ? <button type="button" className="text left" onClick={() => setAsk('delete')}>Delete this draft</button> : null}
      </div>
      {error && !ask && <Problem text={error} />}
      {ask === 'publish' && <Sheet title="Publish this post?" onClose={() => setAsk(null)}><p>“{d.title.trim()}” will be public on your blog in a few minutes.</p>{error && <Problem text={error} />}<div className="actions"><button type="button" className="main" disabled={busy} onClick={publish}>{busy ? 'Publishing…' : 'Publish'}</button><button type="button" className="text" onClick={() => setAsk(null)}>Not yet</button></div></Sheet>}
      {ask === 'delete' && <Sheet title="Delete this draft?" onClose={() => setAsk(null)}><p>It will be deleted on all your devices.</p><div className="actions"><button type="button" className="danger solid" onClick={() => run(async () => { await flush(); await store.remove(store.get(id)!); go('blog'); })}>Delete</button><button type="button" className="text" onClick={() => setAsk(null)}>Keep it</button></div></Sheet>}
    </div>
  );
}
