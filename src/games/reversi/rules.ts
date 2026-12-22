/** Pure Reversi rules on an 8x8 board. No DOM, no rendering, no state kept between calls. */

export type Player = 0 | 1;
export type Cell = Player | null;
/** 64 cells, row-major: index = row * 8 + column, row 0 at the top. */
export type Board = readonly Cell[];

export const SIZE = 8;
export const CELLS = SIZE * SIZE;

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

export function opponent(player: Player): Player {
  return player === 0 ? 1 : 0;
}

export function rowOf(index: number): number {
  return Math.floor(index / SIZE);
}

export function columnOf(index: number): number {
  return index % SIZE;
}

export function indexOf(row: number, column: number): number {
  return row * SIZE + column;
}

function inside(row: number, column: number): boolean {
  return row >= 0 && row < SIZE && column >= 0 && column < SIZE;
}

/** The standard starting position: each player holds one pair of the centre four. */
export function initialBoard(): Cell[] {
  const board: Cell[] = Array.from({ length: CELLS }, () => null);
  board[indexOf(3, 3)] = 0;
  board[indexOf(4, 4)] = 0;
  board[indexOf(3, 4)] = 1;
  board[indexOf(4, 3)] = 1;
  return board;
}

/**
 * Discs that playing `player` at `index` would flip, in direction order.
 * Empty when the move is not legal: outside the board, occupied, or flips nothing.
 */
export function flipsFor(board: Board, player: Player, index: number): number[] {
  if (index < 0 || index >= CELLS || board[index] !== null) return [];
  const rival = opponent(player);
  const row = rowOf(index);
  const column = columnOf(index);
  const flips: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    const line: number[] = [];
    let r = row + dr;
    let c = column + dc;
    while (inside(r, c) && board[indexOf(r, c)] === rival) {
      line.push(indexOf(r, c));
      r += dr;
      c += dc;
    }
    if (line.length > 0 && inside(r, c) && board[indexOf(r, c)] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

export interface LegalMove {
  index: number;
  flips: readonly number[];
}

export function legalMoves(board: Board, player: Player): LegalMove[] {
  const moves: LegalMove[] = [];
  for (let index = 0; index < CELLS; index++) {
    if (board[index] !== null) continue;
    const flips = flipsFor(board, player, index);
    if (flips.length > 0) moves.push({ index, flips });
  }
  return moves;
}

export function hasAnyMove(board: Board, player: Player): boolean {
  for (let index = 0; index < CELLS; index++) {
    if (board[index] === null && flipsFor(board, player, index).length > 0) return true;
  }
  return false;
}

/** New board after a legal move, or null when the move is not legal. The input board is untouched. */
export function applyMove(board: Board, player: Player, index: number): { board: Cell[]; flips: number[] } | null {
  const flips = flipsFor(board, player, index);
  if (flips.length === 0) return null;
  const next: Cell[] = [...board];
  next[index] = player;
  for (const flip of flips) next[flip] = player;
  return { board: next, flips };
}

export function countDiscs(board: Board): readonly [number, number] {
  let first = 0;
  let second = 0;
  for (const cell of board) {
    if (cell === 0) first++;
    else if (cell === 1) second++;
  }
  return [first, second];
}

/** True when neither player can move: the board is full, or the remaining empties flip nothing for anyone. */
export function isTerminal(board: Board): boolean {
  return !hasAnyMove(board, 0) && !hasAnyMove(board, 1);
}

export type TurnResolution =
  | { kind: 'play'; player: Player }
  | { kind: 'pass'; passer: Player; player: Player }
  | { kind: 'end'; counts: readonly [number, number] };

/**
 * Who moves next, given that `next` was due to move (usually the opponent of the player who just played).
 * A player with no legal move passes; the game ends only when both players are blocked.
 */
export function resolveTurn(board: Board, next: Player): TurnResolution {
  if (hasAnyMove(board, next)) return { kind: 'play', player: next };
  const other = opponent(next);
  if (hasAnyMove(board, other)) return { kind: 'pass', passer: next, player: other };
  return { kind: 'end', counts: countDiscs(board) };
}
