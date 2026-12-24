import { useEffect, useRef, useState } from 'preact/hooks';
import { texts } from './texts';

/** Milliseconds without news before the words say that the page still waits: a request can stay without an answer for 20 s, and a game asks twice. */
export const LONG = 5000;

/**
 * That something is on its way: words, a sign that moves, and one more sentence when it takes long. `news`: changes each time something has come, and gives
 * the first LONG again. Once there, the sentence stays: a screen reader says it once, however slowly the files come.
 */
export function Waiting({ message, news }: { message: string; news?: unknown }) {
  const [isLong, setLong] = useState(false);
  useEffect(() => {
    if (isLong) return;
    const timer = setTimeout(() => setLong(true), LONG);
    return () => clearTimeout(timer);
  }, [news, isLong]);
  // The points that move are the end of the sentence for the eyes.
  const open = !isLong && message.endsWith('…');
  return (
    <p role="status" class="waiting">
      {open ? <>{message.slice(0, -1)}<span class="visually-hidden">…</span></> : message}{isLong && ` ${texts.stillWaiting}`}
    </p>
  );
}

/**
 * Under the words of a failure, from the first try that the page begins by itself, and for as long as they are there. One line that is true between two
 * tries as well: a screen reader says it once on a network that blinks, and only the points come and go, for the eyes.
 */
export function Trying({ trying }: { trying: boolean }) {
  const seen = useRef(false);
  seen.current ||= trying;
  return seen.current ? <p role="status" class={trying ? 'waiting' : undefined}>{texts.trying}</p> : null;
}
