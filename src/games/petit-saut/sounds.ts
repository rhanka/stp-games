/** What is heard of a round: at most one sound for each step. All of it is also seen or written. */
import type { GameContext } from '../../core/contract';
import type { World } from './rules';

/** Call the result after each step of the world. */
export function createSounds(play: GameContext['sound'], world: World): () => void {
  let { hops, lanterns, springs, flights } = world.tally;
  let ended = false;
  return () => {
    const { tally, end } = world;
    if (end && !ended) play?.('error');
    else if (tally.lanterns > lanterns) play?.('pickup');
    // A kite takes off as a spring throws, and lands in silence, as a hop does: an arrow has shown the cell long before.
    else if (tally.hops > hops || tally.springs > springs || tally.flights > flights) play?.('hop');
    ({ hops, lanterns, springs, flights } = tally);
    ended = !!end;
  };
}
