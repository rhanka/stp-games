/** What is heard of a round: at most one sound for each step. All of it is also seen or written. */
import type { GameContext } from '../../core/contract';
import type { World } from './rules';

/** Call the result after each step of the world. */
export function createSounds(play: GameContext['sound'], world: World): () => void {
  let { hops, landings, lanterns, turns, pushes, blown, cracks, broken, springs, flights, giants, tossed } = world.tally;
  let big = world.giant !== null;
  let ended = false;
  return () => {
    const { tally, end, giant } = world;
    if (end) {
      // The minute of a giant ends well: the end of the music says it.
      if (!ended) {
        if (end.cause === 'goal') play?.('bell');
        else if (end.cause !== 'time') play?.('error');
      }
    } else if (tally.giants > giants) play?.('step');
    // Small again: something heavy is set down.
    else if (big && !giant) play?.('capture');
    else if (tally.lanterns > lanterns) play?.('pickup');
    // One click for each quarter of a turnstile.
    else if (tally.turns > turns) play?.('crank');
    // A crate slides off the quay: wood that rubs, and the splash comes when it falls.
    else if (tally.pushes > pushes) play?.('creak');
    // The breath of the sleeper.
    else if (tally.blown > blown) play?.('gust');
    // The ice cracks under the feet: the round goes on, but not here for long.
    else if (tally.cracks > cracks) play?.('warn');
    // Then the block falls into the water, or the crate.
    else if (tally.broken > broken) play?.('splash');
    // A giant is heard when it comes down, less than twice in a second: one soft step, or one note of a tune for all the toys that fly. What comes
    // against its feet scores nothing, and makes no sound.
    else if (tally.tossed > tossed) play?.('bump');
    else if (giant) {
      if (tally.landings > landings) play?.('move');
    }
    // A kite takes off as a spring throws, and lands in silence, as a hop does: an arrow has shown the cell long before.
    else if (tally.hops > hops || tally.springs > springs || tally.flights > flights) play?.('hop');
    ({ hops, landings, lanterns, turns, pushes, blown, cracks, broken, springs, flights, giants, tossed } = tally);
    big = giant !== null;
    ended = !!end;
  };
}
