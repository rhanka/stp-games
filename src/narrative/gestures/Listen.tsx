/** A sequence to hear, or to watch, and shown either way. */
import { useEffect, useState } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import type { Tone } from '../format';
import { say, type SheetProps } from '../parts';
import { texts as common } from '../texts';
import { HEARD } from './tones';

const fr = {
  listen: 'Écouter',
  watch: 'Regarder',
  tones: { long: 'long', short: 'court', low: 'grave', middle: 'moyen', high: 'aigu' } as Record<Tone, string>,
};
const en: typeof fr = {
  listen: 'Listen',
  watch: 'Watch',
  tones: { long: 'long', short: 'short', low: 'low', middle: 'middle', high: 'high' },
};
const texts = spoken({ fr, en });

/** Milliseconds of each note, silence included. */
const LASTS = { long: 900, short: 450, rest: 500, low: 600, middle: 600, high: 600 } as const;

export function Listen({ table, act, gesture }: SheetProps<'listen'>) {
  const [at, setAt] = useState(-1);
  const [heard, setHeard] = useState(false);
  const { notes } = gesture;
  useEffect(() => {
    if (at < 0) return;
    if (at >= notes.length) {
      setAt(-1);
      setHeard(true);
      return;
    }
    const note = notes[at];
    if (note !== 'rest') table.sound(gesture.watch ? 'flip' : HEARD[note]);
    const timer = setTimeout(() => setAt(at + 1), LASTS[note]);
    return () => clearTimeout(timer);
  }, [at]);
  return (
    <>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <ol class={gesture.watch ? 'n-notes n-watch' : 'n-notes'}>{notes.map((note, index) => <li key={index} class={`n-tone n-${note}${index === at ? ' n-now' : ''}`}>{note !== 'rest' && <span class="visually-hidden">{texts.tones[note]}</span>}</li>)}</ol>
      <div class="n-options">
        <button type="button" class={heard ? 'n-button' : 'n-button n-main'} onClick={() => setAt(0)}>{gesture.watch ? texts.watch : texts.listen}</button>
        {heard && <button type="button" class="n-button n-main" onClick={() => act(table.complete)}>{common.goOn}</button>}
      </div>
    </>
  );
}
