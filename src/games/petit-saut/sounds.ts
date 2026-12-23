/** What is heard of a round: at most one sound for each step. All of it is also seen or written. */
import type { GameContext } from '../../core/contract';
import type { World } from './rules';

/** Call the result after each step of the world. */
export function createSounds(play: GameContext['sound'], world: World): () => void {
  let { hops, lanterns, springs } = world.tally;
  let ended = false;
  return () => {
    const { tally, end } = world;
    if (end && !ended) play?.('error');
    else if (tally.lanterns > lanterns) play?.('pickup');
    else if (tally.hops > hops || tally.springs > springs) play?.('hop');
    ({ hops, lanterns, springs } = tally);
    ended = !!end;
  };
}
