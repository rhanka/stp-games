import './loading.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SILENCE } from '../../pwa/library';
import { isOutdated } from '../../pwa/outdated';
import { LATE, useConnection, useWorkerTaking } from './connection';
import { useKeptFocus } from './keepFocus';
import { Reload } from './Progress';
import { texts } from './texts';
import { Trying, Waiting } from './Waiting';

/**
 * In place of a page whose script is on its way: a quiet screen, a word when it takes its time, a button when it does not come. A second try that is refused
 * offers to load the page again first: its script can be gone from the site. So does a silence: a browser does not ask twice for a script that it still waits
 * for, only a new page does. When the site has another version than this page, no try can help: only the reload is offered. `load` is asked for at once, and again when the connection is back. `children`: the way out of the page.
 */
export function Awaited({ load, children }: { load(): Promise<unknown>; children?: ComponentChildren }) {
  const [state, setState] = useState<'soon' | 'late' | 'silent' | 'failed'>('soon');
  const [again, setAgain] = useState(false);
  /** The site has another version: its file is not there for this page any more. */
  const [outdated, setOutdated] = useState(false);
  /** The page tries again by itself, behind the words of the failure and their buttons, which stay. */
  const [trying, setTrying] = useState(false);
  /** It has done so since the player asked. */
  const [tried, setTried] = useState(false);
  /** The attempt under way: whether the page has come. */
  const work = useRef<Promise<boolean> | null>(null);
  const left = useRef(false);
  const silence = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { box } = useKeptFocus();
  /** The attempt under way is one that the player has asked for. */
  const byPlayer = useRef(false);
  /** Since when the player waits without a word. */
  const since = useRef(0);
  /** `follows`: right after an attempt that has failed under a connection that comes and goes. The player has waited since the first one. */
  const ask = ({ pressed = false, follows = false } = {}) => {
    byPlayer.current = pressed;
    if (!follows) since.current = performance.now();
    const time = SILENCE - (performance.now() - since.current);
    setTrying(!pressed);
    setState((now) => (time <= 0 ? 'silent' : now === 'soon' || (!pressed && now !== 'late') ? now : 'late'));
    clearTimeout(silence.current);
    // An answer that still comes is taken.
    if (time > 0) silence.current = setTimeout(() => {
      setTrying(false);
      setState('silent');
    }, time);
    const ended = (came: boolean) => {
      if (work.current !== own || left.current) return came; // another attempt says how it goes
      work.current = null;
      clearTimeout(silence.current);
      setTrying(false);
      if (!came) setState('failed');
      return came;
    };
    const own: Promise<boolean> = load().then(() => ended(true), async (error: unknown) => {
      console.error(error);
      const isOld = await isOutdated(); // before the words, whose buttons depend on it
      if (work.current === own && !left.current) setOutdated(isOld); // another attempt says how it goes
      return ended(false);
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
    if (!work.current) {
      setTried(true);
      return ask();
    }
    void work.current.then((came) => {
      if (came || left.current || work.current) return;
      begun?.();
      setTried(true);
      ask({ follows: true });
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
            message={outdated ? texts.oldPage : state === 'silent' ? texts.slowPage : again ? texts.stillBroken : texts.brokenPage}
            reloadFirst={outdated || again || state === 'silent'}
            onAgain={outdated ? undefined : () => {
              asked();
              setAgain(true);
              setTried(false);
              ask({ pressed: true });
            }}
          />
        ) : <Waiting message={state === 'late' ? texts.loadingPage : ''} />}
        {failed && tried && !outdated && <Trying trying={trying} />}
      </div>
    </main>
  );
}
