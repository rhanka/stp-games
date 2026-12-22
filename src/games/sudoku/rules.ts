/**
 * Pure rules for Sudoku: no DOM, no rendering, no state.
 *
 * Three sizes (4x4, 6x6, 9x9). Values run from 1 to size, 0 means empty.
 * Every cell belongs to one row, one column and one box; each unit must
 * hold every value exactly once. A puzzle is generated from a full valid
 * solution grid by digging holes in a shuffled order while the solution
 * stays unique, so a generated puzzle always has exactly one solution.
 *
 * Levels are graded by the solving techniques needed, not only by the
 * number of givens: Facile needs only naked singles (a cell whose other
 * values are all excluded by its peers), Moyen also needs hidden singles
 * (a value that fits in only one cell of a unit), Difficile needs more.
 * Removing givens can only raise the technique needed, never lower it;
 * the digger relies on that monotonicity to land on the requested grade.
 *
 * Generation is sliced: `createDigger` plus `diggerStep` do one hole
 * attempt at a time, so the game can spread the work over several
 * `update()` calls instead of blocking a single frame.
 */
import { shuffled } from '../../core/random';

export type Size = 4 | 6 | 9;
export type LevelId = 'facile' | 'moyen' | 'difficile';
export type SymbolMode = 'digits' | 'shapes';

export const SIZES: readonly Size[] = [4, 6, 9];
export const LEVELS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];

/** French names of the four shapes used in 4x4 shapes mode, by value. */
export const SHAPE_NAMES: readonly string[] = ['rond', 'carré', 'triangle', 'losange'];

export interface Coord {
  row: number;
  col: number;
}

export interface BoxDims {
  /** Rows per box. */
  rows: number;
  /** Columns per box. */
  cols: number;
}

/** Box size for a board: 2x2, then 2 rows by 3 cols, then 3x3. */
export function boxFor(size: Size): BoxDims {
  if (size === 4) return { rows: 2, cols: 2 };
  if (size === 6) return { rows: 2, cols: 3 };
  return { rows: 3, cols: 3 };
}

export function parseSize(value: string | undefined): Size {
  return value === '6' ? 6 : value === '9' ? 9 : 4;
}

export function parseLevel(value: string | undefined): LevelId {
  return value === 'moyen' || value === 'difficile' ? value : 'facile';
}

export function parseSymbolMode(value: string | undefined): SymbolMode {
  return value === 'digits' ? 'digits' : 'shapes';
}

export function parseConflictsVisible(value: string | undefined): boolean {
  return value !== 'off';
}

/** Display name of a value: the digit, or the French shape name in shapes mode. */
export function symbolName(size: Size, mode: SymbolMode, value: number): string {
  if (mode === 'shapes' && size === 4 && value >= 1 && value <= SHAPE_NAMES.length) {
    return SHAPE_NAMES[value - 1];
  }
  return String(value);
}

/** Difficulty rank: facile < moyen < difficile. */
export function gradeRank(level: LevelId): number {
  return level === 'facile' ? 0 : level === 'moyen' ? 1 : 2;
}

export function indexOf(coord: Coord, size: Size): number {
  return coord.row * size + coord.col;
}

export function coordOf(index: number, size: Size): Coord {
  return { row: Math.floor(index / size), col: index % size };
}

export function inBounds(coord: Coord, size: Size): boolean {
  return (
    Number.isInteger(coord.row) &&
    Number.isInteger(coord.col) &&
    coord.row >= 0 &&
    coord.row < size &&
    coord.col >= 0 &&
    coord.col < size
  );
}

/** 0-based box index of a cell, row-major over the boxes. */
export function boxIndexOf(coord: Coord, size: Size): number {
  const box = boxFor(size);
  const boxesPerRow = size / box.cols;
  return Math.floor(coord.row / box.rows) * boxesPerRow + Math.floor(coord.col / box.cols);
}

/** All cells sharing the row, column or box of `coord`, without itself. */
export function peersOf(size: Size, coord: Coord): Coord[] {
  const key = indexOf(coord, size);
  const seen = new Set<number>([key]);
  const peers: Coord[] = [];
  const add = (cell: Coord): void => {
    const at = indexOf(cell, size);
    if (!seen.has(at)) {
      seen.add(at);
      peers.push(cell);
    }
  };
  for (let i = 0; i < size; i++) {
    add({ row: coord.row, col: i });
    add({ row: i, col: coord.col });
  }
  const box = boxFor(size);
  const row0 = Math.floor(coord.row / box.rows) * box.rows;
  const col0 = Math.floor(coord.col / box.cols) * box.cols;
  for (let row = row0; row < row0 + box.rows; row++) {
    for (let col = col0; col < col0 + box.cols; col++) add({ row, col });
  }
  return peers;
}

