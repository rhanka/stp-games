import type { GameContext, SoundEffect } from '../../core/contract';
import type { BoardEvent, BoardListener } from './events';

const EFFECTS: Readonly<Partial<Record<BoardEvent['type'], SoundEffect>>> = {
  captured: 'capture', moved: 'move', placed: 'move', turned: 'move', promoted: 'pickup', refused: 'error',
};
/** Several events make one action: only the strongest is heard. */
const ORDER: readonly SoundEffect[] = ['pickup', 'capture', 'move', 'error'];

/** The sound of one action, or null when nothing moved. */
export function soundOf(events: readonly BoardEvent[]): SoundEffect | null {
  const heard = events.map(({ type }) => EFFECTS[type]);
  return ORDER.find((effect) => heard.includes(effect)) ?? null;
}

/**
 * Lets a board of `columns` columns be heard: one sound for each action, when its piece touches the board. `travel` gives the seconds that a
 * piece takes to go this far, in squares. A piece that the finger has brought is there already.
 */
export const soundsOf = (play: NonNullable<GameContext['sound']>, columns: number, travel: (distance: number) => number): BoardListener => (events) => {
  const effect = soundOf(events);
  if (!effect) return;
  const times = events.map((event) => {
    if (event.type !== 'moved' || event.dropped !== undefined) return 0;
    const [across, along] = [(event.to % columns) - (event.from % columns), Math.floor(event.to / columns) - Math.floor(event.from / columns)];
    return travel(Math.max(Math.abs(across), Math.abs(along)));
  });
  play(effect, Math.max(...times));
};
