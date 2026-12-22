/** Computer opponent: three levels (facile, moyen, difficile), searched in slices by the caller. */
import { countDiscs, opponent } from './rules';
import type { Board, Cell, LegalMove, Player } from './rules';

export type AiLevel = 'facile' | 'moyen' | 'difficile';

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

/** Most search nodes for the hardest level: the answer stays inside its time budget in every position. */
export const DIFFICULT_NODE_BUDGET = 7000;

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

const CORNERS: readonly { corner: number; edges: readonly number[]; diagonal: number }[] = [
  { corner: 0, edges: [1, 8], diagonal: 9 },
  { corner: 7, edges: [6, 15], diagonal: 14 },
  { corner: 56, edges: [48, 57], diagonal: 49 },
  { corner: 63, edges: [55, 62], diagonal: 54 },
];

/** Whether playing at `index` flips at least one rival disc (no allocation, for evaluation). */
function hasFlip(board: Board, player: Player, index: number): boolean {
  const rival = opponent(player);
  const row = Math.floor(index / 8);
  const column = index % 8;
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = column + dc;
    if (r < 0 || r >= 8 || c < 0 || c >= 8 || board[r * 8 + c] !== rival) continue;
    do {
      r += dr;
      c += dc;
    } while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === rival);
    if (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === player) return true;
  }
  return false;
}

function countMoves(board: Board, player: Player): number {
  let count = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null && hasFlip(board, player, i)) count++;
  }
  return count;
}

/** Legal moves with their flips, without probing every empty square through the allocating rules path. */
function legalMovesFast(board: Board, player: Player): LegalMove[] {
  const rival = opponent(player);
  const moves: LegalMove[] = [];
  for (let index = 0; index < 64; index++) {
    if (board[index] !== null) continue;
    const row = Math.floor(index / 8);
    const column = index % 8;
    let flips: number[] | null = null;
    for (const [dr, dc] of DIRECTIONS) {
      let r = row + dr;
      let c = column + dc;
      if (r < 0 || r >= 8 || c < 0 || c >= 8 || board[r * 8 + c] !== rival) continue;
      do {
        r += dr;
        c += dc;
      } while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === rival);
      if (r < 0 || r >= 8 || c < 0 || c >= 8 || board[r * 8 + c] !== player) continue;
      // The run qualifies: collect it now, and only then allocate.
      flips ??= [];
      let fr = row + dr;
      let fc = column + dc;
      while (board[fr * 8 + fc] === rival) {
        flips.push(fr * 8 + fc);
        fr += dr;
        fc += dc;
      }
    }
    if (flips !== null && flips.length > 0) moves.push({ index, flips });
  }
  return moves;
}

function empties(board: Board): number {
  let count = 0;
  for (const cell of board) if (cell === null) count++;
  return count;
}

/**
 * Static score of a board from `player`'s point of view: squares, mobility, then discs.
 * Discs count little while the board is open (grabbing space matters more) and take over at the end.
 * The squares beside a taken corner turn good once the corner is held, so their value follows it.
 */
export function evaluate(board: Board, player: Player): number {
  const rival = opponent(player);
  let positional = 0;
  let mine = 0;
  let theirs = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === player) {
      positional += POSITION_WEIGHTS[i];
      mine++;
    } else if (board[i] === rival) {
      positional -= POSITION_WEIGHTS[i];
      theirs++;
    }
  }
  for (const { corner, edges, diagonal } of CORNERS) {
    if (board[corner] === null) continue;
    const heldByPlayer = board[corner] === player;
    const retune = (index: number, value: number): void => {
      if (board[index] === player) positional += (heldByPlayer ? value : -value) - POSITION_WEIGHTS[index];
      else if (board[index] === rival) positional += POSITION_WEIGHTS[index] - (heldByPlayer ? value : -value);
    };
    for (const index of edges) retune(index, 15);
    retune(diagonal, 25);
  }
  let myMoves = 0;
  let rivalMoves = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== null) continue;
    // One walk per direction settles both sides: the first disc met owns the
    // run, and the anchor behind it decides who could flip along this line.
    const row = Math.floor(i / 8);
    const column = i % 8;
    let mineHere = false;
    let theirsHere = false;
    for (const [dr, dc] of DIRECTIONS) {
      let r = row + dr;
      let c = column + dc;
      if (r < 0 || r >= 8 || c < 0 || c >= 8) continue;
      const first = board[r * 8 + c];
      if (first === null) continue;
      const anchor = first === player ? rival : player;
      do {
        r += dr;
        c += dc;
      } while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === first);
      if (r < 0 || r >= 8 || c < 0 || c >= 8 || board[r * 8 + c] !== anchor) continue;
      if (first === player) theirsHere = true;
      else mineHere = true;
      if (mineHere && theirsHere) break;
    }
    if (mineHere) myMoves++;
    if (theirsHere) rivalMoves++;
  }
  if (myMoves === 0 && rivalMoves === 0) return (mine - theirs) * 1000;
  const emptyCount = 64 - mine - theirs;
  const discWeight = emptyCount <= 10 ? 12 : emptyCount <= 20 ? 5 : 2;
  return positional + (myMoves - rivalMoves) * 8 + (mine - theirs) * discWeight;
}

