/** A sequence to repeat. */
import { spoken } from '../../core/i18n';
import type { AskProps } from '../parts';
import { texts as common } from '../texts';
import { HEARD } from './tones';

const texts = spoken({ fr: { erase: 'Effacer' }, en: { erase: 'Erase' } });

/** Each stroke is seen and heard at once. */
export function Beats({ table, act, move, ask, answer, change, nameOf }: AskProps) {
  const tones = move?.tones ?? ['long', 'short'];
  const next = ask.slots.find(({ id }) => answer[id] === undefined);
  const options = ask.options ?? [];
  return (
    <div class="n-beats">
      <ol>{ask.slots.map(({ id }) => <li key={id} class={answer[id] === undefined ? '' : `n-tone n-${tones[options.indexOf(answer[id])]}`}><span class="visually-hidden">{answer[id] === undefined ? common.choose : nameOf(answer[id])}</span></li>)}</ol>
      <div class="n-options">
        {options.map((option, index) => (
          <button
            key={option}
            type="button"
            class="n-button n-ring"
            aria-disabled={!next}
            onClick={() => {
              if (!next) return;
              change({ ...answer, [next.id]: option });
              act(() => table.sound(HEARD[tones[index]]));
            }}
          >
            <i class={`n-tone n-${tones[index]}`} aria-hidden="true" />{nameOf(option)}
          </button>
        ))}
        <button type="button" class="n-button" onClick={() => change({})}>{texts.erase}</button>
      </div>
    </div>
  );
}
