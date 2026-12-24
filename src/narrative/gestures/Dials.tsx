/** One drum for each slot. */
import { useRef } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import { type AskProps, Drawing, say } from '../parts';
import { optionsOf } from '../rules';
import './dials.css';

const fr = {
  more: 'Suivant',
  less: 'Précédent',
};
const en: typeof fr = {
  more: 'Next',
  less: 'Previous',
};
const texts = spoken({ fr, en });

/** Units of a finger, in CSS px, for one notch of a dial. */
const NOTCH = 26;

/** One more is up, as on a counter: the next value comes from above. */
export function Dials({ table, act, ask, answer, change, nameOf }: AskProps) {
  const grip = useRef<{ id: number; y: number } | null>(null);
  return (
    <div class="n-dials">
      {ask.slots.map((slot) => {
        const options = optionsOf(table.play.peek(), ask, slot);
        const at = options.indexOf(answer[slot.id]);
        const near = (by: number) => options[(at + by + options.length) % options.length];
        const turn = (by: number) => {
          change({ ...answer, [slot.id]: near(by) });
          act(() => table.sound('tap'));
        };
        const name = slot.label ? say(slot.label) : '';
        return (
          <div key={slot.id} class="n-dial">
            <span class="n-slot">{table.icons[slot.id] ? <Drawing table={table} id={slot.id} /> : null}{name}</span>
            <button type="button" aria-label={`${name} : ${texts.more}`} onClick={() => turn(1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg></button>
            <div
              class="n-wheel"
              role="spinbutton"
              tabIndex={0}
              aria-label={name}
              aria-valuemin={1}
              aria-valuemax={options.length}
              aria-valuenow={at + 1}
              aria-valuetext={nameOf(answer[slot.id])}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.stopPropagation();
                event.preventDefault();
                turn(event.key === 'ArrowUp' ? 1 : -1);
              }}
              onPointerDown={(event) => {
                grip.current = { id: event.pointerId, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (grip.current?.id !== event.pointerId) return;
                const way = event.clientY - grip.current.y;
                if (Math.abs(way) < NOTCH) return;
                grip.current.y = event.clientY;
                turn(way > 0 ? 1 : -1);
              }}
              onPointerUp={() => { grip.current = null; }}
            >
              <span aria-hidden="true">{nameOf(near(1))}</span><strong>{nameOf(answer[slot.id])}</strong><span aria-hidden="true">{nameOf(near(-1))}</span>
            </div>
            <button type="button" aria-label={`${name} : ${texts.less}`} onClick={() => turn(-1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg></button>
          </div>
        );
      })}
    </div>
  );
}
