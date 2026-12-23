/**
 * What the grids of this family share: cells that hold one value, and named deductions. The same deductions prove that a grid has one answer,
 * found without guessing; say how hard it is; and explain the hint. Nothing here draws, and nothing knows which game it is.
 */

/** In the order of the difficulty. The names are those of the option of the shell. */
export const LEVELS = ['facile', 'moyen', 'difficile'] as const;
export type Level = (typeof LEVELS)[number];

export interface Puzzle {
  readonly columns: number;
  readonly rows: number;
  /** For each cell, its value from 0. */
  readonly solution: readonly number[];
  /** Cells that are written from the start, as 1. */
  readonly given?: readonly number[];
}

/** For each cell, one bit for each value that is still possible. */
export type Masks = Uint16Array;

/** One deduction, where it applies. */
export interface Step {
  /** What each of these cells can still be, afterwards. */
  readonly cells: readonly { readonly at: number; readonly mask: number }[];
  /** The cells that show it, and the parts of the grid: a line, a garden, a try. */
  readonly why?: readonly number[];
  readonly parts?: readonly number[];
  readonly text: string;
}

export interface Rule<P> {
  readonly name: string;
  /** From 0 to 2: the level of the grids that need it. */
  readonly level: number;
  /** Seen at a glance: done without a word before a hint is looked for. */
  readonly silent?: true;
  find(puzzle: P, masks: Masks): Step | null;
}

export const bit = (value: number): number => 1 << value;
export const isOne = (mask: number): boolean => mask !== 0 && (mask & (mask - 1)) === 0;
export const valueOf = (mask: number): number => 31 - Math.clz32(mask);
export function countOf(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
}

/** The cells of `cells` that would lose something, or null when none does. */
export function narrow(masks: Masks, cells: Iterable<readonly [at: number, mask: number]>): Step['cells'] | null {
  const changes: { at: number; mask: number }[] = [];
  for (const [at, mask] of cells) if ((masks[at] & mask) !== masks[at]) changes.push({ at, mask: masks[at] & mask });
  return changes.length > 0 ? changes : null;
}

export const wholeMasks = ({ columns, rows }: Puzzle, values: number): Masks => new Uint16Array(columns * rows).fill((1 << values) - 1);

/** The masks of what a player has written: `values` holds -1 for an open cell, `without` the values that were ruled out there. */
export function masksOf(puzzle: Puzzle, values: number, written: ArrayLike<number>, without?: ArrayLike<number>): Masks {
  const masks = wholeMasks(puzzle, values);
  for (let at = 0; at < masks.length; at++) masks[at] = written[at] >= 0 ? bit(written[at]) : masks[at] & ~(without?.[at] ?? 0);
  return masks;
}

export const apply = (masks: Masks, step: Step): void => {
  for (const { at, mask } of step.cells) masks[at] = mask;
};

export interface Solved {
  readonly masks: Masks;
  /** Every cell has one value left. */
  readonly done: boolean;
  /** A cell has none. */
  readonly broken: boolean;
  /** The hardest level that was needed, and how many times each deduction served. */
  readonly level: number;
  readonly used: Readonly<Record<string, number>>;
}

/** Goes on with the easiest deduction that applies, as long as there is one. Since none of them guesses, a grid that ends has one answer. */
export function solve<P extends Puzzle>(puzzle: P, rules: readonly Rule<P>[], start: Masks, most = 2): Solved {
  const masks = start.slice();
  const used: Record<string, number> = {};
  let level = 0;
  for (;;) {
    let found = false;
    for (const rule of rules) {
      if (rule.level > most) continue;
      const step = rule.find(puzzle, masks);
      if (!step) continue;
      apply(masks, step);
      used[rule.name] = (used[rule.name] ?? 0) + 1;
      level = Math.max(level, rule.level);
      found = true;
      break;
    }
    if (!found || masks.some((mask) => mask === 0)) break;
  }
  return { masks, done: masks.every(isOne), broken: masks.some((mask) => mask === 0), level, used };
}

export interface Hint extends Step {
  readonly rule: string;
}

/** The easiest deduction from here, once all that is seen at a glance is done. Null when nothing is left to find. */
export function hintFor<P extends Puzzle>(puzzle: P, rules: readonly Rule<P>[], start: Masks): Hint | null {
  const masks = start.slice();
  for (;;) {
    let glance = false;
    for (const rule of rules) {
      const step = rule.find(puzzle, masks);
      if (!step) continue;
      // A cell that is found is worth a word, even when it is easy.
      if (!rule.silent) return { ...step, rule: rule.name };
      apply(masks, step);
      glance = true;
      break;
    }
    if (!glance) return null;
  }
}

// Turned grids ------------------------------------------------------------------------------------------------------

/** The cell of a square grid that comes at `at` once it is turned one of eight ways: 0 leaves it as it is. */
export function turnedCell(side: number, at: number, way: number): number {
  let [row, column] = [Math.floor(at / side), at % side];
  if (way & 4) [row, column] = [column, row];
  if (way & 2) row = side - 1 - row;
  if (way & 1) column = side - 1 - column;
  return row * side + column;
}
export const turned = <T>(side: number, cells: readonly T[], way: number): T[] => cells.map((_, at) => cells[turnedCell(side, at, way)]);

/** The cells of each row, then of each column. */
export function linesOf(columns: number, rows: number): number[][] {
  return [
    ...Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (__, column) => row * columns + column)),
    ...Array.from({ length: columns }, (_, column) => Array.from({ length: rows }, (__, row) => row * columns + column)),
  ];
}
