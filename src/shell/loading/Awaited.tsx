import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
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
  const ask = () => {
    setState((now) => (now === 'failed' ? 'late' : now));
    load().catch((error: unknown) => {
      console.error(error);
      setState('failed');
    });
  };
  useEffect(() => {
    ask();
    const timer = setTimeout(() => setState((now) => (now === 'soon' ? 'late' : now)), LATE);
    return () => clearTimeout(timer);
  }, []);
  useConnection(ask);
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
