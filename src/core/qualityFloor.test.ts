import { describe, expect, it } from 'vitest';
import {
  FLOOR_MAX_FORCED_RATIO,
  FLOOR_MAX_NAIVE_WIN_RATE,
  FLOOR_MAX_VERIFY_MS,
  FLOOR_MIN_AVG_CHOICES,
  FLOOR_MIN_CONTENT_SECONDS,
  FLOOR_MIN_ROUND_SECONDS,
  checkQualityFloor,
} from './qualityFloor';
import type { QualityGame, QualitySample } from './qualityFloor';
import { findBestMove } from './search';
import type { SearchGame, SearchSide } from './search';

interface PathState {
  step: number;
  length: number;
  target: readonly number[];
  matched: boolean;
}

const pathGame: QualityGame<PathState, number> = {
  moves: (s) => (s.step >= s.length ? [] : [0, 1, 2]),
  after: (s, move) => ({
    step: s.step + 1,
    length: s.length,
    target: s.target,
    matched: s.matched && move === s.target[s.step],
  }),
  isEnd: (s) => s.step >= s.length,
  didNaiveWin: (s) => s.matched,
};

function makePathSamples(count: number, naiveWinCount: number, length = 12): QualitySample<PathState, number>[] {
  return Array.from({ length: count }, (_, i) => {
    const winWithZero = i < naiveWinCount;
    const target = Array.from({ length }, (_, step) => (winWithZero ? 0 : step % 2 === 0 ? 1 : 2));
    return {
      id: `deal-${i}`,
      state: { step: 0, length, target, matched: true },
      solution: target,
    };
  });
}

const zeroClock = (): number => 0;

