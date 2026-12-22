/** Computer opponent: positional weights and mobility, searched in slices by the caller. */
import { applyMove, countDiscs, hasAnyMove, legalMoves, opponent } from './rules';
import type { Board, LegalMove, Player } from './rules';

export type AiLevel = 'facile' | 'confirme';

/** Classic square values: corners are gold, the squares next to them are traps early on. */
export const POSITION_WEIGHTS: readonly number[] = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 1, 1, 15, -5, 20,
  5, -5, 1, 1, 1, 1, -5, 5,
  5, -5, 1, 1, 1, 1, -5, 5,
  20, -5, 15, 1, 1, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

/** Nodes between two yields: one slice of work the game loop can run inside a single update. */
export const NODES_PER_SLICE = 128;

function empties(board: Board): number {
  let count = 0;
  for (const cell of board) if (cell === null) count++;
  return count;
}

/**
 * Static score of a board from `player`'s point of view: squares, mobility, then discs.
 * Discs count little while the board is open (grabbing space matters more) and take over at the end.
 */
export function evaluate(board: Board, player: Player): number {
  const rival = opponent(player);
  const counts = countDiscs(board);
  const mine = counts[player];
  const theirs = counts[rival];
  if (!hasAnyMove(board, 0) && !hasAnyMove(board, 1)) {
    return (mine - theirs) * 1000;
  }
  let positional = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === player) positional += POSITION_WEIGHTS[i];
    else if (board[i] === rival) positional -= POSITION_WEIGHTS[i];
  }
  const mobility = legalMoves(board, player).length - legalMoves(board, rival).length;
  const discWeight = empties(board) <= 10 ? 12 : 2;
  return positional + mobility * 8 + (mine - theirs) * discWeight;
}

function orderedMoves(board: Board, player: Player): LegalMove[] {
  return legalMoves(board, player).sort(
    (a, b) => POSITION_WEIGHTS[b.index] - POSITION_WEIGHTS[a.index] || a.index - b.index,
  );
}

interface NodeCounter {
  nodes: number;
}

/** Alpha-beta search. Yields every NODES_PER_SLICE nodes so the caller can slice the work across frames. */
function* search(
  board: Board,
  current: Player,
  perspective: Player,
  depth: number,
  alpha: number,
  beta: number,
  counter: NodeCounter,
): Generator<void, number> {
  counter.nodes++;
  if (counter.nodes % NODES_PER_SLICE === 0) yield;
  const moves = orderedMoves(board, current);
  if (depth === 0 || moves.length === 0) {
    // No move for the side to play: it passes, unless the rival is blocked too.
    const rivalMoves = legalMoves(board, opponent(current));
    if (moves.length === 0 && rivalMoves.length === 0) return evaluate(board, perspective);
    if (moves.length === 0) return yield* search(board, opponent(current), perspective, depth, alpha, beta, counter);
    return evaluate(board, perspective);
  }
  const maximizing = current === perspective;
  let best = maximizing ? -Infinity : Infinity;
  for (const move of moves) {
    const applied = applyMove(board, current, move.index);
    if (!applied) continue;
    const score = yield* search(applied.board, opponent(current), perspective, depth - 1, alpha, beta, counter);
    if (maximizing) {
      if (score > best) best = score;
      if (best > alpha) alpha = best;
    } else {
      if (score < best) best = score;
      if (best < beta) beta = best;
    }
    if (beta <= alpha) break;
  }
  return best;
}

/** Easy level: greedy one-ply choice on the same evaluation, with a seeded wobble between close moves. */
export function* planEasyMove(
  board: Board,
  player: Player,
  random: () => number,
): Generator<void, LegalMove | null> {
  let best: LegalMove | null = null;
  let bestScore = -Infinity;
  for (const move of orderedMoves(board, player)) {
    const applied = applyMove(board, player, move.index);
    if (!applied) continue;
    const score = evaluate(applied.board, player) + random() * 14;
    yield;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/** Strong level: alpha-beta search, three plies while the board is open and four once it thins out. */
export function* planExpertMove(
  board: Board,
  player: Player,
  random: () => number,
): Generator<void, LegalMove | null> {
  const moves = orderedMoves(board, player);
  if (moves.length === 0) return null;
  const depth = empties(board) <= 12 ? 3 : 2;
  const counter: NodeCounter = { nodes: 0 };
  let best: LegalMove | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const applied = applyMove(board, player, move.index);
    if (!applied) continue;
    // No alpha window at the root: a pruned bound could tie with the best true
    // score and the tie-break below would then pick the worse move.
    const score = yield* search(applied.board, opponent(player), player, depth, -Infinity, Infinity, counter);
    if (score > bestScore || (score === bestScore && best !== null && random() < 0.5)) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/** Plans one computer move. The generator yields progress so the game loop can slice it inside update(). */
export function planMove(
  board: Board,
  player: Player,
  level: AiLevel,
  random: () => number,
): Generator<void, LegalMove | null> {
  return level === 'facile' ? planEasyMove(board, player, random) : planExpertMove(board, player, random);
}
