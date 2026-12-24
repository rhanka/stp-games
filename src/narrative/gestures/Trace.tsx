/** Points that one line joins, in the order of the answer: `at` of the question says where they are. */
import { useRef } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import type { AskProps } from '../parts';
import './trace.css';

const fr = { erase: 'Effacer', drawn: (names: string) => `Ton trait : ${names}.`, none: 'Glisse le doigt d’un point à l’autre, ou choisis-les un par un avec Entrée.' };
const en: typeof fr = { erase: 'Erase', drawn: (names) => `Your line: ${names}.`, none: 'Slide your finger from point to point, or choose them one by one with Enter.' };
const texts = spoken({ fr, en });

/** How near a point the finger passes, in hundredths of the side. */
const NEAR = 11;

export function Trace({ table, act, ask, answer, change, nameOf }: AskProps) {
  const box = useRef<HTMLDivElement>(null);
  const isDown = useRef(false);
  /** The answer as the finger has it now: two points can be crossed before the page is drawn again. */
  const line = useRef<readonly string[]>([]);
  line.current = ask.slots.flatMap(({ id }) => answer[id] ?? []);
  const at = ask.at!;
  const set = (next: readonly string[]) => {
    line.current = next;
    change(Object.fromEntries(next.map((option, index) => [ask.slots[index].id, option])));
  };
  const join = (option: string) => {
    if (line.current.includes(option) || line.current.length === ask.slots.length) return;
    set([...line.current, option]);
    act(() => table.sound('tap'));
  };
  const cross = (event: PointerEvent) => {
    const { left, top, width } = box.current!.getBoundingClientRect();
    const [x, y] = [((event.clientX - left) / width) * 100, ((event.clientY - top) / width) * 100];
    const near = Object.keys(at).find((option) => Math.hypot(at[option][0] - x, at[option][1] - y) < NEAR);
    if (near) join(near);
  };
  const points = line.current.map((option) => at[option].join(',')).join(' ');
  return (
    <div class="n-trace">
      <div
        ref={box}
        class="n-points"
        onPointerDown={(event) => {
          isDown.current = true;
          if (line.current.length === ask.slots.length) set([]);
          event.currentTarget.setPointerCapture(event.pointerId);
          cross(event);
        }}
        onPointerMove={(event) => { if (isDown.current) cross(event); }}
        onPointerUp={() => { isDown.current = false; }}
        onPointerCancel={() => { isDown.current = false; }}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true"><polyline points={points} /></svg>
        {(ask.options ?? []).map((option) => (
          <button
            key={option}
            type="button"
            style={{ left: `${at[option][0]}%`, top: `${at[option][1]}%` }}
            aria-label={nameOf(option)}
            aria-pressed={line.current.includes(option)}
            onClick={(event) => { if (!event.detail) join(option); }} // by the keyboard: a finger has already joined it
          >
            {line.current.includes(option) ? line.current.indexOf(option) + 1 : ''}
          </button>
        ))}
      </div>
      <p class="n-hint" role="status">{line.current.length ? texts.drawn(line.current.map(nameOf).join(', ')) : texts.none}</p>
      <button type="button" class="n-button" onClick={() => set([])}>{texts.erase}</button>
    </div>
  );
}
