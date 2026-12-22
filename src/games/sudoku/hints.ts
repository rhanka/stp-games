/** Chooses what a hint shows. Pure: the game draws it, and plays it only when the player agrees. */
import { bitCount, type Grid, type Size } from './rules';
import { nextStep, possibleMasks, type Step } from './techniques';

export type Hint =
  | Step
  /** A digit of the player that is not the one of the solution. */
  | { kind: 'mistake'; cell: number; value: number }
  /** No known technique applies: offers the value of one cell. */
  | { kind: 'reveal'; cell: number; value: number };

/**
 * A mistake always comes first. So the deductions, and the exclusions kept from one hint to the next, only
 * ever rest on right digits. `preferred` is the selected cell: a mistake or a reveal starts there if it can.
 */
export function findHint(
  grid: Grid,
  solution: Grid,
  excluded: readonly number[],
  size: Size,
  preferred: number | null,
): Hint {
  const wrong = (cell: number) => grid[cell] !== 0 && grid[cell] !== solution[cell];
  const mistake = preferred !== null && wrong(preferred) ? preferred : grid.findIndex((_, cell) => wrong(cell));
  if (mistake >= 0) return { kind: 'mistake', cell: mistake, value: grid[mistake] };

  const step = nextStep(grid, excluded, size);
  if (step) return step;

  let cell = preferred;
  if (cell === null || grid[cell]) {
    const counts = possibleMasks(grid, excluded, size).map((mask, at) => (grid[at] ? Infinity : bitCount(mask)));
    cell = counts.indexOf(Math.min(...counts));
  }
  return { kind: 'reveal', cell, value: solution[cell] };
}
