import './loading.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { LATE, useConnection } from './connection';
import { useKeptFocus } from './keepFocus';
import { openings } from './opening';
import { Progress, Reload } from './Progress';
import { texts } from './texts';
import { useTrying } from './trying';
import { Trying } from './Waiting';

const words = { loading: texts.loadingPart, notHere: texts.partNotHere, noAnswer: texts.partNoAnswer };

/**
 * Asks for a part as soon as it is chosen; the round waits for it. Shown only when it takes its time, or does not come. `onFreed`: the part is there, and the
 * focus was in this notice, which goes away.
 */
export function ChosenPart({ id, value, onFreed }: { id: string; value: string; onFreed(): void }) {
  const state = openings.part(id, value);
  const phase = state.value;
  const ask = () => void openings.askPart(id, value);
  useEffect(ask, [id, value]);
  const { shown, trying, tried, ...tries } = useTrying(value, state);
  const connection = useConnection((begun) => tries.begin(() => openings.askPartAgain(id, value, begun)));
  const { box, had } = useKeptFocus();
  const isFreed = had && phase === 'open';
  useEffect(() => {
    if (isFreed) onFreed();
  }, [isFreed]);
  const again = () => {
    box.current?.focus({ preventScroll: true }); // Safari gives no focus to a button that is touched
    connection.asked();
    tries.asked();
    ask();
  };
  const [late, setLate] = useState(''); // the choice that has taken its time
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), LATE);
    return () => {
      clearTimeout(timer);
      setLate('');
    };
  }, [id, value]);
  const seen = useRef(''); // then the notice of this choice stays, whatever it says, until the part is there
  if (phase === 'open') seen.current = '';
  else if (phase !== 'loading' || late === value) seen.current = value;
  if (seen.current !== value) return null;
  return (
    <div class="loading" ref={box} tabIndex={-1}>
      {shown === 'broken' ? <Reload message={texts.brokenPart} onAgain={again} /> : <Progress id={`${id}/${value}`} waiting={shown === 'waiting'} trying={trying} online={connection.online} onAsk={again} words={words} />}
      {tried && (shown === 'waiting' || shown === 'broken') && <Trying trying={trying} />}
    </div>
  );
}
