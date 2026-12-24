import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SILENCE } from '../../pwa/library';
import { LATE, useConnection } from './connection';
import { useKeptFocus } from './keepFocus';
import { Reload } from './Progress';
import { texts } from './texts';

/**
 * In place of a page whose script is on its way: a quiet screen, a word when it takes its time, a button when it does not come. A second try that is refused
 * offers to load the page again first: its script can be gone from the site. So does a silence: a browser does not ask twice for a script that it still waits
 * for, only a new page does. `load` is asked for at once, and again when the connection is back. `children`: the way out of the page.
 */
export function Awaited({ load, children }: { load(): Promise<unknown>; children?: ComponentChildren }) {
  const [state, setState] = useState<'soon' | 'late' | 'silent' | 'failed'>('soon');
  const [again, setAgain] = useState(false);
  /** The attempt under way: whether the page has come. */
  const work = useRef<Promise<boolean> | null>(null);
  const left = useRef(false);
  const silence = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { box } = useKeptFocus();
  const ask = () => {
    setState((now) => (now === 'soon' ? now : 'late'));
    clearTimeout(silence.current);
    // An answer that still comes is taken.
    silence.current = setTimeout(() => setState('silent'), SILENCE);
    const own = load().then(() => true, (error: unknown) => {
      console.error(error);
      setState('failed');
      return false;
    }).finally(() => {
      if (work.current !== own) return;
      work.current = null;
      clearTimeout(silence.current);
    });
    work.current = own;
  };
  useEffect(() => {
    ask();
    const timer = setTimeout(() => setState((now) => (now === 'soon' ? 'late' : now)), LATE);
    return () => {
      left.current = true;
      clearTimeout(timer);
      clearTimeout(silence.current);
    };
  }, []);
  // An attempt under way can have begun without the connection, and be about to fail: another one then follows it, if the player still waits here.
  const follow = (begun?: () => void) => {
    if (!work.current) return ask();
    void work.current.then((came) => {
      if (came || left.current || work.current) return;
      begun?.();
      ask();
    });
  };
  const { asked } = useConnection(follow);
  // At a first visit, the worker can hold the files and not the page yet: a script asked for without a connection at that moment fails, and is there once it does.
  useEffect(() => {
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const taken = () => follow();
    workers?.addEventListener('controllerchange', taken);
    return () => workers?.removeEventListener('controllerchange', taken);
  }, []);
  const failed = state === 'failed' || state === 'silent';
  return (
    <main class="page" aria-busy={!failed}>
      {children}
      <div class="loading" ref={box} tabIndex={-1}>
        {failed ? (
          <Reload
            message={again ? texts.stillBroken : texts.brokenPage}
            reloadFirst={again || state === 'silent'}
            onAgain={() => {
              asked();
              setAgain(true);
              ask();
            }}
          />
        ) : <p role="status">{state === 'late' && texts.loadingPage}</p>}
      </div>
    </main>
  );
}
