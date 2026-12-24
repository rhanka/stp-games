import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LATE, useConnection } from './connection';
import { Reload } from './Progress';
import { texts } from './texts';

/**
 * In place of a page whose script is on its way: a quiet screen, a word when it takes its time, a button when it does not come. `load` is
 * asked for at once, and again when the connection is back. `children`: the way out of the page.
 */
export function Awaited({ load, children }: { load(): Promise<unknown>; children?: ComponentChildren }) {
  const [state, setState] = useState<'soon' | 'late' | 'failed'>('soon');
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
        {state === 'failed' ? <Reload message={texts.brokenPage} onAgain={ask} /> : <p role="status">{state === 'late' && texts.loadingPage}</p>}
      </div>
    </main>
  );
}
