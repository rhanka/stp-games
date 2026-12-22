/**
 * Solving techniques, in the order in which they are taught. They grade the grids and feed the hints.
 *
 * Every step is a deduction: from a grid whose digits are all right, and from exclusions made by earlier
 * steps, it never places a wrong value and never excludes the right one.
 */
import { bitCount, candidateMask, geometryOf, valuesOf, type Grid, type Size, type Unit } from './rules';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

export type Technique = 'nakedSingle' | 'hiddenSingle' | 'lockedCandidates' | 'nakedPair';

export interface Placement {
  kind: 'place';
  technique: 'nakedSingle' | 'hiddenSingle';
  cell: number;
  value: number;
  /** For a hidden single, the unit where the value has one place left. */
  unit: Unit | null;
  /** Filled cells that prove it. */
  because: number[];
  /** False when the exclusions of earlier steps are needed as well. */
  direct: boolean;
}

export interface Elimination {
  kind: 'eliminate';
  technique: 'lockedCandidates' | 'nakedPair';
  values: number[];
  /** Unit in which the deduction is made. */
  unit: Unit;
  /** Unit that is cleaned: the same one for a pair. */
  cleaned: Unit;
  /** Empty cells that keep the values. */
  because: number[];
  /** Empty cells that lose at least one of the values. */
  removals: { cell: number; mask: number }[];
}

export type Step = Placement | Elimination;

/** Values still possible in each empty cell, without those of `excluded` (one mask for each cell). */
export function possibleMasks(grid: Grid, excluded: readonly number[], size: Size): number[] {
  return grid.map((_, cell) => candidateMask(grid, size, cell) & ~excluded[cell]);
}

function nakedSingle(grid: Grid, masks: readonly number[], size: Size): Placement | null {
  const { peers, all } = geometryOf(size);
  const cell = masks.findIndex((mask) => bitCount(mask) === 1);
  if (cell < 0) return null;
  const value = valuesOf(masks[cell])[0];
  const others = valuesOf(all & ~masks[cell]);
  const because = others.flatMap((other) => peers[cell].find((peer) => grid[peer] === other) ?? []);
  return { kind: 'place', technique: 'nakedSingle', cell, value, unit: null, because, direct: because.length === others.length };
}

function hiddenSingle(grid: Grid, masks: readonly number[], size: Size): Placement | null {
  const { units, peers } = geometryOf(size);
  for (const unit of units) {
    for (let value = 1; value <= size; value++) {
      const places = unit.cells.filter((cell) => masks[cell] & (1 << value));
      if (places.length !== 1) continue;
      const blocked = unit.cells.filter((cell) => !grid[cell] && cell !== places[0]);
      const blockers = blocked.map((cell) => peers[cell].find((peer) => grid[peer] === value));
      const because = [...new Set(blockers.filter((cell) => cell !== undefined))];
      return { kind: 'place', technique: 'hiddenSingle', cell: places[0], value, unit, because, direct: !blockers.includes(undefined) };
    }
  }
  return null;
}

function removalsIn(cells: readonly number[], keep: readonly number[], values: number, masks: readonly number[]) {
  return cells
    .filter((cell) => !keep.includes(cell) && masks[cell] & values)
    .map((cell) => ({ cell, mask: masks[cell] & values }));
}

/** All the places of a value in one unit also belong to a second unit: the rest of the second one loses it. */
function lockedCandidates(masks: readonly number[], size: Size): Elimination | null {
  const { units } = geometryOf(size);
  for (const unit of units) {
    for (let value = 1; value <= size; value++) {
      const because = unit.cells.filter((cell) => masks[cell] & (1 << value));
      if (because.length < 2) continue;
      for (const cleaned of units) {
        if (cleaned === unit || !because.every((cell) => cleaned.cells.includes(cell))) continue;
        const removals = removalsIn(cleaned.cells, because, 1 << value, masks);
        if (removals.length > 0) {
          return { kind: 'eliminate', technique: 'lockedCandidates', values: [value], unit, cleaned, because, removals };
        }
      }
    }
  }
  return null;
}

/** Two cells of a unit share the same two values: the rest of the unit loses both. */
function nakedPair(masks: readonly number[], size: Size): Elimination | null {
  for (const unit of geometryOf(size).units) {
    for (const first of unit.cells) {
      if (bitCount(masks[first]) !== 2) continue;
      const because = unit.cells.filter((cell) => masks[cell] === masks[first]);
      if (because.length !== 2) continue;
      const removals = removalsIn(unit.cells, because, masks[first], masks);
      if (removals.length > 0) {
        return { kind: 'eliminate', technique: 'nakedPair', values: valuesOf(masks[first]), unit, cleaned: unit, because, removals };
      }
    }
  }
  return null;
}

/** The easiest step from here, up to the techniques of `level`, or null when none applies. */
export function nextStep(grid: Grid, excluded: readonly number[], size: Size, level: Level = 'hard'): Step | null {
  const masks = possibleMasks(grid, excluded, size);
  return (
    nakedSingle(grid, masks, size) ??
    (level === 'easy' ? null : hiddenSingle(grid, masks, size)) ??
    (level === 'hard' ? lockedCandidates(masks, size) ?? nakedPair(masks, size) : null)
  );
}

function solvesWith(givens: Grid, size: Size, level: Level): boolean {
  const grid = [...givens];
  const excluded = grid.map(() => 0);
  for (;;) {
    const step = nextStep(grid, excluded, size, level);
    if (!step) return !grid.includes(0);
    if (step.kind === 'place') grid[step.cell] = step.value;
    else for (const { cell, mask } of step.removals) excluded[cell] |= mask;
  }
}

/**
 * Level of a grid with one solution, by the techniques it needs:
 * easy, naked singles alone; medium, hidden singles as well; hard, locked candidates or naked pairs as well.
 * Null when these techniques are not enough: such a grid is never offered.
 */
export function gradeOf(givens: Grid, size: Size): Level | null {
  return LEVELS.find((level) => solvesWith(givens, size, level)) ?? null;
}
