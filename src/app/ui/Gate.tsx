// Before the app opens: the first password, unlocking, and the recovery code.
import { useState, type FormEvent, type ReactNode } from 'react';
import type { Store } from '../vault/store';
import { Field, Icon, Problem, useWork } from './parts';

export const MIN_PASSWORD = 10;
const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="gate"><div className="card pad"><span className="mark"><Icon name="lock" size={24} /></span><h1>{title}</h1>{children}</div></main>
);
const submit = (work: () => void) => (e: FormEvent) => { e.preventDefault(); work(); };

export function PasswordPair({ value, onChange }: { value: [string, string]; onChange: (v: [string, string]) => void }) {
  const [a, b] = value;
  return (
    <>
      <Field label="New password" hint={`At least ${MIN_PASSWORD} characters. A few random words are easy to remember.`}>
        <input type="password" autoComplete="new-password" value={a} onChange={(e) => onChange([e.target.value, b])} />
      </Field>
      <Field label="The same password again"><input type="password" autoComplete="new-password" value={b} onChange={(e) => onChange([a, e.target.value])} /></Field>
    </>
  );
}
export const checkPair = ([a, b]: [string, string]) => {
  if (a.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
  if (a !== b) throw new Error('The two passwords are different.');
};

function Setup({ store }: { store: Store }) {
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const [ready, setReady] = useState<Awaited<ReturnType<Store['prepare']>>>();
  const [kept, setKept] = useState(false);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useWork();
  if (!ready) {
    return (
      <Page title="Choose a password">
        <p>It locks your spending. Nobody else can read it, not even the website.</p>
        <form onSubmit={submit(() => run(async () => { checkPair(pair); setReady(await store.prepare(pair[0])); }))}>
          <PasswordPair value={pair} onChange={setPair} />
          {error && <Problem text={error} />}
          <button className="main" disabled={busy}>{busy ? 'One moment…' : 'Continue'}</button>
        </form>
      </Page>
    );
  }
  return (
    <Page title="Keep this recovery code">
      <p>If you forget your password, this code is the only way back in. Write it on paper or keep it in a password manager.</p>
      <p className="code">{ready.code}</p>
      <button type="button" className="quiet" onClick={() => navigator.clipboard.writeText(ready.code).then(() => setCopied(true), () => {})}>
        <Icon name={copied ? 'check' : 'copy'} size={18} />{copied ? 'Copied' : 'Copy'}
      </button>
      <label className="tick"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} /> I’ve saved the code somewhere safe</label>
      {error && <Problem text={error} />}
      <button type="button" className="main" disabled={!kept || busy} onClick={() => run(ready.confirm)}>{busy ? 'One moment…' : 'Open the app'}</button>
    </Page>
  );
}

function Unlock({ store }: { store: Store }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const { busy, error, run, setError } = useWork();
  if (code !== null) {
    return (
      <Page title="Set a new password">
        <form onSubmit={submit(() => run(async () => { checkPair(pair); await store.newPassword({ code }, pair[0]); }))}>
          <Field label="Recovery code"><input value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value)} autoFocus /></Field>
          <PasswordPair value={pair} onChange={setPair} />
          {error && <Problem text={error} />}
          <button className="main" disabled={busy}>{busy ? 'One moment…' : 'Save and open'}</button>
          <button type="button" className="text" onClick={() => { setCode(null); setError(''); }}>Back to password</button>
        </form>
      </Page>
    );
  }
  return (
    <Page title="Unlock">
      <form onSubmit={submit(() => run(() => store.unlock(password)))}>
        <Field label="Password"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus /></Field>
        {error && <Problem text={error} />}
        <button className="main" disabled={busy || !password}>{busy ? 'Opening…' : 'Unlock'}</button>
        <button type="button" className="text" onClick={() => { setCode(''); setError(''); }}>I forgot my password</button>
      </form>
    </Page>
  );
}

export function Gate({ store }: { store: Store }) {
  if (store.status === 'setup') return <Setup store={store} />;
  if (store.status === 'locked') return <Unlock store={store} />;
  if (store.status === 'owner-only') {
    return (
      <Page title="Sign in first">
        <p>This is a private app. To set it up, sign in to your website admin with GitHub, then come back here.</p>
        <a className="main" href="/keystatic" target="_top">Open the website admin</a>
        <button type="button" className="text" onClick={() => store.start()}>I’ve signed in</button>
      </Page>
    );
  }
  if (store.status === 'unreachable') {
    return (
      <Page title="Can’t connect">
        <p>The app can’t reach its storage. Check your internet, then try again.</p>
        <button type="button" className="main" onClick={() => store.start()}>Try again</button>
      </Page>
    );
  }
  return <main className="gate" aria-busy="true" />;
}
