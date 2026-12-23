/** What is heard of a round. The rockets leave by themselves: only a ship that goes home is heard. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { GameEvent } from './rules';

const HEARD: Partial<Record<GameEvent['type'], SoundEffect>> = {
  caught: 'pickup', bouquet: 'step', 'giant-out': 'step', clear: 'step', near: 'warn', lost: 'error', empty: 'error',
};
/** Seconds between two warnings: the ships dive very often in the last waves. */
export const WARN_REST = 4;

export function createSounds(sound: GameContext['sound']) {
  const cues = createCues(sound);
  let rest = 0;
  /** Call it after each update with what it brought. */
  return (events: readonly GameEvent[], dt: number): void => {
    rest = Math.max(0, rest - dt);
    for (const event of events) {
      let effect = HEARD[event.type];
      if (event.type === 'hit' && event.hits === 0) effect = 'pop';
      if (event.type === 'warn' && event.kind === 'diver') effect = 'warn';
      if (effect === 'warn') {
        if (rest > 0) continue;
        rest = WARN_REST;
      }
      cues.add(effect);
    }
    cues.play();
  };
}