describe('qualityFloor', () => {
  it('passes a game meeting every threshold', () => {
    const report = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(10, 3, 12),
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(report.ok).toBe(true);
    expect(report.failures).toEqual([]);
    expect(report.metrics.solvableCount).toBe(10);
    expect(report.metrics.unsolvableIds).toEqual([]);
    expect(report.metrics.naiveWins).toBe(3);
    expect(report.metrics.naiveWinRate).toBeCloseTo(0.3, 6);
    expect(report.metrics.avgChoices).toBe(3);
    expect(report.metrics.forcedRatio).toBe(0);
    expect(report.metrics.estimatedRoundSeconds).toBe(120);
    expect(report.metrics.estimatedContentSeconds).toBe(1200);
  });

  it('uses the exact 1/3 naive-win-rate boundary', () => {
    expect(FLOOR_MAX_NAIVE_WIN_RATE).toBeCloseTo(1 / 3, 8);
    const pass = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(9, 3, 10),
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(pass.ok).toBe(true);

    const fail = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(9, 4, 10),
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(fail.ok).toBe(false);
    expect(fail.failures).toEqual(['naive_wins_too_often']);
  });

  it('refuses unproved or unsolvable samples', () => {
    const samples = makePathSamples(9, 2, 10);
    samples[4] = { ...samples[4], solution: undefined };
    samples[7] = { ...samples[7], solvable: () => false, solution: undefined };
    const report = checkQualityFloor({
      game: pathGame,
      samples,
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(report.ok).toBe(false);
    expect(report.failures).toEqual(['unsolvable']);
    expect(report.metrics.unsolvableIds).toEqual(['deal-4', 'deal-7']);
  });

  it('refuses too few average choices', () => {
    expect(FLOOR_MIN_AVG_CHOICES).toBe(2);
    const singleChoiceGame: QualityGame<PathState, number> = {
      ...pathGame,
      moves: (s) => (s.step >= s.length ? [] : [0]),
    };
    const report = checkQualityFloor({
      game: singleChoiceGame,
      // Move 0 solves singleChoiceGame while target stays [1, 2, ...] so the naive bot still loses.
      samples: makePathSamples(10, 0, 10).map((sample) => ({ ...sample, solution: Array<number>(10).fill(0) })),
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(report.ok).toBe(false);
    expect(report.failures).toEqual(['too_few_choices', 'too_many_forced_moves']);
  });

  it('refuses when more than half of moves are forced even with high average choices', () => {
    expect(FLOOR_MAX_FORCED_RATIO).toBe(0.5);
    const spikyGame: QualityGame<PathState, number> = {
      ...pathGame,
      moves: (s) => {
        if (s.step >= s.length) return [];
        return s.step % 3 === 0 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0];
      },
    };
    const samples: QualitySample<PathState, number>[] = Array.from({ length: 10 }, (_, i) => ({
      id: `spiky-${i}`,
      state: { step: 0, length: 9, target: Array<number>(9).fill(1), matched: true },
      solution: Array<number>(9).fill(0).map((_, step) => (step % 3 === 0 ? 1 : 0)),
    }));
    const report = checkQualityFloor({
      game: spikyGame,
      samples,
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(report.ok).toBe(false);
    expect(report.metrics.avgChoices).toBeGreaterThanOrEqual(2);
    expect(report.metrics.forcedRatio).toBeGreaterThan(0.5);
    expect(report.failures).toEqual(['too_many_forced_moves']);
  });

  it('enforces single-round and total-content duration floors', () => {
    expect(FLOOR_MIN_ROUND_SECONDS).toBe(90);
    expect(FLOOR_MIN_CONTENT_SECONDS).toBe(900);

    const shortRound = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(10, 0, 8),
      secondsPerMove: 10,
      contentCount: 20,
      clock: zeroClock,
    });
    expect(shortRound.failures).toEqual(['round_too_short']);

    const instantRestart = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(10, 0, 8),
      secondsPerMove: 10,
      contentCount: 20,
      instantRestart: true,
      clock: zeroClock,
    });
    expect(instantRestart.ok).toBe(true);

    const shortContent = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(6, 0, 10),
      secondsPerMove: 10,
      clock: zeroClock,
    });
    expect(shortContent.failures).toEqual(['content_too_short']);
  });

  it('stops and reports time_exceeded when the injected clock exceeds 5 s', () => {
    expect(FLOOR_MAX_VERIFY_MS).toBe(5000);
    let now = 0;
    const report = checkQualityFloor({
      game: pathGame,
      samples: makePathSamples(10, 0, 10),
      secondsPerMove: 10,
      clock: () => {
        now += 1500;
        return now;
      },
    });
    expect(report.ok).toBe(false);
    expect(report.failures.includes('time_exceeded')).toBe(true);
    expect(report.metrics.elapsedMs).toBeGreaterThan(5000);
  });

  it('supports two-seat board games paired with the shared search', () => {
    interface NimState {
      stones: number;
      turn: SearchSide;
    }
    const nimSearch: SearchGame<NimState, number> = {
      turn: (s) => s.turn,
      moves: (s) => [1, 2, 3].filter((n) => n <= s.stones),
      after: (s, m) => ({ stones: s.stones - m, turn: s.turn === 0 ? 1 : 0 }),
      end: (s) => (s.stones === 0 ? { winner: s.turn === 0 ? 1 : 0 } : null),
      score: () => 0,
    };
    const nimQuality: QualityGame<NimState, number> = {
      moves: nimSearch.moves,
      after: nimSearch.after,
      isEnd: (s) => s.stones === 0,
      didNaiveWin: (s) => s.turn === 1,
      isNaiveTurn: (s) => s.turn === 0,
      opponentMove: (s) => findBestMove(nimSearch, s, { level: 3, seed: 1, maxDepth: 8, clock: zeroClock }).move,
    };
    const samples: QualitySample<NimState, number>[] = [12, 16, 20].map((stones, i) => ({
      id: `nim-${i}`,
      state: { stones, turn: 0 },
      solvable: () => true,
    }));
    const report = checkQualityFloor({
      game: nimQuality,
      samples,
      secondsPerMove: 12,
      contentCount: 10,
      clock: zeroClock,
    });
    expect(report.ok).toBe(true);
    expect(report.metrics.naiveWins).toBe(0);
    expect(report.metrics.avgChoices).toBeGreaterThanOrEqual(2);
  });
});
