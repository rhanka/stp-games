import { useEffect, useRef, useState } from 'preact/hooks';

/** Milliseconds: a small file is most often there before anybody could read that it is on its way. */
export const LATE = 600;

const connected = () => navigator.onLine !== false;

/**
 * Milliseconds between the return of the connection and a new try, at random: not every player at the same second when a site or a network comes back.
 * `apart`: more than that since the try before, on a connection that comes and goes.
 */
export const AGAIN = { least: 300, most: 1500, apart: 5000 };

/** Asks again. A try that has to wait for something else says with `begun` when it really starts: the next one is spaced from there. */
export type AskAgain = (begun: () => void) => void;

/**
 * Calls this a moment after the connection has come back. A new cut starts the wait again: however often it comes and goes, one call. Nothing goes on by
 * itself: without another return, there is no other call. `asked`: the player has just asked, so the call that was waiting is not needed any more.
 */
export function whenBack(call: AskAgain): { asked(): void; stop(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = -Infinity;
  const begun = () => {
    last = performance.now();
  };
  const wait = (time: number) => {
    timer = setTimeout(() => {
      // The try before can have started during this wait.
      const early = last + AGAIN.apart - performance.now();
      if (early > 0) return wait(early);
      begun();
      call(begun);
    }, time);
  };
  const asked = () => clearTimeout(timer);
  const follow = () => {
    clearTimeout(timer);
    if (connected()) wait(AGAIN.least + Math.random() * (AGAIN.most - AGAIN.least) + Math.max(0, last + AGAIN.apart - performance.now()));
  };
  window.addEventListener('online', follow);
  window.addEventListener('offline', follow);
  return {
    asked,
    stop: () => {
      clearTimeout(timer);
      window.removeEventListener('online', follow);
      window.removeEventListener('offline', follow);
    },
  };
}

/**
 * Calls this when the worker takes the page. At a first visit it can hold the files and not the page yet: a script asked for without a connection at that
 * moment fails, and is there once it does.
 */
export function useWorkerTaking(call: () => void): void {
  const latest = useRef(call);
  latest.current = call;
  useEffect(() => {
    const taken = () => latest.current();
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    workers?.addEventListener('controllerchange', taken);
    return () => workers?.removeEventListener('controllerchange', taken);
  }, []);
}

/**
 * Whether the browser believes that it has a connection. `onBack` is called when it is back, and only then does this say so: the words and the try go
 * together. `asked`: to call when the player asks first.
 */
export function useConnection(onBack: AskAgain): { online: boolean; asked(): void } {
  const [online, setOnline] = useState(connected);
  const back = useRef(onBack);
  back.current = onBack;
  const waiting = useRef<ReturnType<typeof whenBack> | null>(null);
  useEffect(() => {
    const cut = () => setOnline(false);
    window.addEventListener('offline', cut);
    waiting.current = whenBack((begun) => {
      setOnline(true);
      back.current(begun);
    });
    return () => {
      window.removeEventListener('offline', cut);
      waiting.current?.stop();
    };
  }, []);
  return {
    online,
    asked: () => {
      waiting.current?.asked();
      setOnline(connected());
    },
  };
}
