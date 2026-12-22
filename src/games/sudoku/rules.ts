/**
 * Pure rules of Sudoku: no DOM, no rendering, no state.
 *
 * Three sizes: 4x4 (2x2 boxes), 6x6 (boxes of 2 rows by 3 columns) and 9x9 (3x3 boxes).
 * A grid is a row-major list of values, 1 to size, with 0 for an empty cell.
 * A set of values is a bit mask: bit v stands for value v.
 */
export type Size = 4 | 6 | 9;
export const SIZES: readonly Size[] = [4, 6, 9];
export type Grid = readonly number[];

export type UnitKind = 'row' | 'column' | 'box';

export interface Unit {
  readonly kind: UnitKind;
  /** 0-based; boxes are counted from left to right, then from top to bottom. */
  readonly index: number;
  readonly cells: readonly number[];
}

export interface Geometry {
  readonly size: Size;
  readonly cellCount: number;
  readonly boxRows: number;
  readonly boxCols: number;
  /** Rows, then columns, then boxes. */
  readonly units: readonly Unit[];
  /** For each cell, the other cells of its row, column and box. */
  readonly peers: readonly (readonly number[])[];
  /** Mask of every value. */
  readonly all: number;
}

function buildGeometry(size: Size): Geometry {
  const boxRows = size === 9 ? 3 : 2;
  const boxCols = size === 4 ? 2 : 3;
  const cells = Array.from({ length: size * size }, (_, index) => index);
  const boxOf = (cell: number) =>
    Math.floor(rowOf(cell, size) / boxRows) * (size / boxCols) + Math.floor(colOf(cell, size) / boxCols);
  const group = (kind: UnitKind, of: (cell: number) => number): Unit[] =>
    Array.from({ length: size }, (_, index) => ({ kind, index, cells: cells.filter((cell) => of(cell) === index) }));
  const units = [
    ...group('row', (cell) => rowOf(cell, size)),
    ...group('column', (cell) => colOf(cell, size)),
    ...group('box', boxOf),
  ];
  const peers = cells.map((cell) => {
    const seen = new Set(units.filter((unit) => unit.cells.includes(cell)).flatMap((unit) => unit.cells));
    seen.delete(cell);
    return [...seen];
  });
  return { size, cellCount: cells.length, boxRows, boxCols, units, peers, all: (2 << size) - 2 };
}

const geometries = new Map<Size, Geometry>();

export function geometryOf(size: Size): Geometry {
  let geometry = geometries.get(size);
  if (!geometry) geometries.set(size, (geometry = buildGeometry(size)));
  return geometry;
}

export function rowOf(cell: number, size: Size): number {
  return Math.floor(cell / size);
}

export function colOf(cell: number, size: Size): number {
  return cell % size;
}

export interface BoxPlace {
  vertical: 'top' | 'middle' | 'bottom';
  horizontal: 'left' | 'centre' | 'right';
}

/** Where a box is on the board, to name it in a sentence. */
export function boxPlace(size: Size, box: number): BoxPlace {
  const { boxRows, boxCols } = geometryOf(size);
  const across = size / boxCols;
  const down = size / boxRows;
  const row = Math.floor(box / across);
  const col = box % across;
  return {
    vertical: row === 0 ? 'top' : row === down - 1 ? 'bottom' : 'middle',
    horizontal: col === 0 ? 'left' : col === across - 1 ? 'right' : 'centre',
  };
}

export function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
}

/** Values of a mask, in ascending order. */
export function valuesOf(mask: number): number[] {
  const values: number[] = [];
  for (let value = 1; mask >> value; value++) if (mask & (1 << value)) values.push(value);
  return values;
}

/** Values that no peer holds, for an empty cell; 0 for a filled one. */
export function candidateMask(grid: Grid, size: Size, cell: number): number {
  if (grid[cell]) return 0;
  const { peers, all } = geometryOf(size);
  let mask = all;
  for (const peer of peers[cell]) mask &= ~(1 << grid[peer]);
  return mask;
}

export interface Conflict {
  value: number;
  unit: Unit;
  /** Every cell of the unit that holds the value: at least two. */
  cells: number[];
}

/** One entry for each value placed more than once in a unit. */
export function conflictsOf(grid: Grid, size: Size): Conflict[] {
  const conflicts: Conflict[] = [];
  for (const unit of geometryOf(size).units) {
    for (let value = 1; value <= size; value++) {
      const cells = unit.cells.filter((cell) => grid[cell] === value);
      if (cells.length > 1) conflicts.push({ value, unit, cells });
    }
  }
  return conflicts;
}

export function isSolved(grid: Grid, size: Size): boolean {
  return grid.every((value) => value !== 0) && conflictsOf(grid, size).length === 0;
}

/**
 * Solutions of a grid, up to `limit`, by backtracking on the most constrained cell.
 * `order` can shuffle the values tried in a cell, to draw a random full grid.
 */
export function solutionsOf(grid: Grid, size: Size, limit: number, order = (values: number[]) => values): number[][] {
  const { cellCount } = geometryOf(size);
  const board = [...grid];
  const found: number[][] = [];
  if (conflictsOf(board, size).length > 0) return found;
  const search = () => {
    let best = -1;
    let bestMask = 0;
    let bestCount = size + 1;
    for (let cell = 0; cell < cellCount && bestCount > 1; cell++) {
      if (board[cell]) continue;
      const mask = candidateMask(board, size, cell);
      const count = bitCount(mask);
      if (count < bestCount) [best, bestMask, bestCount] = [cell, mask, count];
    }
    if (best < 0) {
      found.push([...board]);
      return;
    }
    for (const value of order(valuesOf(bestMask))) {
      board[best] = value;
      search();
      if (found.length >= limit) break;
    }
    board[best] = 0;
  };
  search();
  return found;
}

/** The solution of a grid that has exactly one, or null. */
export function uniqueSolution(grid: Grid, size: Size): number[] | null {
  const solutions = solutionsOf(grid, size, 2);
  return solutions.length === 1 ? solutions[0] : null;
}
