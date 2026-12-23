import { effect, untracked } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { GameView, ViewKey } from '../core/contract';
import type { Session } from '../core/session';
import { failed3D } from './openView';

/** Milliseconds between two steps of a button held down: as fast as a key. */
export const TURN_EVERY = 1000 / 6;

interface ViewControlsProps {
  view: GameView;
  session: Pick<Session, 'turn' | 'keep'>;
  /** False for a view that never turns: two fingers play. Only the choice of 2D or 3D is then offered. Default: true. */
  turns?: boolean;
  /** The player has chosen this view for the rounds to come. */
  onView(view: '2d' | '3d'): void;
}

/** Beside the board of a game whose view turns, and goes from 3D to 2D. Not there where 3D cannot be shown. */
export function ViewControls({ view, session, turns = true, onView }: ViewControlsProps) {
  const choose = useRef(onView);
  choose.current = onView;
  // By a button or by a key: the next rounds open in the same view.
  useEffect(() => {
    let last = view.shown.peek();
    return effect(() => {
      const shown = view.shown.value;
      if (shown === 'both' || shown === last) return;
      last = shown;
      untracked(() => {
        if (failed3D.peek()) return; // not a choice
        session.keep({ vue: shown });
        choose.current(shown);
      });
    });
  }, [view, session]);

  if (failed3D.value) return null;
  const flat = view.shown.value === '2d';
  const press = (key: ViewKey) => session.turn({ key, phase: 'down' });
  return (
    // The canvas keeps the focus of a mouse, so that the keys still play.
    <div class="view-controls" role="group" aria-label="Vue" onMouseDown={(event) => event.preventDefault()}>
      {turns && (
        <>
          <TurnButton turn="left" label="Tourner la vue à gauche" off={flat} session={session} />
          <TurnButton turn="right" label="Tourner la vue à droite" off={flat} session={session} />
          <button
            type="button"
            class={`button button-secondary view-base${flat || !view.moved.value ? ' view-off' : ''}`}
            disabled={flat || !view.moved.value}
            onClick={() => press('base')}
          >
            Vue de base
          </button>
        </>
      )}
      <button type="button" class="button button-secondary view-switch" aria-label="Vue 3D" aria-pressed={!flat} onClick={() => press('switch')}>
        <span class={flat ? 'view-shown' : ''}>2D</span>/<span class={flat ? '' : 'view-shown'}>3D</span>
      </button>
    </div>
  );
}

interface TurnButtonProps extends Pick<ViewControlsProps, 'session'> {
  turn: 'left' | 'right';
  label: string;
  off: boolean;
}

/** Turns by one step, and goes on while it is held. */
function TurnButton({ turn, label, off, session }: TurnButtonProps) {
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stop = () => clearInterval(timer.current);
  useEffect(() => stop, []);
  // Each step ends by itself: a pause under the finger leaves nothing held.
  const step = () => {
    session.turn({ key: turn, phase: 'down' });
    session.turn({ key: turn, phase: 'up' });
  };
  return (
    <button
      type="button"
      class={`button button-secondary${off ? ' view-off' : ''}`}
      aria-label={label}
      disabled={off}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        stop();
        step();
        timer.current = setInterval(step, TURN_EVERY);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail === 0) step(); // from the keyboard, or from a screen reader: no pointer came before
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {/* An arrow around the board, drawn for the left. */}
        <g transform={turn === 'right' ? 'matrix(-1 0 0 1 24 0)' : undefined}>
          <path d="M4 9c0 3.5 3.6 6 8 6s8-2.5 8-6" />
          <path d="M8 6 4 9l-2-4.5" />
        </g>
      </svg>
    </button>
  );
}
