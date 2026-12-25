import { createRandom, randomInt } from './random';

export type SearchLevel = 1 | 2 | 3;
export type SearchSide = 0 | 1;

export interface SearchEnd {
  winner: SearchSide | null;
}

/** Pure game contract shared by board games. */
export interface SearchGame<State, Move> {
  turn(state: State): SearchSide;
  moves(state: State): readonly Move[];
  after(state: State, move: Move): State;
  end(state: State): SearchEnd | null;
  score(state: State, side: SearchSide): number;
  /** Optional position key enabling the transposition table. */
  key?(state: State): string | number;
}

export interface SearchOptions {
  level: SearchLevel;
  seed: number;
  /** Total time budget in ms for level 3 (clamped to <= 299). Defaults to 280. */
  budgetMs?: number;
  /** Maximum depth for level 3. Defaults to 12. */
  maxDepth?: number;
  /** Monotonic clock in ms supplied by the caller. */
  clock: () => number;
}

export interface SearchResult<Move> {
  done: boolean;
  move: Move | null;
  depth: number;
  nodes: number;
  score: number;
}

export interface SearchSession<Move> {
  /** Runs at most min(sliceMs, MAX_SLICE_MS) ms of search work. */
  step(sliceMs?: number): SearchResult<Move>;
}

export const MAX_SLICE_MS = 6;
export const DEFAULT_BUDGET_MS = 280;
export const MAX_BUDGET_MS = 299;
export const LEVEL_1_BLUNDER_RATE = 0.25;

const DEFAULT_MAX_DEPTH = 12;
const WIN_SCORE = 1_000_000_000;
const WIN_THRESHOLD = WIN_SCORE - 1024;
const MAX_TT_SIZE = 8192;

const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;
type TtFlag = 0 | 1 | 2;

interface TtEntry<Move> {
  depth: number;
  value: number;
  flag: TtFlag;
  move: Move | undefined;
}

interface Frame<State, Move> {
  state: State;
  depth: number;
  ply: number;
  alpha: number;
  origAlpha: number;
  beta: number;
  moves: readonly Move[];
  index: number;
  best: number;
  bestMove: Move | undefined;
  /** +1 when the parent keeps the same side to move, -1 when turns alternate. */
  sign: 1 | -1;
  key: string | number | undefined;
}

const terminalScore = (end: SearchEnd, side: SearchSide, ply: number): number => {
  if (end.winner === null) return 0;
  return end.winner === side ? WIN_SCORE - ply : -(WIN_SCORE - ply);
};

// Adjust win/loss distances to be relative to the stored node, not the root.
const packScore = (value: number, ply: number): number =>
  value > WIN_THRESHOLD ? value + ply : value < -WIN_THRESHOLD ? value - ply : value;

const unpackScore = (value: number, ply: number): number =>
  value > WIN_THRESHOLD ? value - ply : value < -WIN_THRESHOLD ? value + ply : value;

function moveFirst<Move>(moves: readonly Move[], preferred: Move | undefined): readonly Move[] {
  if (preferred === undefined || moves.length <= 1 || moves[0] === preferred) return moves;
  const at = moves.indexOf(preferred);
  if (at <= 0) return moves;
  const ordered = moves.slice();
  ordered[at] = ordered[0];
  ordered[0] = preferred;
  return ordered;
}