export type UnitKind = 'ligne' | 'colonne' | 'bloc';

export interface Unit {
  kind: UnitKind;
  /** 0-based index of the row, column or box. */
  index: number;
  cells: Coord[];
}

/** Every row, column and box of the board, in that order. */
export function unitsOf(size: Size): Unit[] {
  const units: Unit[] = [];
  for (let row = 0; row < size; row++) {
    units.push({
      kind: 'ligne',
      index: row,
      cells: Array.from({ length: size }, (_, col) => ({ row, col })),
    });
  }
  for (let col = 0; col < size; col++) {
    units.push({
      kind: 'colonne',
      index: col,
      cells: Array.from({ length: size }, (_, row) => ({ row, col })),
    });
  }
  const box = boxFor(size);
  const boxesPerRow = size / box.cols;
  for (let boxRow = 0; boxRow < size / box.rows; boxRow++) {
    for (let boxCol = 0; boxCol < boxesPerRow; boxCol++) {
      const cells: Coord[] = [];
      for (let row = boxRow * box.rows; row < (boxRow + 1) * box.rows; row++) {
        for (let col = boxCol * box.cols; col < (boxCol + 1) * box.cols; col++) {
          cells.push({ row, col });
        }
      }
      units.push({ kind: 'bloc', index: boxRow * boxesPerRow + boxCol, cells });
    }
  }
  return units;
}

/**
 * Values still possible in a cell: everything except the values in its
 * peers and the values in `excluded[index]` (a bit mask, bit v for value
 * v, holding hint eliminations). A filled cell has no candidates.
 */
export function candidatesOf(
  grid: readonly number[],
  size: Size,
  coord: Coord,
  excluded?: readonly number[],
): number[] {
  const index = indexOf(coord, size);
  if (grid[index] !== 0) return [];
  const blocked = new Set<number>();
  for (const peer of peersOf(size, coord)) {
    const value = grid[indexOf(peer, size)];
    if (value !== 0) blocked.add(value);
  }
  const mask = excluded?.[index] ?? 0;
  const result: number[] = [];
  for (let value = 1; value <= size; value++) {
    if (!blocked.has(value) && (mask & (1 << value)) === 0) result.push(value);
  }
  return result;
}

export interface Conflict {
  /** All cells holding the duplicated value in the unit, at least two. */
  cells: Coord[];
  value: number;
  unit: Unit;
}

/** One entry per (unit, value) placed more than once. */
export function conflictsOf(grid: readonly number[], size: Size): Conflict[] {
  const conflicts: Conflict[] = [];
  for (const unit of unitsOf(size)) {
    const byValue = new Map<number, Coord[]>();
    for (const cell of unit.cells) {
      const value = grid[indexOf(cell, size)];
      if (value === 0) continue;
      const group = byValue.get(value) ?? [];
      group.push(cell);
      byValue.set(value, group);
    }
    for (const [value, cells] of byValue) {
      if (cells.length > 1) conflicts.push({ cells, value, unit });
    }
  }
  return conflicts;
}

/** True when every cell is filled and no unit repeats a value. */
export function isCompleteNoConflict(grid: readonly number[], size: Size): boolean {
  return grid.every((value) => value !== 0) && conflictsOf(grid, size).length === 0;
}

/**
 * Count solutions of a grid by backtracking, most-constrained cell
 * first, stopping at `limit`. A conflicting grid counts 0.
 */
