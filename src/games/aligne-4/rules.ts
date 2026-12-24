export const COLUMNS = 7;
export const ROWS = 6;

export type Player = 1 | 2;
export type Cell = 0 | Player;
/** Row by row from the top left corner: index = row * COLUMNS + column. */
export type Board = readonly Cell[];

export const emptyBoard = (): Board => Array<Cell>(COLUMNS * ROWS).fill(0);

export const opponent = (player: Player): Player => (player === 1 ? 2 : 1);

/** Every group of four aligned cells. */
export const LINES: readonly (readonly number[])[] = (() => {
  const lines: number[][] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const lastColumn = column + 3 * dc;
        if (lastColumn < 0 || lastColumn >= COLUMNS || row + 3 * dr >= ROWS) continue;
        lines.push([0, 1, 2, 3].map((i) => (row + i * dr) * COLUMNS + column + i * dc));
      }
    }
  }
  return lines;
})();

/** Row where a piece dropped in this column lands, or -1 when the column is full. */
export function landingRow(board: Board, column: number): number {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[row * COLUMNS + column] === 0) return row;
  }
  return -1;
}

/** New board after a drop. Throws when the column is full. */
export function drop(board: Board, column: number, player: Player): Board {
  const row = landingRow(board, column);
  if (row < 0) throw new Error(`Column ${column} is full`);
  const next = [...board];
  next[row * COLUMNS + column] = player;
  return next;
}

/** Cells of every completed line, without duplicates; empty when nobody has won. */
export function winningCells(board: Board): number[] {
  const cells = LINES.filter(([a, b, c, d]) => board[a] !== 0 && board[a] === board[b] && board[a] === board[c] && board[a] === board[d]);
  return [...new Set(cells.flat())];
}

export const isFull = (board: Board): boolean => board.every((cell) => cell !== 0);

export type End = { readonly kind: 'line'; readonly winner: Player; readonly cells: readonly number[] } | { readonly kind: 'full' };

/** A round as a referee sees it: nothing falls, nothing is animated. */
export interface Round {
  readonly board: Board;
  /** Columns, in order: enough to build the round again. */
  readonly moves: readonly number[];
  /** Who plays next; without meaning after the end. */
  readonly turn: Player;
  readonly end: End | null;
}

export type Refusal = 'over' | 'turn' | 'column' | 'full';

export const newRound = (first: Player = 1): Round => ({ board: emptyBoard(), moves: [], turn: first, end: null });

/** The round after this move, or why it does not count. Never throws, whatever it gets. */
export function play(round: Round, player: Player, column: number): Round | Refusal {
  if (round.end) return 'over';
  if (player !== round.turn) return 'turn';
  if (!Number.isInteger(column) || column < 0 || column >= COLUMNS) return 'column';
  if (landingRow(round.board, column) < 0) return 'full';
  const board = drop(round.board, column, player);
  const cells = winningCells(board);
  const end: End | null = cells.length > 0 ? { kind: 'line', winner: player, cells } : isFull(board) ? { kind: 'full' } : null;
  return { board, moves: [...round.moves, column], turn: opponent(player), end };
}

/** The round where these columns were played in turn, or null when one of them does not count. */
export function roundOf(first: Player, moves: Iterable<number>): Round | null {
  let round = newRound(first);
  for (const column of moves) {
    const next = play(round, round.turn, column);
    if (typeof next === 'string') return null;
    round = next;
  }
  return round;
}
