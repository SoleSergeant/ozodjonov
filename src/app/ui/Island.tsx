// "My 2027", the whole page at /island, inside the app. The app's own sign-in opens it.
import { useEffect, useState } from 'react';
import { useApp } from './context';
import { Problem } from './parts';

/** Stays loaded once opened, so a half-written line survives a look at another tab. */
export function Island({ shown }: { shown: boolean }) {
  const { store } = useApp();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const renew = async () => {
    setError('');
    try {
      await store.ask('/api/app/island', {});
      setReady(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (!shown) return;
    void renew();
    const again = () => { if (document.visibilityState === 'visible') void renew(); };
    const timer = setInterval(again, 45 * 60_000);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, [shown]);
  if (!shown && !ready) return null;
  return (
    <div className="island" hidden={!shown}>
      {ready ? <iframe src="/island" title="My 2027" />
        : error ? <div className="card pad"><Problem text={error} /><button type="button" className="quiet" onClick={renew}>Try again</button></div>
        : <p className="dim">Opening your island…</p>}
    </div>
  );
}