export function countSolutions(grid: readonly number[], size: Size, limit = 2): number {
  const board = [...grid];
  if (conflictsOf(board, size).length > 0) return 0;
  let count = 0;
  const search = (): void => {
    if (count >= limit) return;
    let bestIndex = -1;
    let bestCandidates: number[] | null = null;
    for (let index = 0; index < board.length; index++) {
      if (board[index] !== 0) continue;
      const candidates = candidatesOf(board, size, coordOf(index, size));
      if (candidates.length === 0) return;
      if (bestCandidates === null || candidates.length < bestCandidates.length) {
        bestIndex = index;
        bestCandidates = candidates;
        if (candidates.length === 1) break;
      }
    }
    if (bestIndex < 0) {
      count += 1;
      return;
    }
    const candidates = bestCandidates as number[];
    for (const value of candidates) {
      board[bestIndex] = value;
      search();
      board[bestIndex] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return count;
}

/**
 * A full valid grid, built by backtracking with shuffled candidates.
 * Always succeeds: the empty board has solutions at every size here.
 */
export function generateSolution(random: () => number, size: Size): number[] {
  const board: number[] = new Array(size * size).fill(0);
  const search = (position: number): boolean => {
    if (position >= board.length) return true;
    const coord = coordOf(position, size);
    const used = new Set<number>();
    for (const peer of peersOf(size, coord)) used.add(board[indexOf(peer, size)]);
    const options = shuffled(
      random,
      Array.from({ length: size }, (_, i) => i + 1).filter((value) => !used.has(value)),
    );
    for (const value of options) {
      board[position] = value;
      if (search(position + 1)) return true;
      board[position] = 0;
    }
    return false;
  };
  search(0);
  return board;
}

/**
 * Whether repeated single placements solve the grid. With `hidden`,
 * a value that fits in one empty cell of a unit is placed there too.
 * Returns false on a contradiction (a cell or value with no place).
 */
function solvesBySingles(grid: readonly number[], size: Size, hidden: boolean): boolean {
  const board = [...grid];
  const units = unitsOf(size);
  for (;;) {
    let progress = false;
    for (let index = 0; index < board.length; index++) {
      if (board[index] !== 0) continue;
      const candidates = candidatesOf(board, size, coordOf(index, size));
      if (candidates.length === 0) return false;
      if (candidates.length === 1) {
        board[index] = candidates[0];
        progress = true;
      }
    }
    if (hidden) {
      for (const unit of units) {
        const present = new Set(unit.cells.map((cell) => board[indexOf(cell, size)]));
        for (let value = 1; value <= size; value++) {
          if (present.has(value)) continue;
          const places = unit.cells.filter(
            (cell) =>
              board[indexOf(cell, size)] === 0 &&
              candidatesOf(board, size, cell).includes(value),
          );
          if (places.length === 0) return false;
          if (places.length === 1) {
            board[indexOf(places[0], size)] = value;
            progress = true;
          }
        }
      }
    }
    if (!progress) return board.every((value) => value !== 0);
  }
}

/**
 * Technique needed to solve a puzzle: Facile when naked singles alone
 * solve it, Moyen when hidden singles are also needed, Difficile beyond.
 */
export function gradeOf(grid: readonly number[], size: Size): LevelId {
  if (solvesBySingles(grid, size, false)) return 'facile';
  if (solvesBySingles(grid, size, true)) return 'moyen';
  return 'difficile';
}

export interface Puzzle {
  size: Size;
  /** Row-major values, 0 for a hole to fill. */
  givens: number[];
  /** The unique solution, row-major. */
  solution: number[];
}

/** Givens kept for a Facile puzzle: stop digging there when possible. */
const FACILE_GIVENS: Record<Size, number> = { 4: 8, 6: 20, 9: 36 };
/** Givens at which a Moyen or Difficile puzzle stops once graded right. */
const GRADED_GIVENS: Record<Size, Record<LevelId, number>> = {
  4: { facile: 8, moyen: 6, difficile: 5 },
  6: { facile: 20, moyen: 14, difficile: 11 },
  9: { facile: 36, moyen: 27, difficile: 24 },
};
/** Hard floor of givens while hunting for the requested grade. */
const MIN_GIVENS: Record<Size, number> = { 4: 4, 6: 9, 9: 20 };
/** Full restarts before accepting the best puzzle found. */
const MAX_RESTARTS = 60;

/**
 * Incremental puzzle digging. `diggerStep` spends one hole attempt and
 * returns false until the puzzle is ready; the caller slices steps over
 * several frames. Every accepted hole keeps exactly one solution, and
 * a hole is refused when it would push the grade past the requested
 * level, so a finished digger matches the level unless every restart
 * missed it (then the last graded puzzle is kept as a fallback).
 */
export interface Digger {
  readonly size: Size;
  readonly level: LevelId;
  readonly random: () => number;
  done: boolean;
  solution: number[];
  givens: number[];
  order: number[];
  position: number;
  restarts: number;
}

function freshDig(random: () => number, digger: Digger): void {
  digger.solution = generateSolution(random, digger.size);
  digger.givens = [...digger.solution];
  digger.order = shuffled(
    random,
    Array.from({ length: digger.size * digger.size }, (_, i) => i),
  );
  digger.position = 0;
}

export function createDigger(random: () => number, size: Size, level: LevelId): Digger {
  const digger: Digger = {
    size,
    level,
    random,
    done: false,
    solution: [],
    givens: [],
    order: [],
    position: 0,
    restarts: 0,
  };
  freshDig(random, digger);
  return digger;
}

function restartDig(digger: Digger): boolean {
  if (digger.restarts >= MAX_RESTARTS) {
    digger.done = true;
    return true;
  }
  digger.restarts += 1;
  freshDig(digger.random, digger);
  return false;
}

/** One hole attempt. Returns true when the puzzle is ready. */
export function diggerStep(digger: Digger): boolean {
  if (digger.done) return true;
  const { size, level } = digger;
  const givenCount = digger.givens.filter((value) => value !== 0).length;
  if (level === 'facile') {
    if (givenCount <= FACILE_GIVENS[size] || digger.position >= digger.order.length) {
      digger.done = true;
      return true;
    }
  } else {
    if (
      givenCount <= GRADED_GIVENS[size][level] &&
      gradeOf(digger.givens, size) === level
    ) {
      digger.done = true;
      return true;
    }
    if (givenCount <= MIN_GIVENS[size] && digger.position >= digger.order.length) {
      return restartDig(digger);
    }
    if (digger.position >= digger.order.length) {
      const grade = gradeOf(digger.givens, size);
      if (grade === level) {
        digger.done = true;
        return true;
      }
      return restartDig(digger);
    }
  }
  const index = digger.order[digger.position];
  digger.position += 1;
  if (digger.givens[index] === 0) return false;
  const previous = digger.givens[index];
  digger.givens[index] = 0;
  if (countSolutions(digger.givens, size, 2) !== 1) {
    digger.givens[index] = previous;
    return false;
  }
  if (gradeRank(gradeOf(digger.givens, size)) > gradeRank(level)) {
    digger.givens[index] = previous;
    return false;
  }
  return false;
}

export function diggerPuzzle(digger: Digger): Puzzle {
  return { size: digger.size, givens: [...digger.givens], solution: [...digger.solution] };
}

/** Whole generation in one call, for tests and short games. */
export function generatePuzzle(random: () => number, size: Size, level: LevelId): Puzzle {
  const digger = createDigger(random, size, level);
  let guard = 0;
  while (!diggerStep(digger) && guard < 100000) guard += 1;
  return diggerPuzzle(digger);
}

export type HintTechnique = 'case-nue' | 'case-cachée' | 'paire-nue' | 'paire-pointante';

export type Hint =
  | {
      kind: 'place';
      technique: 'case-nue' | 'case-cachée';
      index: number;
      value: number;
      /** One-line French explanation naming the technique and why. */
      reasonFr: string;
    }
  | {
      kind: 'eliminate';
      technique: 'paire-nue' | 'paire-pointante';
      /** Cells that lose candidates, with the values they lose. */
      removals: { index: number; values: number[] }[];
      /** Index of one involved cell, for the on-board marker. */
      index: number;
      reasonFr: string;
    };

function unitLabel(unit: Unit): string {
  if (unit.kind === 'ligne') return `ligne ${unit.index + 1}`;
  if (unit.kind === 'colonne') return `colonne ${unit.index + 1}`;
  return 'bloc';
}

function blocPosition(size: Size, unit: Unit): string {
  const box = boxFor(size);
  const boxesPerRow = size / box.cols;
  const boxRow = Math.floor(unit.index / boxesPerRow);
  const boxCol = unit.index % boxesPerRow;
  const vertical = boxRow === 0 ? 'haut' : boxRow === size / box.rows - 1 ? 'bas' : 'milieu';
  const horizontal = boxCol === 0 ? 'gauche' : boxCol === boxesPerRow - 1 ? 'droite' : 'centre';
  return boxRow === 0 && boxCol === 0
    ? 'bloc en haut à gauche'
    : `bloc ${vertical === 'milieu' && horizontal === 'centre' ? 'du centre' : `en ${vertical} à ${horizontal}`}`;
}

/** Unit phrase with its article, for French sentences. */
function unitPhrase(size: Size, unit: Unit): string {
  if (unit.kind === 'bloc') return blocPosition(size, unit).replace(/^bloc/, 'le bloc');
  return `la ${unitLabel(unit)}`;
}

/**
 * One helpful move from the current grid: a forced placement, or a set
 * of candidate eliminations, with the technique named in French.
 * `nameOf` turns a value into its digit or shape name. Returns null
 * when no simple technique applies. Logic-based only: hints follow
 * the current grid, so an earlier wrong placement can mislead them
 * (undo is always available).
 */
export function findHint(
  grid: readonly number[],
  excluded: readonly number[],
  size: Size,
  nameOf: (value: number) => string,
): Hint | null {
  const units = unitsOf(size);
  const allCandidates = (): number[][] =>
    Array.from({ length: size * size }, (_, index) =>
      grid[index] === 0 ? candidatesOf(grid, size, coordOf(index, size), excluded) : [],
    );
  const candidates = allCandidates();

  // Naked single: an empty cell with exactly one candidate.
  for (let index = 0; index < candidates.length; index++) {
    if (candidates[index].length === 1) {
      const coord = coordOf(index, size);
      const value = candidates[index][0];
      return {
        kind: 'place',
        technique: 'case-nue',
        index,
        value,
        reasonFr:
          `Case nue : seul « ${nameOf(value)} » peut aller ligne ${coord.row + 1}, ` +
          `colonne ${coord.col + 1}, car ses pairs bloquent le reste.`,
      };
    }
  }

  // Hidden single: a value with exactly one place in a unit.
  for (const unit of units) {
    const present = new Set(unit.cells.map((cell) => grid[indexOf(cell, size)]));
    for (let value = 1; value <= size; value++) {
      if (present.has(value)) continue;
      const places = unit.cells.filter((cell) =>
        candidates[indexOf(cell, size)].includes(value),
      );
      if (places.length === 1) {
        const coord = places[0];
        return {
          kind: 'place',
          technique: 'case-cachée',
          index: indexOf(coord, size),
          value,
          reasonFr:
            `Case cachée : « ${nameOf(value)} » n’a qu’une place dans ${unitPhrase(size, unit)} : ` +
            `ligne ${coord.row + 1}, colonne ${coord.col + 1}.`,
        };
      }
    }
  }

  // Naked pair: two cells of a unit hold the same two candidates, so
  // no other cell of the unit can take those values.
  for (const unit of units) {
    const empties = unit.cells.filter((cell) => grid[indexOf(cell, size)] === 0);
    const pairs = empties.filter((cell) => candidates[indexOf(cell, size)].length === 2);
    for (let a = 0; a < pairs.length; a++) {
      for (let b = a + 1; b < pairs.length; b++) {
        const keyA = candidates[indexOf(pairs[a], size)].join(',');
        const keyB = candidates[indexOf(pairs[b], size)].join(',');
        if (keyA !== keyB) continue;
        const values = candidates[indexOf(pairs[a], size)];
        const removals = empties
          .filter((cell) => cell !== pairs[a] && cell !== pairs[b])
          .map((cell) => ({
            index: indexOf(cell, size),
            values: candidates[indexOf(cell, size)].filter((value) => values.includes(value)),
          }))
          .filter((removal) => removal.values.length > 0);
        if (removals.length === 0) continue;
        const names = values.map(nameOf).join(' et ');
        return {
          kind: 'eliminate',
          technique: 'paire-nue',
          removals,
          index: indexOf(pairs[a], size),
          reasonFr:
            `Paire nue : « ${names} » dans ${unitPhrase(size, unit)}, gardées par deux cases.`,
        };
      }
    }
  }

  // Pointing pair: in a box, a value confined to one row (or column)
  // cannot appear elsewhere in that row (or column).
  for (const unit of units.filter((candidate) => candidate.kind === 'bloc')) {
    for (let value = 1; value <= size; value++) {
      const places = unit.cells.filter(
        (cell) =>
          grid[indexOf(cell, size)] === 0 && candidates[indexOf(cell, size)].includes(value),
      );
      if (places.length === 0) continue;
      const sameRow = places.every((cell) => cell.row === places[0].row);
      const sameCol = places.every((cell) => cell.col === places[0].col);
      if (!sameRow && !sameCol) continue;
      const inBox = new Set(unit.cells.map((cell) => indexOf(cell, size)));
      const removals = (sameRow
        ? Array.from({ length: size }, (_, col) => ({ row: places[0].row, col }))
        : Array.from({ length: size }, (_, row) => ({ row, col: places[0].col }))
      )
        .filter((cell) => !inBox.has(indexOf(cell, size)))
        .filter((cell) => grid[indexOf(cell, size)] === 0)
        .filter((cell) => candidates[indexOf(cell, size)].includes(value))
        .map((cell) => ({ index: indexOf(cell, size), values: [value] }));
      if (removals.length === 0) continue;
      const line = sameRow
        ? `ligne ${places[0].row + 1}`
        : `colonne ${places[0].col + 1}`;
      return {
        kind: 'eliminate',
        technique: 'paire-pointante',
        removals,
        index: indexOf(places[0], size),
        reasonFr:
          `Paire pointante : « ${nameOf(value)} » sur la ${line} dans ${unitPhrase(size, unit)}, retiré ailleurs.`,
      };
    }
  }
  return null;
}
