/** A wheel, a crank or a key, so many times. */
import type { TargetedPointerEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import { say, type SheetProps } from '../parts';
import './turn.css';

const fr = {
  turnText: 'Tourne le mécanisme avec le doigt.',
  turnMore: 'Tourner',
  turned: (count: number, all: number) => `${count} sur ${all}`,
};
const en: typeof fr = {
  turnText: 'Turn the mechanism with your finger.',
  turnMore: 'Turn',
  turned: (count, all) => `${count} of ${all}`,
};
const texts = spoken({ fr, en });

const QUARTER = Math.PI / 2;

export function Turn({ table, act, gesture }: SheetProps<'turn'>) {
  const [angle, setAngle] = useState(0);
  const grip = useRef<number | null>(null);
  const goal = gesture.turns * Math.PI * 2;
  const done = useRef(false);
  const latest = useRef(0);
  const add = (by: number) => {
    if (done.current) return;
    const before = latest.current;
    const next = Math.min(goal, Math.max(0, before + by));
    latest.current = next;
    setAngle(next);
    if (Math.floor(next / QUARTER) > Math.floor(before / QUARTER)) act(() => table.sound('tap'));
    if (next < goal - 0.01) return;
    done.current = true;
    act(table.complete);
  };
  const angleOf = (event: TargetedPointerEvent<HTMLElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2);
  };
  const degrees = (angle * 180) / Math.PI;
  return (
    <>
      <p>{gesture.text ? say(gesture.text) : texts.turnText}</p>
      <div
        class="n-crank"
        onPointerDown={(event) => {
          grip.current = angleOf(event);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (grip.current === null) return;
          const now = angleOf(event);
          const by = Math.atan2(Math.sin(now - grip.current), Math.cos(now - grip.current));
          grip.current = now;
          add(by);
        }}
        onPointerUp={() => { grip.current = null; }}
        onPointerCancel={() => { grip.current = null; }}
      >
        <svg viewBox="-60 -60 120 120" aria-hidden="true">
          <circle r="54" class="n-rim" />
          <circle r="54" class="n-way" pathLength={1} stroke-dasharray={`${angle / goal} 1`} transform="rotate(-90)" />
          <g transform={`rotate(${degrees})`}>
            <circle r="34" class="n-drum" />
            <path d="M0 0H38" class="n-arm" />
            <rect x="-7" y="-7" width="14" height="14" class="n-square" />
            <circle cx="38" r="10" class="n-knob" />
          </g>
        </svg>
      </div>
      <p class="n-count" role="status">{texts.turned(Math.floor(angle / (Math.PI * 2)), gesture.turns)}</p>
      <button type="button" class="n-button n-main" onClick={() => add(QUARTER)}>{texts.turnMore}</button>
    </>
  );
}