function orderedMoves(board: Board, player: Player): LegalMove[] {
  return legalMovesFast(board, player).sort(
    (a, b) => POSITION_WEIGHTS[b.index] - POSITION_WEIGHTS[a.index] || a.index - b.index,
  );
}

function applyFast(board: Board, player: Player, move: LegalMove): Cell[] {
  const next: Cell[] = [...board];
  next[move.index] = player;
  for (const flip of move.flips) next[flip] = player;
  return next;
}

interface NodeCounter {
  nodes: number;
  limit: number;
  aborted: boolean;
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
  if (counter.nodes > counter.limit) {
    counter.aborted = true;
    return 0;
  }
  if (counter.nodes % NODES_PER_SLICE === 0) yield;
  // At the horizon the static evaluation is the score, move or pass alike:
  // generating moves here would only be thrown away.
  if (depth === 0) return evaluate(board, perspective);
  const moves = orderedMoves(board, current);
  if (moves.length === 0) {
    // No move for the side to play: it passes, unless the rival is blocked too.
    if (countMoves(board, opponent(current)) === 0) return evaluate(board, perspective);
    return yield* search(board, opponent(current), perspective, depth, alpha, beta, counter);
  }
  const maximizing = current === perspective;
  let best = maximizing ? -Infinity : Infinity;
  for (const move of moves) {
    const applied = applyFast(board, current, move);
    const score = yield* search(applied, opponent(current), perspective, depth - 1, alpha, beta, counter);
    if (counter.aborted) return 0;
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

/** One root search at `depth` plies past its own move. A null result with `counter.aborted` means "not finished". */
function* searchRoot(
  board: Board,
  player: Player,
  depth: number,
  random: () => number,
  counter: NodeCounter,
): Generator<void, LegalMove | null> {
  const moves = orderedMoves(board, player);
  let best: LegalMove | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const applied = applyFast(board, player, move);
    // No alpha window at the root: a pruned bound could tie with the best true
    // score and the tie-break below would then pick the worse move.
    const score = yield* search(applied, opponent(player), player, depth, -Infinity, Infinity, counter);
    if (counter.aborted) return null;
    if (score > bestScore || (score === bestScore && best !== null && random() < 0.5)) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/**
 * Easy level: greedy on discs flipped, barely on position, with a seeded wobble
 * and an occasional move played blind. A child who guards corners and mobility
 * beats it, but it still takes the obvious disc grabs.
 */
export function* planFacileMove(
  board: Board,
  player: Player,
  random: () => number,
): Generator<void, LegalMove | null> {
  const moves = orderedMoves(board, player);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  if (random() < 0.15) {
    yield;
    return moves[Math.floor(random() * moves.length)];
  }
  let best: LegalMove | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const applied = applyFast(board, player, move);
    const counts = countDiscs(applied);
    const score =
      move.flips.length * 3 +
      (counts[player] - counts[opponent(player)]) * 2 +
      POSITION_WEIGHTS[move.index] * 0.15 +
      random() * 24;
    yield;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/** Kept name for the easy planner. */
export const planEasyMove = planFacileMove;

/** Middle level: alpha-beta three plies deep, four once the board thins out. */
export function* planMoyenMove(
  board: Board,
  player: Player,
  random: () => number,
): Generator<void, LegalMove | null> {
  const moves = orderedMoves(board, player);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  const depth = empties(board) <= 14 ? 3 : 2;
  const counter: NodeCounter = { nodes: 0, limit: Infinity, aborted: false };
  return yield* searchRoot(board, player, depth, random, counter);
}

/**
 * Hard level: iterative deepening alpha-beta inside a fixed node budget shared
 * by every depth, so the move always lands inside the time budget and only
 * finished depths count. The target depth grows as the board thins out, where
 * each extra ply costs fewer nodes.
 */
export function* planDifficileMove(
  board: Board,
  player: Player,
  random: () => number,
): Generator<void, LegalMove | null> {
  const moves = orderedMoves(board, player);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  const emptyCount = empties(board);
  const target = emptyCount <= 12 ? 5 : emptyCount <= 24 ? 4 : 3;
  const counter: NodeCounter = { nodes: 0, limit: DIFFICULT_NODE_BUDGET, aborted: false };
  let best: LegalMove | null = null;
  for (let depth = 1; depth <= target; depth++) {
    const candidate = yield* searchRoot(board, player, depth, random, counter);
    if (counter.aborted) break;
    best = candidate;
  }
  return best ?? moves[0];
}

/** Kept name for the hard planner. */
export const planExpertMove = planDifficileMove;

/** Plans one computer move. The generator yields progress so the game loop can slice it inside update(). */
export function planMove(
  board: Board,
  player: Player,
  level: AiLevel,
  random: () => number,
): Generator<void, LegalMove | null> {
  if (level === 'facile') return planFacileMove(board, player, random);
  if (level === 'moyen') return planMoyenMove(board, player, random);
  return planDifficileMove(board, player, random);
}
