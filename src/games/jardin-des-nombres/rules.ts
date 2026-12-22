/**
 * Pure rules for Jardin des nombres: no DOM, no rendering, no state.
 *
 * A round shows a 5x5 garden of tiles numbered 1 to 9 and a target.
 * The player traces a simple path through orthogonally adjacent tiles
 * (no tile twice) whose sum — or, at the Multiplication level, whose
 * product — equals the target. At least two tiles are always required.
 * Flowered tiles are replaced by gravity refill: each column settles
 * downwards and new tiles fill the top of the column.
 *
 * The target is chosen from a real path of the current board, so a
 * solution always exists. Enumeration of all simple paths up to the
 * level length is cheap on a 5x5 board, and a plain adjacent pair is
 * the absolute fallback, which makes the guarantee hold for any board.
 */
import { randomInt } from '../../core/random';

export const COLS = 5;
export const ROWS = 5;
export const TILE_COUNT = COLS * ROWS;
export const TILE_MIN = 1;
export const TILE_MAX = 9;
/** Number of targets in one round. There is no countdown. */
export const ROUND_TARGETS = 10;
/** A flowering path always uses at least this many tiles. */
export const MIN_PATH_LENGTH = 2;

export type LevelId = 'add10' | 'add20' | 'mult';
export type Operation = 'add' | 'mult';

export interface Coord {
  row: number;
  col: number;
}

/** Board values in row-major order, length TILE_COUNT. */
export type Board = readonly number[];

export function indexOf(coord: Coord): number {
  return coord.row * COLS + coord.col;
}

export function coordOf(index: number): Coord {
  return { row: Math.floor(index / COLS), col: index % COLS };
}

export function inBounds(coord: Coord): boolean {
  return (
    Number.isInteger(coord.row) &&
    Number.isInteger(coord.col) &&
    coord.row >= 0 &&
    coord.row < ROWS &&
    coord.col >= 0 &&
    coord.col < COLS
  );
}

/** Orthogonal neighbours inside the board, in up, right, down, left order. */
export function neighbours(coord: Coord): Coord[] {
  const steps: readonly Coord[] = [
    { row: coord.row - 1, col: coord.col },
    { row: coord.row, col: coord.col + 1 },
    { row: coord.row + 1, col: coord.col },
    { row: coord.row, col: coord.col - 1 },
  ];
  return steps.filter(inBounds);
}

export function areAdjacent(a: Coord, b: Coord): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function operationOf(level: LevelId): Operation {
  return level === 'mult' ? 'mult' : 'add';
}

/** Longest path the level asks for. Multiplication uses pairs. */
export function maxPathLength(level: LevelId): number {
  if (level === 'add10') return 4;
  if (level === 'add20') return 5;
  return 2;
}

/** One random tile value in [TILE_MIN, TILE_MAX]. */
export function randomTile(random: () => number): number {
  return TILE_MIN + randomInt(random, TILE_MAX - TILE_MIN + 1);
}

/** A fresh garden: TILE_COUNT independent values from 1 to 9. */
export function generateBoard(random: () => number): number[] {
  return Array.from({ length: TILE_COUNT }, () => randomTile(random));
}

export function pathTerms(board: Board, path: readonly Coord[]): number[] {
  return path.map((coord) => board[indexOf(coord)]);
}

/** Sum for addition levels, product for Multiplication. Empty path: identity. */
export function pathValue(board: Board, path: readonly Coord[], level: LevelId): number {
  const terms = pathTerms(board, path);
  if (operationOf(level) === 'mult') {
    return terms.reduce((acc, value) => acc * value, 1);
  }
  return terms.reduce((acc, value) => acc + value, 0);
}

/** Non-empty, in bounds, no tile twice, consecutive tiles adjacent. */
export function isSimplePath(path: readonly Coord[]): boolean {
  if (path.length === 0) return false;
  const seen = new Set<number>();
  for (let i = 0; i < path.length; i++) {
    const coord = path[i];
    if (!inBounds(coord)) return false;
    const key = indexOf(coord);
    if (seen.has(key)) return false;
    seen.add(key);
    if (i > 0 && !areAdjacent(path[i - 1], coord)) return false;
  }
  return true;
}

/** A path that flowers: simple, at least MIN_PATH_LENGTH tiles, value equals target. */
export function isValidPath(
  board: Board,
  path: readonly Coord[],
  target: number,
  level: LevelId,
): boolean {
  return (
    path.length >= MIN_PATH_LENGTH &&
    isSimplePath(path) &&
    pathValue(board, path, level) === target &&
    pathTerms(board, path).every((value) => Number.isInteger(value) && value >= TILE_MIN && value <= TILE_MAX)
  );
}

function combine(operation: Operation, current: number, value: number): number {
  return operation === 'mult' ? current * value : current + value;
}

function identity(operation: Operation): number {
  return operation === 'mult' ? 1 : 0;
}

/**
 * First simple path of at least MIN_PATH_LENGTH tiles whose value equals
 * target, searching by increasing length, or null. All tile values are
 * positive, so a partial sum (or product) above the target cannot recover.
 */
