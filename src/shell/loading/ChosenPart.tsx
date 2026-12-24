import './loading.css';
import { useEffect, useState } from 'preact/hooks';
import { useConnection } from './connection';
import { openings } from './opening';
import { Progress, Reload } from './Progress';
import { texts } from './texts';

const words = { loading: texts.loadingPart, notHere: texts.partNotHere };

/** Milliseconds: a part is small, and most often there before anybody could read that it is on its way. */
export const LATE = 600;

/** Asks for a part as soon as it is chosen; the round waits for it. Shown only when it takes its time, or does not come. */
export function ChosenPart({ id, value }: { id: string; value: string }) {
  const phase = openings.part(id, value).value;
  const ask = () => void openings.askPart(id, value);
  useEffect(ask, [id, value]);
  const online = useConnection(() => void openings.askPartAgain(id, value));
  const [isLate, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(timer);
  }, [id, value]);
  if (phase === 'open' || (phase === 'loading' && !isLate)) return null;
  return (
    <div class="loading">
      {phase === 'broken' ? <Reload message={texts.brokenPart} onAgain={ask} /> : <Progress id={`${id}/${value}`} waiting={phase === 'waiting'} online={online} onAsk={ask} words={words} />}
    </div>
  );
}
