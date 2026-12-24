import { useEffect, useState } from 'preact/hooks';
import { texts } from './texts';

/** Milliseconds without news before the words say that the page still waits: a request can stay without an answer for 20 s, and a game asks twice. */
export const LONG = 5000;

/** That something is on its way: words, a sign that moves, and one more sentence when it takes long. `news`: changes each time something has come. */
export function Waiting({ message, news }: { message: string; news?: unknown }) {
  const [isLong, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    const timer = setTimeout(() => setLong(true), LONG);
    return () => clearTimeout(timer);
  }, [news]);
  return <p role="status" class="waiting">{message}{isLong && ` ${texts.stillWaiting}`}</p>;
}
