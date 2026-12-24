import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { LATE, useConnection } from './connection';
import { Reload } from './Progress';
import { texts } from './texts';

/**
 * In place of a page whose script is on its way: a quiet screen, a word when it takes its time, a button when it does not come. A second try that is refused
 * offers to load the page again first: its script can be gone from the site. `load` is asked for at once, and again when the connection is back. `children`: the way out of the page.
 */
export function Awaited({ load, children }: { load(): Promise<unknown>; children?: ComponentChildren }) {
  const [state, setState] = useState<'soon' | 'late' | 'failed'>('soon');
  const [again, setAgain] = useState(false);
  const work = useRef<Promise<void> | null>(null);
  const ask = () => {
    setState((now) => (now === 'failed' ? 'late' : now));
    const own = load().then(() => {}, (error: unknown) => {
      console.error(error);
      setState('failed');
    }).finally(() => {
      if (work.current === own) work.current = null;
    });
    work.current = own;
  };
  useEffect(() => {
    ask();
    const timer = setTimeout(() => setState((now) => (now === 'soon' ? 'late' : now)), LATE);
    return () => clearTimeout(timer);
  }, []);
  // An attempt under way can have begun without the connection, and be about to fail: another one follows it.
  useConnection(() => void (work.current ? work.current.then(() => work.current ?? ask()) : ask()));
  return (
    <main class="page" aria-busy={state !== 'failed'}>
      {children}
      <div class="loading">
        {state === 'failed' ? (
          <Reload
            message={again ? texts.stillBroken : texts.brokenPage}
            reloadFirst={again}
            onAgain={() => {
              setAgain(true);
              ask();
            }}
          />
        ) : <p role="status">{state === 'late' && texts.loadingPage}</p>}
      </div>
    </main>
  );
}
