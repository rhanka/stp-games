/** How the play of the moment moves the music, beside the rows. Nothing is told by the sound alone. Kept short: Petit Saut is near its limit of size. */
import { isActing, omenOf } from '../../core/rhythm';
import { chapterAt } from './chapters';
import { type Lane, rowAt, type World } from './rules';

/**
 * Call the result after each step of the world: what the moment adds to the tension. A giant has the drums with it: 0.35. Six rows without a stop
 * of two seconds: 0.15. An obstacle that can end the round warns or acts, on the row of the hero or on the next one, and for a moment after: 0.1.
 * The calm rows after an effort: -0.2.
 */
export function createMood(world: World): () => number {
  let row = 0;
  let start = 0; // of the series
  let moved = 0;
  let danger = 0; // until then
  let mood = 0;
  return () => {
    const { hog, time, giant, outline } = world;
    if (giant || world.flight || world.end) {
      start = hog.row;
      // The music goes on as it was under a kite.
      if (giant) mood = giant.leaving ? 0 : 0.35;
    } else {
      if (hog.row !== row) {
        if (hog.row < row) start = hog.row;
        moved = time;
      } else if (time - moved > 2) start = row;
      if ([0, 1].some((ahead) => {
        const { trap } = rowAt(world, hog.row + ahead) as Lane;
        return trap?.strikes && trap.cells.some(({ at }) => isActing(trap, at, time) || omenOf(trap, at, time) > 0);
      })) danger = time + 1.5;
      const at = chapterAt(outline, hog.row);
      mood = (hog.row - start > 5 ? 0.15 : 0) + (time < danger ? 0.1 : 0) - (at && outline.chapters[at].idea === 'calm' ? 0.2 : 0);
    }
    row = hog.row;
    return mood;
  };
}
