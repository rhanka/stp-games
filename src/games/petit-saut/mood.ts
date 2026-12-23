/** How the play of the moment moves the music, beside the rows and the giant: a series, a breath, a danger. Nothing is told by the sound alone. */
import { isActing, omenOf } from '../../core/rhythm';
import { chapterAt } from './chapters';
import { rowAt, type World } from './rules';

/** Rows forward without a stop that make a series, and seconds without a new one that end it. */
const SERIES = { rows: 6, wait: 2, more: 0.15 } as const;
/** An obstacle warns or acts, on the row of the hero or on the next one. Kept for a moment after, so that the music does not flicker. */
const DANGER = { after: 1.5, more: 0.1 } as const;
/** The calm rows after an effort. */
const BREATH = 0.2;

/** What strikes or pushes there warns, or acts. A gate that shuts and a leaf that folds hurt nobody from where the hero waits. */
export function isDangerous(world: World, index: number): boolean {
  const row = rowAt(world, index);
  const trap = row?.kind === 'meadow' ? undefined : row?.trap;
  if (!trap || !(trap.strikes || trap.kind === 'gusts')) return false;
  return trap.cells.some(({ at }) => isActing(trap, at, world.time) || omenOf(trap, at, world.time) > 0);
}

/** Call the result after each step of the world, with its length: what the moment adds to the tension, from -0.2 to 0.25. */
export function createMood(world: World): (dt: number) => number {
  let row = world.hog.row;
  let rows = 0;
  let wait = 0;
  let after = 0;
  let mood = 0;
  return (dt) => {
    // The music goes on as it was under a kite, and a giant has its own.
    if (world.flight || world.giant || world.end) {
      row = world.hog.row;
      if (world.giant) mood = rows = after = 0;
      return mood;
    }
    wait += dt;
    if (world.hog.row > row) {
      rows += world.hog.row - row;
      wait = 0;
    } else if (world.hog.row < row || wait > SERIES.wait) rows = 0;
    row = world.hog.row;
    after = isDangerous(world, row) || isDangerous(world, row + 1) ? DANGER.after : Math.max(0, after - dt);
    const at = chapterAt(world.outline, row);
    const calm = at > 0 && world.outline.chapters[at].idea === 'calm';
    mood = (rows >= SERIES.rows ? SERIES.more : 0) + (after > 0 ? DANGER.more : 0) - (calm ? BREATH : 0);
    return mood;
  };
}
