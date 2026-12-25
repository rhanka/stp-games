import { createRandom } from './random';

export const FLOOR_MAX_NAIVE_WIN_RATE = 1 / 3;
export const FLOOR_MIN_AVG_CHOICES = 2;
export const FLOOR_MAX_FORCED_RATIO = 0.5;
export const FLOOR_MIN_ROUND_SECONDS = 90;
export const FLOOR_MIN_CONTENT_SECONDS = 15 * 60;
export const FLOOR_MAX_VERIFY_MS = 5000;

export type FloorFailure =
  | 'unsolvable'
  | 'naive_wins_too_often'
  | 'too_few_choices'
  | 'too_many_forced_moves'
  | 'round_too_short'
  | 'content_too_short'
  | 'time_exceeded';

/** One deal, level, or starting position to verify against the quality floor. */
export interface QualitySample<State, Move> {
  id: string;
  state: State;
  /** Optional winning sequence replayed to prove solvability. */
  solution?: readonly Move[];
  /** Optional predicate returning true when the sample can be finished. */
  solvable?: (state: State) => boolean;
}

/** Pure game rules used by the headless quality floor verifier. */
export interface QualityGame<State, Move> {
  moves(state: State): readonly Move[];
  after(state: State, move: Move): State;
  isEnd(state: State): boolean;
  didNaiveWin(state: State): boolean;
  /** Override to exclude non-useful moves from choice and forced-move metrics. */
  usefulMoves?(state: State): readonly Move[];
  /** For two-seat games: true when the naive player acts. Defaults to always true. */
  isNaiveTurn?(state: State): boolean;
  /** For two-seat games: rival move generator. */
  opponentMove?(state: State, random: () => number): Move | null;
}

export interface QualityFloorOptions<State, Move> {
  game: QualityGame<State, Move>;
  samples: readonly QualitySample<State, Move>[];
  secondsPerMove: number;
  /** Total offered deals/levels for content duration. Defaults to samples.length. */
  contentCount?: number;
  maxMoves?: number;
  maxMs?: number;
  /** Exempts games that restart immediately from the 90 s single-round floor. */
  instantRestart?: boolean;
  seed?: number;
  /** Monotonic clock in ms supplied by the caller. */
  clock: () => number;
}

export interface QualityFloorMetrics {
  sampleCount: number;
  solvableCount: number;
  unsolvableIds: string[];
  naiveWins: number;
  naiveWinRate: number;
  avgChoices: number;
  forcedRatio: number;
  avgMoves: number;
  estimatedRoundSeconds: number;
  estimatedContentSeconds: number;
  elapsedMs: number;
}

export interface QualityFloorReport {
  ok: boolean;
  failures: FloorFailure[];
  metrics: QualityFloorMetrics;
}

function proveSample<State, Move>(
  game: QualityGame<State, Move>,
  sample: QualitySample<State, Move>,
): boolean {
  if (sample.solvable) {
    if (!sample.solvable(sample.state)) return false;
  }
  if (sample.solution) {
    let cur = sample.state;
    for (let i = 0; i < sample.solution.length; i++) {
      const move = sample.solution[i];
      if (!game.moves(cur).includes(move)) return false;
      cur = game.after(cur, move);
    }
    return game.isEnd(cur);
  }
  return Boolean(sample.solvable);
}

/** Verifies solvability, naive-bot win rate, choices, forced moves, and duration within 5 s. */
export function checkQualityFloor<State, Move>(
  options: QualityFloorOptions<State, Move>,
): QualityFloorReport {
  const { game, samples, secondsPerMove, clock } = options;
  const maxMoves = options.maxMoves ?? 500;
  const maxMs = options.maxMs ?? FLOOR_MAX_VERIFY_MS;
  const contentCount = options.contentCount ?? samples.length;
  const random = createRandom(options.seed ?? 1);
  const start = clock();

  const unsolvableIds: string[] = [];
  let solvableCount = 0;
  let naiveWins = 0;
  let totalDecisions = 0;
  let totalChoices = 0;
  let forcedDecisions = 0;
  let totalMoves = 0;
  let timedOut = false;

  for (let i = 0; i < samples.length; i++) {
    if (clock() - start > maxMs) {
      timedOut = true;
      break;
    }
    const sample = samples[i];
    if (proveSample(game, sample)) solvableCount++;
    else unsolvableIds.push(sample.id);

    let cur = sample.state;
    let played = 0;
    while (!game.isEnd(cur) && played < maxMoves) {
      if (clock() - start > maxMs) {
        timedOut = true;
        break;
      }
      const moves = game.moves(cur);
      if (moves.length === 0) break;
      const naiveTurn = game.isNaiveTurn ? game.isNaiveTurn(cur) : true;
      if (naiveTurn) {
        const useful = game.usefulMoves ? game.usefulMoves(cur) : moves;
        totalDecisions++;
        totalChoices += useful.length;
        if (useful.length <= 1) forcedDecisions++;
        cur = game.after(cur, moves[0]);
      } else {
        const reply = game.opponentMove ? game.opponentMove(cur, random) : moves[0];
        if (reply === null) break;
        cur = game.after(cur, reply);
      }
      played++;
    }
    if (timedOut) break;
    totalMoves += played;
    if (game.isEnd(cur) && game.didNaiveWin(cur)) naiveWins++;
  }

  const elapsedMs = clock() - start;
  if (elapsedMs > maxMs) timedOut = true;

  const sampleCount = samples.length;
  const naiveWinRate = sampleCount > 0 ? naiveWins / sampleCount : 0;
  const avgChoices = totalDecisions > 0 ? totalChoices / totalDecisions : 0;
  const forcedRatio = totalDecisions > 0 ? forcedDecisions / totalDecisions : 0;
  const avgMoves = sampleCount > 0 ? totalMoves / sampleCount : 0;
  const estimatedRoundSeconds = avgMoves * secondsPerMove;
  const estimatedContentSeconds = estimatedRoundSeconds * contentCount;

  const failures: FloorFailure[] = [];
  if (timedOut) failures.push('time_exceeded');
  if (sampleCount === 0 || unsolvableIds.length > 0) failures.push('unsolvable');
  // Integer comparison avoids floating-point drift at exact 1/3 boundaries.
  if (naiveWins * 3 > sampleCount) failures.push('naive_wins_too_often');
  if (avgChoices < FLOOR_MIN_AVG_CHOICES) failures.push('too_few_choices');
  if (forcedRatio > FLOOR_MAX_FORCED_RATIO) failures.push('too_many_forced_moves');
  if (!options.instantRestart && estimatedRoundSeconds < FLOOR_MIN_ROUND_SECONDS) {
    failures.push('round_too_short');
  }
  if (estimatedContentSeconds < FLOOR_MIN_CONTENT_SECONDS) {
    failures.push('content_too_short');
  }

  return {
    ok: failures.length === 0,
    failures,
    metrics: {
      sampleCount,
      solvableCount,
      unsolvableIds,
      naiveWins,
      naiveWinRate,
      avgChoices,
      forcedRatio,
      avgMoves,
      estimatedRoundSeconds,
      estimatedContentSeconds,
      elapsedMs,
    },
  };
}
