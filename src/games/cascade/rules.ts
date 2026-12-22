/** Pure rules of Cascade: no DOM, no renderer, no clock. Every function returns new values. */
import { randomInt, shuffled } from '../../core/random';

export const COLUMNS = 8;
export const ROWS = 14;
/** Smallest connected group of identical symbols that clears. */
export const GROUP_SIZE = 5;
export const MAX_LEVEL = 20;
const CELLS_PER_LEVEL = 40;
const POINTS_PER_CELL = 10;

export const KINDS = ['leaf', 'drop', 'sun', 'stone'] as const;
export type Kind = (typeof KINDS)[number];

/** Row by row from the top left corner, `COLUMNS * ROWS` entries. */
export type Grid = readonly (Kind | null)[];

export interface PieceCell { readonly x: number; readonly y: number; readonly kind: Kind }

export interface Piece {
  /** Side of the square box in which the piece rotates. */
  readonly size: number;
  /** Cells inside the box. */
  readonly cells: readonly PieceCell[];
  /** Position of the box in the well. The box may stick out, the cells may not. */
  readonly x: number;
  readonly y: number;
}

interface Shape {
  readonly size: number;
  readonly cells: readonly (readonly [x: number, y: number])[];
  /** Indices of the cells that take the second symbol in a two-symbol piece. */
  readonly second: readonly number[];
}

/** Five shapes of two to four cells: pair, stick, corner, square and fork. */
export const SHAPES: readonly Shape[] = [
  { size: 2, cells: [[0, 0], [1, 0]], second: [1] },
  { size: 3, cells: [[0, 1], [1, 1], [2, 1]], second: [2] },
  { size: 2, cells: [[0, 0], [0, 1], [1, 1]], second: [2] },
  { size: 2, cells: [[0, 0], [0, 1], [1, 0], [1, 1]], second: [2, 3] },
  { size: 3, cells: [[0, 1], [1, 1], [2, 1], [1, 0]], second: [3] },
];
const TWO_SYMBOLS_CHANCE = 0.75;

export const cellIndex = (x: number, y: number): number => y * COLUMNS + x;

export function emptyGrid(): Grid {
  return new Array<Kind | null>(COLUMNS * ROWS).fill(null);
}

/** Builds a piece at its starting place: centred, touching the top of the well. */
export function createPiece(shape: Shape, main: Kind, second: Kind = main): Piece {
  const top = Math.min(...shape.cells.map(([, y]) => y));
  return {
    size: shape.size,
    cells: shape.cells.map(([x, y], i) => ({ x, y, kind: shape.second.includes(i) ? second : main })),
    x: Math.floor((COLUMNS - shape.size) / 2),
    y: -top,
  };
}

/** Endless supply of pieces. Each run of five pieces holds every shape once, so no shape stays away for long. */
export function createSupply(random: () => number): () => Piece {
  let queue: Shape[] = [];
  return () => {
    if (queue.length === 0) queue = shuffled(random, SHAPES);
    const shape = queue.pop()!;
    const main = randomInt(random, KINDS.length);
    const shift = random() < TWO_SYMBOLS_CHANCE ? 1 + randomInt(random, KINDS.length - 1) : 0;
    return createPiece(shape, KINDS[main], KINDS[(main + shift) % KINDS.length]);
  };
}

/** Cells of the piece in well coordinates. */
export function placedCells(piece: Piece): PieceCell[] {
  return piece.cells.map(({ x, y, kind }) => ({ x: x + piece.x, y: y + piece.y, kind }));
}

export function fits(grid: Grid, piece: Piece): boolean {
  return piece.cells.every((cell) => {
    const x = cell.x + piece.x;
    const y = cell.y + piece.y;
    return x >= 0 && x < COLUMNS && y >= 0 && y < ROWS && grid[cellIndex(x, y)] === null;
  });
}

/** The moved piece, or null when something is in the way. */
export function movePiece(grid: Grid, piece: Piece, dx: number, dy: number): Piece | null {
  const moved = { ...piece, x: piece.x + dx, y: piece.y + dy };
  return fits(grid, moved) ? moved : null;
}

/** Tried in order when a piece turns next to a wall, the floor, the top or other cells. */
const NUDGES = [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -1]] as const;