/** Creates a pausable search session for one position. */
export function createSearch<State, Move>(
  game: SearchGame<State, Move>,
  state: State,
  options: SearchOptions,
): SearchSession<Move> {
  const random = createRandom(options.seed);
  const { clock, level } = options;
  const maxDepth = level === 1 ? 1 : level === 2 ? 2 : Math.max(1, options.maxDepth ?? DEFAULT_MAX_DEPTH);
  const budgetMs =
    level === 3 ? Math.max(0, Math.min(options.budgetMs ?? DEFAULT_BUDGET_MS, MAX_BUDGET_MS)) : Infinity;
  const rootSide = game.turn(state);
  const initialMoves = game.end(state) === null ? game.moves(state) : [];

  let rootOrder: Move[] = initialMoves.slice();
  let targetDepth = level === 3 ? 1 : maxDepth;
  let rootIndex = 0;
  let currentRootMove: Move | undefined;
  let passBest = -Infinity;
  let passTied: Move[] = [];
  let passScores: number[] = [];

  let completedDepth = 0;
  let bestMove: Move | null = rootOrder.length > 0 ? rootOrder[0] : null;
  let bestTied: Move[] = [];
  let bestScore = 0;
  let chosenMove: Move | null = bestMove;
  let chosenScore = 0;
  let nodes = 0;
  let finished = rootOrder.length === 0;
  let finalized = finished;

  let startTime: number | null = null;
  let totalDeadline = Infinity;
  let sliceDeadline = Infinity;
  let sliceNodes = 0;
  let lastTime = 0;

  const tt = new Map<string | number, TtEntry<Move>>();
  const stack: Frame<State, Move>[] = [];

  const finalize = (): void => {
    if (finalized) return;
    finalized = true;
    chosenMove =
      bestTied.length > 1
        ? bestTied[randomInt(random, bestTied.length)]
        : bestTied.length === 1
          ? bestTied[0]
          : bestMove;
    chosenScore = bestScore;
    if (level === 1 && bestTied.length > 0 && random() < LEVEL_1_BLUNDER_RATE) {
      const others = rootOrder.filter((_, idx) => passScores[idx] < bestScore);
      if (others.length > 0) {
        const picked = others[randomInt(random, others.length)];
        const origIdx = rootOrder.indexOf(picked);
        chosenMove = picked;
        chosenScore = origIdx >= 0 ? passScores[origIdx] : bestScore;
      }
    }
  };

  const onRootMoveScored = (score: number): void => {
    if (currentRootMove === undefined) return;
    passScores.push(score);
    if (score > passBest) {
      passBest = score;
      passTied = [currentRootMove];
    } else if (score === passBest) {
      passTied.push(currentRootMove);
    }
    if (completedDepth === 0) {
      bestScore = passBest;
      bestTied = passTied.slice();
      bestMove = passTied[0];
    }
  };

  const finishLeaf = (val: number, sign: 1 | -1): void => {
    if (stack.length === 0) {
      onRootMoveScored(sign * val);
      return;
    }
    const parent = stack[stack.length - 1];
    const score = sign * val;
    if (score > parent.best) {
      parent.best = score;
      parent.bestMove = parent.moves[parent.index - 1];
    }
    if (parent.best > parent.alpha) parent.alpha = parent.best;
  };

  const popFrame = (val: number): void => {
    const frame = stack.pop()!;
    if (frame.key !== undefined && frame.ply > 0) {
      const flag: TtFlag = val <= frame.origAlpha ? TT_UPPER : val >= frame.beta ? TT_LOWER : TT_EXACT;
      const prev = tt.get(frame.key);
      if (prev === undefined || frame.depth > prev.depth || (frame.depth === prev.depth && (flag === TT_EXACT || prev.flag !== TT_EXACT))) {
        if (prev === undefined && tt.size >= MAX_TT_SIZE) tt.clear();
        tt.set(frame.key, { depth: frame.depth, value: packScore(val, frame.ply), flag, move: frame.bestMove });
      }
    }
    if (stack.length === 0) {
      onRootMoveScored(frame.sign * val);
      return;
    }
    const parent = stack[stack.length - 1];
    const score = frame.sign * val;
    if (score > parent.best) {
      parent.best = score;
      parent.bestMove = parent.moves[parent.index - 1];
    }
    if (parent.best > parent.alpha) parent.alpha = parent.best;
  };

  const pushNode = (nodeState: State, depth: number, ply: number, alpha: number, beta: number, sign: 1 | -1): void => {
    nodes++;
    sliceNodes++;
    const end = game.end(nodeState);
    if (end !== null) return finishLeaf(terminalScore(end, game.turn(nodeState), ply), sign);
    if (depth <= 0) return finishLeaf(game.score(nodeState, game.turn(nodeState)), sign);
    const origAlpha = alpha;
    const key = game.key ? game.key(nodeState) : undefined;
    let ttMove: Move | undefined;
    if (key !== undefined && ply > 0) {
      const entry = tt.get(key);
      if (entry !== undefined) {
        ttMove = entry.move;
        if (entry.depth >= depth) {
          const value = unpackScore(entry.value, ply);
          if (entry.flag === TT_EXACT) return finishLeaf(value, sign);
          if (entry.flag === TT_LOWER && value > alpha) alpha = value;
          else if (entry.flag === TT_UPPER && value < beta) beta = value;
          if (alpha >= beta) return finishLeaf(value, sign);
        }
      }
    }
    const rawMoves = game.moves(nodeState);
    if (rawMoves.length === 0) return finishLeaf(game.score(nodeState, game.turn(nodeState)), sign);
    const moves = moveFirst(rawMoves, ttMove);
    stack.push({ state: nodeState, depth, ply, alpha, origAlpha, beta, moves, index: 0, best: -Infinity, bestMove: undefined, sign, key });
  };

  const finishDepth = (): void => {
    completedDepth = targetDepth;
    bestScore = passBest;
    bestTied = passTied.slice();
    bestMove = passTied[0] ?? bestMove;
    if (level !== 3 || targetDepth >= maxDepth || rootOrder.length <= 1 || Math.abs(passBest) > WIN_THRESHOLD) {
      finished = true;
      finalize();
      return;
    }
    // Search previous best moves first on the next iteration for tighter pruning.
    rootOrder = [...passTied, ...rootOrder.filter((m) => !passTied.includes(m))];
    targetDepth++;
    rootIndex = 0;
    passBest = -Infinity;
    passTied = [];
    passScores = [];
  };

  const advance = (): void => {
    if (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame.index >= frame.moves.length || frame.alpha >= frame.beta) return popFrame(frame.best);
      const move = frame.moves[frame.index++];
      const next = game.after(frame.state, move);
      const sameSide = game.turn(next) === game.turn(frame.state);
      pushNode(next, frame.depth - 1, frame.ply + 1, sameSide ? frame.alpha : -frame.beta, sameSide ? frame.beta : -frame.alpha, sameSide ? 1 : -1);
      return;
    }
    if (rootIndex >= rootOrder.length) return finishDepth();
    const move = rootOrder[rootIndex++];
    currentRootMove = move;
    const next = game.after(state, move);
    const sign: 1 | -1 = game.turn(next) === rootSide ? 1 : -1;
    // Full window at the root keeps tied scores exact for seeded tie-breaking.
    pushNode(next, targetDepth - 1, 1, -Infinity, Infinity, sign);
  };

  const snapshot = (): SearchResult<Move> => ({
    done: finished,
    move: finished ? chosenMove : bestMove,
    depth: completedDepth,
    nodes,
    score: finished ? chosenScore : bestScore,
  });

  return {
    step(sliceMs = MAX_SLICE_MS): SearchResult<Move> {
      if (finished) return snapshot();
      const clampedSlice = Math.max(0, Math.min(sliceMs, MAX_SLICE_MS));
      const now = clock();
      if (startTime === null) {
        startTime = now;
        totalDeadline = startTime + budgetMs;
      }
      if (now >= totalDeadline) {
        finished = true;
        finalize();
        return snapshot();
      }
      sliceDeadline = Math.min(now + clampedSlice, totalDeadline);
      sliceNodes = 0;
      lastTime = now;
      let prevTime = now;
      let lastTick = 0;
      while (!finished) {
        if (sliceNodes > 0) {
          const current = clock();
          lastTick = Math.max(0, current - prevTime);
          prevTime = current;
          lastTime = current;
          // Stop before the next clock reading crosses the slice deadline.
          if (current + lastTick >= sliceDeadline) break;
        }
        advance();
      }
      if (!finished && lastTime + lastTick >= totalDeadline) {
        finished = true;
        finalize();
      }
      return snapshot();
    },
  };
}

/** Runs a search session to completion in slices of at most MAX_SLICE_MS ms. */
export function findBestMove<State, Move>(
  game: SearchGame<State, Move>,
  state: State,
  options: SearchOptions,
): SearchResult<Move> {
  const session = createSearch(game, state, options);
  let result = session.step(MAX_SLICE_MS);
  while (!result.done) result = session.step(MAX_SLICE_MS);
  return result;
}
