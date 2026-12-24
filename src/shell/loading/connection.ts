import { useEffect, useRef, useState } from 'preact/hooks';

/** Milliseconds: a small file is most often there before anybody could read that it is on its way. */
export const LATE = 600;

const connected = () => navigator.onLine !== false;

/**
 * Milliseconds between the return of the connection and a new try, at random: not every player at the same second when a site or a network comes back.
 * `apart`: more than that since the try before, on a connection that comes and goes.
 */
export const AGAIN = { least: 300, most: 1500, apart: 5000 };

/**
 * Calls this a moment after the connection has come back. A new cut starts the wait again: however often it comes and goes, one call. Nothing goes on by
 * itself: without another return, there is no other call. The answer stops it.
 */
export function whenBack(call: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = -Infinity;
  const follow = () => {
    clearTimeout(timer);
    if (!connected()) return;
    const wait = AGAIN.least + Math.random() * (AGAIN.most - AGAIN.least);
    timer = setTimeout(() => {
      last = performance.now();
      call();
    }, wait + Math.max(0, last + AGAIN.apart - performance.now()));
  };
  window.addEventListener('online', follow);
  window.addEventListener('offline', follow);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('online', follow);
    window.removeEventListener('offline', follow);
  };
}

/** Whether the browser believes that it has a connection. `onBack` is called when it is back, and only then does this say so: the words and the try go together. */
export function useConnection(onBack: () => void): boolean {
  const [online, setOnline] = useState(connected);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const cut = () => setOnline(false);
    window.addEventListener('offline', cut);
    const stop = whenBack(() => {
      setOnline(true);
      back.current();
    });
    return () => {
      window.removeEventListener('offline', cut);
      stop();
    };
  }, []);
  return online;
}