export function findPath(
  board: Board,
  target: number,
  level: LevelId,
  limit?: number,
): Coord[] | null {
  const operation = operationOf(level);
  const max = limit ?? maxPathLength(level);
  for (let length = MIN_PATH_LENGTH; length <= max; length++) {
    const found = searchExactLength(board, target, operation, length);
    if (found) return found;
  }
  return null;
}

function searchExactLength(
  board: Board,
  target: number,
  operation: Operation,
  length: number,
): Coord[] | null {
  const visited = new Set<number>();
  const path: Coord[] = [];
  const walk = (coord: Coord, value: number): Coord[] | null => {
    path.push(coord);
    visited.add(indexOf(coord));
    const next = combine(operation, value, board[indexOf(coord)]);
    let result: Coord[] | null = null;
    if (path.length === length) {
      if (next === target) result = [...path];
    } else if (next <= target) {
      for (const neighbour of neighbours(coord)) {
        if (visited.has(indexOf(neighbour))) continue;
        result = walk(neighbour, next);
        if (result) break;
      }
    }
    path.pop();
    visited.delete(indexOf(coord));
    return result;
  };
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const found = walk({ row, col }, identity(operation));
      if (found) return found;
    }
  }
  return null;
}

export interface TargetChoice {
  target: number;
  solution: Coord[];
}

interface Candidate {
  path: Coord[];
  value: number;
}

/** Every simple path with length in [MIN_PATH_LENGTH, maxLength], in board order. */
function enumeratePaths(board: Board, level: LevelId, maxLength: number): Candidate[] {
  const operation = operationOf(level);
  const candidates: Candidate[] = [];
  const visited = new Set<number>();
  const path: Coord[] = [];
  const walk = (coord: Coord, value: number): void => {
    path.push(coord);
    visited.add(indexOf(coord));
    const next = combine(operation, value, board[indexOf(coord)]);
    if (path.length >= MIN_PATH_LENGTH) {
      candidates.push({ path: [...path], value: next });
    }
    if (path.length < maxLength) {
      for (const neighbour of neighbours(coord)) {
        if (!visited.has(indexOf(neighbour))) walk(neighbour, next);
      }
    }
    path.pop();
    visited.delete(indexOf(coord));
  };
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      walk({ row, col }, identity(operation));
    }
  }
  return candidates;
}

/**
 * Pick a target that the current board can always reach: the target is the
 * value of a real path of the board, so that path itself is a solution.
 * Preferred tiers keep Addition jusqu'à 10 at or below 10, Addition
 * jusqu'à 20 at or below 20 (preferring above 10), and Multiplication to
 * pairs of factors from 2 to 9. If a pathological board offers none of a
 * tier, the next tier applies; adjacent pairs always exist, so this never
 * fails.
 */
export function chooseTarget(board: Board, random: () => number, level: LevelId): TargetChoice {
  const candidates = enumeratePaths(board, level, maxPathLength(level));
  const tiers: Candidate[][] =
    level === 'mult'
      ? [
          candidates.filter(
            (candidate) =>
              candidate.path.length === 2 &&
              pathTerms(board, candidate.path).every((value) => value >= 2),
          ),
          candidates.filter((candidate) => candidate.path.length === 2),
        ]
      : level === 'add20'
        ? [
            candidates.filter((candidate) => candidate.value > 10 && candidate.value <= 20),
            candidates.filter((candidate) => candidate.value <= 20),
          ]
        : [candidates.filter((candidate) => candidate.value <= 10)];
  const tier = tiers.find((list) => list.length > 0) ?? candidates;
  const chosen = tier[randomInt(random, tier.length)];
  return { target: chosen.value, solution: chosen.path };
}

export interface RefillResult {
  board: number[];
  /**
   * Per tile, how many rows above its final cell the tile starts from.
   * Retained tiles start where they were (the distance they fall);
   * new tiles in a column all start the same number of rows above the
   * board so the column slides down as one block.
   */
  fallRows: number[];
}

/**
 * Remove the flowered tiles with gravity: in each column the retained
 * tiles keep their order and settle to the bottom, and fresh tiles
 * from 1 to 9 fill the emptied top cells. Tiles never change column.
 */
export function refillBoard(
  board: Board,
  removed: readonly Coord[],
  random: () => number,
): RefillResult {
  const removedIndex = new Set(
    removed.filter(inBounds).map((coord) => indexOf(coord)),
  );
  const next: number[] = new Array(TILE_COUNT).fill(TILE_MIN);
  const fallRows: number[] = new Array(TILE_COUNT).fill(0);
  for (let col = 0; col < COLS; col++) {
    const retained: { row: number; value: number }[] = [];
    for (let row = 0; row < ROWS; row++) {
      const index = row * COLS + col;
      if (!removedIndex.has(index)) retained.push({ row, value: board[index] });
    }
    const freshCount = ROWS - retained.length;
    for (let row = 0; row < freshCount; row++) {
      const index = row * COLS + col;
      next[index] = randomTile(random);
      fallRows[index] = freshCount;
    }
    retained.forEach((tile, position) => {
      const row = freshCount + position;
      const index = row * COLS + col;
      next[index] = tile.value;
      fallRows[index] = row - tile.row;
    });
  }
  return { board: next, fallRows };
}

