import './loading.css';
import { useEffect, useState } from 'preact/hooks';
import { LATE, useConnection } from './connection';
import { useKeptFocus } from './keepFocus';
import { openings } from './opening';
import { Progress, Reload } from './Progress';
import { texts } from './texts';

const words = { loading: texts.loadingPart, notHere: texts.partNotHere, noAnswer: texts.partNoAnswer };

/** Asks for a part as soon as it is chosen; the round waits for it. Shown only when it takes its time, or does not come. */
export function ChosenPart({ id, value }: { id: string; value: string }) {
  const phase = openings.part(id, value).value;
  const ask = () => void openings.askPart(id, value);
  useEffect(ask, [id, value]);
  const connection = useConnection((begun) => void openings.askPartAgain(id, value, begun));
  const { box } = useKeptFocus();
  const again = () => {
    connection.asked();
    ask();
  };
  const [isLate, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(timer);
  }, [id, value]);
  if (phase === 'open' || (phase === 'loading' && !isLate)) return null;
  return (
    <div class="loading" ref={box} tabIndex={-1}>
      {phase === 'broken' ? <Reload message={texts.brokenPart} onAgain={again} /> : <Progress id={`${id}/${value}`} waiting={phase === 'waiting'} online={connection.online} onAsk={again} words={words} />}
    </div>
  );
}
