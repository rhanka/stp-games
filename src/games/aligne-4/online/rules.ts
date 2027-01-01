import { COLUMNS, drop, emptyBoard, isFull, landingRow, opponent, winningCells, type Board, type Player } from "../rules";
export { COLUMNS, landingRow, opponent, type Player } from "../rules";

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
