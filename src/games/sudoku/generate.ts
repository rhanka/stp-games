/**
 * Workshop of the ready grids of grids.ts. The game does not import it: a hard 9x9 grid takes far too long
 * for one frame. The list for a size and a level is `makeGrids(size, level, count)`.
 */
import { createRandom, shuffled } from '../../core/random';
import { geometryOf, solutionsOf, uniqueSolution, type Size } from './rules';
import { LEVELS, gradeOf, type Level } from './techniques';

/** Digging stops at this number of givens, once the grid needs the techniques of its level. */
const GIVENS: Record<Size, Record<Level, number>> = {
  4: { easy: 7, medium: 4, hard: 4 },
  6: { easy: 18, medium: 13, hard: 11 },
  9: { easy: 36, medium: 29, hard: 26 },
};

/** Digs one random full grid. Null when it does not end at the requested level. */
export function digGrid(random: () => number, size: Size, level: Level): number[] | null {
  const { cellCount } = geometryOf(size);
  const empty: number[] = Array(cellCount).fill(0);
  const grid = solutionsOf(empty, size, 1, (values) => shuffled(random, values))[0];
  const rank = LEVELS.indexOf(level);
  let grade: Level = 'easy';
  let givens = cellCount;
  for (const cell of shuffled(random, empty.map((_, index) => index))) {
    if (givens <= GIVENS[size][level] && grade === level) break;
    const value = grid[cell];
    grid[cell] = 0;
    // A hole never makes a grid easier, so a hole that goes past the level is filled again.
    const next = uniqueSolution(grid, size) && gradeOf(grid, size);
    if (next && LEVELS.indexOf(next) <= rank) {
      grade = next;
      givens--;
    } else {
      grid[cell] = value;
    }
  }
  return grade === level ? grid : null;
}

/** The first `count` grids found with the seeds 1, 2, 3... */
export function makeGrids(size: Size, level: Level, count: number): string[] {
  const grids: string[] = [];
  for (let seed = 1; grids.length < count; seed++) {
    const grid = digGrid(createRandom(seed), size, level);
    if (grid) grids.push(grid.join(''));
  }
  return grids;
}
