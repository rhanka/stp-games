import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SILENCE } from '../../pwa/library';
import { LATE, useConnection, useWorkerTaking } from './connection';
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
  /** The attempt under way is one that the player has asked for. */
  const byPlayer = useRef(false);
  const ask = (pressed = false) => {
    byPlayer.current = pressed;
    setState((now) => (now === 'soon' ? now : 'late'));
    clearTimeout(silence.current);
    // An answer that still comes is taken.
    silence.current = setTimeout(() => setState('silent'), SILENCE);
    const own = load().then(() => true, (error: unknown) => {
      console.error(error);
      return false;
    }).then((came) => {
      if (work.current !== own || left.current) return came; // another attempt says how it goes
      work.current = null;
      clearTimeout(silence.current);
      if (!came) setState('failed');
      return came;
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
  useWorkerTaking(() => {
    if (!work.current || !byPlayer.current) follow(); // whoever has just pressed the button is not followed by another try
  });
  const failed = state === 'failed' || state === 'silent';
  return (
    <main class="page" aria-busy={!failed}>
      {children}
      <div class="loading" ref={box} tabIndex={-1}>
        {failed ? (
          <Reload
            message={state === 'silent' ? texts.slowPage : again ? texts.stillBroken : texts.brokenPage}
            reloadFirst={again || state === 'silent'}
            onAgain={() => {
              asked();
              setAgain(true);
              ask(true);
            }}
          />
        ) : <p role="status">{state === 'late' && texts.loadingPage}</p>}
      </div>
    </main>
  );
}