/** Quarter turn, clockwise by default, nudged by one cell when needed. Null when there is no room. */
export function rotatePiece(grid: Grid, piece: Piece, clockwise = true): Piece | null {
  const last = piece.size - 1;
  const cells = piece.cells.map(({ x, y, kind }) => (clockwise ? { x: last - y, y: x, kind } : { x: y, y: last - x, kind }));
  for (const [dx, dy] of NUDGES) {
    const moved = movePiece(grid, { ...piece, cells }, dx, dy);
    if (moved) return moved;
  }
  return null;
}

/** The piece where it would land if dropped now. */
export function landPiece(grid: Grid, piece: Piece): Piece {
  let landed = piece;
  for (let next = movePiece(grid, landed, 0, 1); next; next = movePiece(grid, landed, 0, 1)) landed = next;
  return landed;
}

export function lockPiece(grid: Grid, piece: Piece): Grid {
  const result = [...grid];
  for (const { x, y, kind } of placedCells(piece)) result[cellIndex(x, y)] = kind;
  return result;
}

export interface Group { readonly kind: Kind; readonly cells: readonly number[] }

export interface Clears {
  /** Indices of the full rows, from the top. */
  readonly rows: readonly number[];
  readonly groups: readonly Group[];
  /** Every cell to remove, once each, in increasing order. */
  readonly cells: readonly number[];
}

function connectedGroups(grid: Grid): Group[] {
  const seen = new Set<number>();
  const groups: Group[] = [];
  grid.forEach((kind, start) => {
    if (kind === null || seen.has(start)) return;
    seen.add(start);
    const cells = [start];
    // `cells` grows while it is read: a breadth-first search.
    for (const cell of cells) {
      const x = cell % COLUMNS;
      const neighbours = [
        x > 0 ? cell - 1 : -1,
        x < COLUMNS - 1 ? cell + 1 : -1,
        cell - COLUMNS,
        cell + COLUMNS,
      ];
      for (const next of neighbours) {
        if (grid[next] !== kind || seen.has(next)) continue;
        seen.add(next);
        cells.push(next);
      }
    }
    groups.push({ kind, cells });
  });
  return groups;
}

/** Full rows and large groups present at the same time, or null when nothing clears. */
export function findClears(grid: Grid): Clears | null {
  const rows: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    if (grid.slice(cellIndex(0, y), cellIndex(0, y + 1)).every((kind) => kind !== null)) rows.push(y);
  }
  const groups = connectedGroups(grid).filter((group) => group.cells.length >= GROUP_SIZE);
  if (rows.length === 0 && groups.length === 0) return null;
  const cells = new Set(groups.flatMap((group) => group.cells));
  for (const y of rows) for (let x = 0; x < COLUMNS; x++) cells.add(cellIndex(x, y));
  return { rows, groups, cells: [...cells].sort((a, b) => a - b) };
}

export interface Settled {
  readonly grid: Grid;
  /** For each cell of `grid`, how many rows it fell. */
  readonly falls: readonly number[];
}

/** Removes the cells, then lets every unsupported cell fall straight down. */
export function removeAndSettle(grid: Grid, removed: readonly number[]): Settled {
  const gone = new Set(removed);
  const result: (Kind | null)[] = [...emptyGrid()];
  const falls = new Array<number>(COLUMNS * ROWS).fill(0);
  for (let x = 0; x < COLUMNS; x++) {
    let target = ROWS - 1;
    for (let y = ROWS - 1; y >= 0; y--) {
      const from = cellIndex(x, y);
      if (grid[from] === null || gone.has(from)) continue;
      const to = cellIndex(x, target);
      result[to] = grid[from];
      falls[to] = target - y;
      target--;
    }
  }
  return { grid: result, falls };
}

/** `chain` is 1 for the first clear after a landing, 2 for the clear it causes, and so on. */
export function clearScore(cellCount: number, chain: number): number {
  return cellCount * POINTS_PER_CELL * chain;
}

export function levelFor(clearedCells: number): number {
  return Math.min(MAX_LEVEL, 1 + Math.floor(clearedCells / CELLS_PER_LEVEL));
}

/** Seconds between two steps down. Calm mode never speeds up. */
export function fallInterval(level: number, calm: boolean): number {
  return calm ? 1 : 0.9 * 0.9 ** (level - 1);
}
