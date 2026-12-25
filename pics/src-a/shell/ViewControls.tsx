import { effect, untracked } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { GameView, ViewKey } from '../core/contract';
import type { Session } from '../core/session';
import { failed3D } from './openView';
import { texts } from './roundTexts';
import { Icon } from './theme/Icon';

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
    <div class={turns ? 'view-controls' : 'view-controls view-alone'} role="group" aria-label={texts.view} onMouseDown={(event) => event.preventDefault()}>
      {turns && (
        <>
          <TurnButton turn="left" label={texts.turnLeft} off={flat} session={session} />
          <TurnButton turn="right" label={texts.turnRight} off={flat} session={session} />
          <button
            type="button"
            class={`g-round view-base${flat || !view.moved.value ? ' view-off' : ''}`}
            disabled={flat || !view.moved.value}
            onClick={() => press('base')}
          >
            <Icon name="base" /><span class="visually-hidden">{texts.base}</span>
          </button>
        </>
      )}
      <button type="button" class="g-chip view-switch" aria-label={texts.solid} aria-pressed={!flat} onClick={() => press('switch')}>
        <span class={flat ? 'view-shown' : ''}>2D</span><span class={flat ? '' : 'view-shown'}>3D</span>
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
      class={`g-round${off ? ' view-off' : ''}`}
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
      <Icon name={`turn-${turn}`} />
    </button>
  );
}
