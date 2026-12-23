/** Round discs, or handles, that a finger turns. */
import type { TargetedPointerEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { Answer, Move, Question } from '../format';
import { type AskProps, say } from '../parts';
import { optionsOf, ready } from '../rules';
import './discs.css';

/** Degrees that a finger turns a handle for its next state, or a disc for its next picture. */
const FULL = 360;

/** With what the open taps leave, once every clue is known. */
export function Discs(props: AskProps) {
  const { table, move, step, ask, answer } = props;
  return (
    <>
      <Faces {...props} control={move!.control!} />
      {move!.weighs && ready(table.play.value, step) && <Level weighs={move!.weighs} ask={ask} answer={answer} />}
    </>
  );
}

/** Discs with a picture for each option, the chosen one under the mark; or the handles of taps, a quarter of a turn from shut to open. */
function Faces({ table, act, ask, answer, change, nameOf, control }: AskProps & { control: 'discs' | 'taps' }) {
  const grip = useRef<{ slot: string; angle: number } | null>(null);
  const [slip, setSlip] = useState(0); // of the disc under the finger, in degrees
  const moved = useRef(false); // since the finger is down
  const angleOf = (event: TargetedPointerEvent<HTMLElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return (Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2) * 180) / Math.PI;
  };
  return (
    <div class={`n-discs n-${control}`}>
      {ask.slots.map((slot) => {
        const options = optionsOf(table.play.peek(), ask, slot);
        const at = options.indexOf(answer[slot.id]);
        const isTap = control === 'taps';
        const step = isTap ? 90 : FULL / options.length;
        const turn = (by: number) => {
          const next = isTap ? Math.min(options.length - 1, Math.max(0, at + by)) : (at + by + options.length) % options.length;
          if (next === at) return;
          change({ ...answer, [slot.id]: options[next] });
          act(() => table.sound('flip'));
        };
        const name = slot.label ? say(slot.label) : '';
        const shown = (isTap ? at : -at) * step + (grip.current?.slot === slot.id ? slip : 0);
        return (
          <div key={slot.id} class="n-disc">
            <span class="n-slot">{name}</span>
            <div
              class="n-face"
              role="spinbutton"
              tabIndex={0}
              aria-label={name}
              aria-valuenow={at}
              aria-valuetext={nameOf(answer[slot.id])}
              onKeyDown={(event) => {
                const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : isTap && (event.key === 'Enter' || event.key === ' ') ? (at ? -1 : 1) : 0;
                if (!by) return;
                event.stopPropagation();
                event.preventDefault();
                turn(by);
              }}
              onPointerDown={(event) => {
                grip.current = { slot: slot.id, angle: angleOf(event) };
                moved.current = false;
                setSlip(0);
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (grip.current?.slot !== slot.id) return;
                const by = ((angleOf(event) - grip.current.angle + 540) % FULL) - 180;
                if (Math.abs(by) > 8) moved.current = true;
                if (Math.abs(by) < step / 2) return setSlip(by);
                grip.current.angle += Math.sign(by) * step;
                setSlip(by - Math.sign(by) * step);
                turn(isTap ? Math.sign(by) : -Math.sign(by));
              }}
              onPointerUp={() => {
                grip.current = null;
                setSlip(0);
                if (!moved.current) turn(isTap && at ? -1 : 1); // a touch does the next thing
              }}
              onPointerCancel={() => {
                grip.current = null;
                setSlip(0);
              }}
            >
              <svg viewBox="-60 -60 120 120" aria-hidden="true">
                <circle r="56" class="n-rim" />
                <g transform={`rotate(${shown})`} class={grip.current?.slot === slot.id ? undefined : 'n-settles'}>
                  <circle r="50" class="n-drum" />
                  {isTap
                    ? <g transform="translate(-36 -36) scale(3)"><path d={table.icons[slot.id]} class="n-handle" /></g>
                    : options.map((option, index) => (
                      <g key={option} transform={`rotate(${index * step}) translate(-12 -46)`}><path d={table.icons[option]} class="n-mark" /></g>
                    ))}
                </g>
                {!isTap && <path d="M-7 -60H7L0 -50Z" class="n-pin" />}
              </svg>
            </div>
            <strong>{nameOf(answer[slot.id])}</strong>
          </div>
        );
      })}
    </div>
  );
}

/** What the open taps leave, in tonnes. */
function Level({ weighs, ask, answer }: { weighs: NonNullable<Move['weighs']>; ask: Question; answer: Answer }) {
  const left = ask.slots.reduce((sum, { id, options }) => (answer[id] === (options ?? ask.options)?.[0] ? sum : sum - weighs.of[id]), weighs.full);
  return (
    <p class="n-level" role="status">
      <span aria-hidden="true">{Array.from({ length: weighs.full }, (_, index) => <i key={index} class={index < left ? 'n-full' : undefined} />)}</span>
      {left} t
    </p>
  );
}
