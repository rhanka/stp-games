/** What is heard of a round: one sound at most for each touch. All of it is also seen or written. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { MEET_TIME } from './motion';
import type { RoundEvent } from './rules';

/** The strongest first: a pair that leaves no other one is still a pair. A touch beside the tiles and a hint say nothing. */
const HEARD: readonly (readonly [RoundEvent['type'], SoundEffect])[] = [
  ['removed', 'pickup'], ['moved', 'card'], ['returned', 'move'], ['picked', 'tap'], ['dropped', 'tap'], ['blocked', 'error'], ['refused', 'error'], ['stuck', 'error'],
];

/** Call the result with the events of each request. */
export const createSounds = (play: GameContext['sound']) => (events: readonly RoundEvent[]): void => {
  const heard = HEARD.find(([type]) => events.some((event) => event.type === type && !(event.type === 'refused' && event.what === 'table')));
  // The two tiles are heard when they meet.
  if (heard) play?.(heard[1], heard[0] === 'removed' ? MEET_TIME : 0);
};
