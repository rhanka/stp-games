/** What is heard of a round: one sound at most for each touch. All of it is also seen or written. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { MEET_TIME } from './motion';
import type { RoundEvent } from './rules';

/** The strongest first: a pair that leaves no other one is still a pair. A touch beside the tiles and a hint say nothing. */
const HEARD: readonly (readonly [RoundEvent['type'], SoundEffect])[] = [
  ['removed', 'wood'], ['moved', 'card'], ['returned', 'move'], ['picked', 'tap'], ['dropped', 'tap'], ['blocked', 'error'], ['refused', 'error'], ['stuck', 'error'],
];

/** Call the result with the events of each request. */
export const createSounds = (play: GameContext['sound']) => {
  let pairs = 0;
  return (events: readonly RoundEvent[]): void => {
    const heard = HEARD.find(([type]) => events.some((event) => event.type === type && !(event.type === 'refused' && event.what === 'table')));
    if (heard?.[0] === 'removed') {
      play?.('wood', MEET_TIME, Math.min(10, pairs % 11), 0.85);
      pairs++;
    } else if (heard?.[0] === 'returned') {
      pairs = Math.max(0, pairs - 1);
      play?.('move', 0);
    } else if (heard) {
      play?.(heard[1], 0);
    }
  };
};
