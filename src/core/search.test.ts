import { describe, expect, it } from 'vitest';
import { createRandom, randomInt } from './random';
import {
  DEFAULT_BUDGET_MS,
  MAX_BUDGET_MS,
  MAX_SLICE_MS,
  createSearch,
  findBestMove,
} from './search';
import type { SearchEnd, SearchGame, SearchLevel, SearchSide } from './search';

const COLS = 6;
const ROWS = 6;
const CELLS = COLS * ROWS;
const CENTRE_FIRST = [2, 3, 1, 4, 0, 5];
const WORTH = [0, 1, 6, 30, 0];

const LINES: readonly (readonly number[])[] = (() => {
  const lines: number[][] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const lastCol = col + 3 * dc;
        const lastRow = row + 3 * dr;
        if (lastCol < 0 || lastCol >= COLS || lastRow < 0 || lastRow >= ROWS) continue;
        lines.push([0, 1, 2, 3].map((i) => (row + i * dr) * COLS + col + i * dc));
      }
    }
  }
  return lines;
})();

const LINES_BY_CELL: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, cell) =>
  LINES.flatMap((line, index) => (line.includes(cell) ? [index] : [])),
);

const ZOBRIST = Int32Array.from({ length: CELLS * 2 + 1 }, (_, i) => {
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});

interface C4State {
  heights: Int8Array;
  counts0: Int8Array;
  counts1: Int8Array;
  filled: number;
  turn: SearchSide;
  winner: SearchSide | null;
  score0: number;
  hash: number;
}

const initialC4 = (): C4State => ({
  heights: new Int8Array(COLS).fill(ROWS - 1),
  counts0: new Int8Array(LINES.length),
  counts1: new Int8Array(LINES.length),
  filled: 0,
  turn: 0,
  winner: null,
  score0: 0,
  hash: 0,
});

function dropC4(state: C4State, col: number): C4State {
  const row = state.heights[col];
  const cell = row * COLS + col;
  const side = state.turn;
  const heights = state.heights.slice();
  heights[col] = row - 1;
  const counts0 = state.counts0.slice();
  const counts1 = state.counts1.slice();
  const own = side === 0 ? counts0 : counts1;
  const opp = side === 0 ? counts1 : counts0;
  let delta = 0;
  let winner: SearchSide | null = null;
  const lines = LINES_BY_CELL[cell];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const before = own[line];
    const after = before + 1;
    own[line] = after;
    if (opp[line] === 0) delta += WORTH[after] - WORTH[before];
    else if (before === 0) delta += WORTH[opp[line]];
    if (after === 4) winner = side;
  }
  return {
    heights,
    counts0,
    counts1,
    filled: state.filled + 1,
    turn: side === 0 ? 1 : 0,
    winner,
    score0: state.score0 + (side === 0 ? delta : -delta),
    hash: state.hash ^ ZOBRIST[cell * 2 + side] ^ ZOBRIST[CELLS * 2],
  };
}

const replayC4 = (cols: readonly number[]): C4State => cols.reduce(dropC4, initialC4());

const connect6: SearchGame<C4State, number> = {
  turn: (s) => s.turn,
  moves: (s) => CENTRE_FIRST.filter((col) => s.heights[col] >= 0),
  after: dropC4,
  end: (s): SearchEnd | null => (s.winner !== null ? { winner: s.winner } : s.filled === CELLS ? { winner: null } : null),
  score: (s, side) => (side === 0 ? s.score0 : -s.score0),
  key: (s) => s.hash,
};

const connect6NoKey: SearchGame<C4State, number> = {
  turn: connect6.turn,
  moves: connect6.moves,
  after: connect6.after,
  end: connect6.end,
  score: connect6.score,
};

const zeroClock = (): number => 0;

const playMatch = (
  level0: SearchLevel,
  level1: SearchLevel,
  seed: number,
  l3Depth = 7, // less than 280 ms of a real clock gives
): SearchSide | null => {
  const rng = createRandom(seed);
  let state = initialC4();
  // Two random moves per side create diverse balanced openings on the 6x6 board.
  for (let i = 0; i < 4; i++) {
    const moves = connect6.moves(state);
    state = dropC4(state, moves[randomInt(rng, moves.length)]);
  }
  let ply = 0;
  while (connect6.end(state) === null) {
    const level = state.turn === 0 ? level0 : level1;
    const result = findBestMove(connect6, state, {
      level,
      seed: seed * 97 + ply++,
      maxDepth: l3Depth,
      clock: zeroClock,
    });
    state = dropC4(state, result.move as number);
  }
  return connect6.end(state)!.winner;
};

describe('search basics', () => {
  it('returns null on a finished or moveless position', () => {
    const won = replayC4([0, 1, 0, 1, 0, 1, 0]);
    expect(findBestMove(connect6, won, { level: 3, seed: 1, clock: zeroClock })).toEqual({
      done: true,
      move: null,
      depth: 0,
      nodes: 0,
      score: 0,
    });
  });

  it('is deterministic for the same seed and clock', () => {
    const state = replayC4([2, 3, 2, 1]);
    const a = findBestMove(connect6, state, { level: 3, seed: 42, maxDepth: 4, clock: zeroClock });
    const b = findBestMove(connect6, state, { level: 3, seed: 42, maxDepth: 4, clock: zeroClock });
    expect(a).toEqual(b);

    const w1 = playMatch(3, 2, 123);
    const w2 = playMatch(3, 2, 123);
    expect(w1).toBe(w2);
  });

  it('slices work according to the injected clock and clamps sliceMs to 6 ms', () => {
    const state = replayC4([2, 3]);
    let now = 0;
    let calls = 0;
    const clock = (): number => {
      calls++;
      return now++;
    };
    const session = createSearch(connect6, state, {
      level: 3,
      seed: 7,
      maxDepth: 5,
      budgetMs: 40,
      clock,
    });
    const first = session.step(3);
    expect(first.done).toBe(false);
    expect(now).toBeLessThanOrEqual(4);

    // Asking for 100 ms still runs at most MAX_SLICE_MS (6 ms).
    const before = now;
    const second = session.step(100);
    expect(second.done).toBe(false);
    expect(now - before).toBeLessThanOrEqual(MAX_SLICE_MS);
    expect(calls).toBeGreaterThan(0);

    let last = second;
    while (!last.done) last = session.step(MAX_SLICE_MS);
    expect(last.done).toBe(true);
    expect(last.move !== null).toBe(true);
    expect(last.depth).toBeGreaterThanOrEqual(1);
    expect(session.step(MAX_SLICE_MS)).toEqual(last);
  });

  it('enforces the total budget under 300 ms', () => {
    expect(DEFAULT_BUDGET_MS).toBeLessThan(300);
    expect(MAX_BUDGET_MS).toBeLessThan(300);
    const state = initialC4();
    let t = 0;
    const res = findBestMove(connect6, state, {
      level: 3,
      seed: 5,
      maxDepth: 12,
      budgetMs: 1000,
      clock: () => {
        t += 10;
        return t;
      },
    });
    expect(res.done).toBe(true);
    expect(t).toBeLessThanOrEqual(MAX_BUDGET_MS + 10);
    expect(res.move !== null).toBe(true);
  });
});

describe('search levels', () => {
  it('L1 finds an immediate win most of the time and blunders about 1 in 4', () => {
    // Side 0 has three vertically in column 2; column 2 wins immediately.
    const state = replayC4([2, 0, 2, 1, 2, 5]);
    let blunders = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const res = findBestMove(connect6, state, { level: 1, seed, clock: zeroClock });
      if (res.move !== 2) blunders++;
    }
    expect(blunders).toBeGreaterThanOrEqual(30);
    expect(blunders).toBeLessThanOrEqual(70);
  });

  it('L2 always wins immediately and blocks an immediate opponent threat', () => {
    const winPos = replayC4([2, 0, 2, 1, 2, 5]);
    for (let seed = 1; seed <= 20; seed++) {
      const res = findBestMove(connect6, winPos, { level: 2, seed, clock: zeroClock });
      expect(res.move).toBe(2);
    }
    // Side 1 threatens a vertical win in column 3; side 0 must block at 3.
    const blockPos = replayC4([0, 3, 1, 3, 4, 3]);
    expect(findBestMove(connect6, blockPos, { level: 2, seed: 1, clock: zeroClock }).move).toBe(3);
  });

  it('L3 detects a forced 3-ply double-threat win that L2 cannot prove', () => {
    // Row 5 has [., 0, ., 0, ., .] and row 4 has [., 1, ., 1, ., .].
    const state = replayC4([1, 1, 3, 3]);
    const l2 = findBestMove(connect6, state, { level: 2, seed: 1, clock: zeroClock });
    const l3 = findBestMove(connect6, state, { level: 3, seed: 1, maxDepth: 3, clock: zeroClock });
    expect(l3.move).toBe(2);
    expect(l3.score).toBe(1_000_000_000 - 3);
    expect(l2.score).toBeLessThan(1_000);
  });

  it('matches move and score with and without key transposition table', () => {
    const state = replayC4([2, 3, 2, 1, 3, 4]);
    const withKey = findBestMove(connect6, state, { level: 3, seed: 9, maxDepth: 4, clock: zeroClock });
    const withoutKey = findBestMove(connect6NoKey, state, { level: 3, seed: 9, maxDepth: 4, clock: zeroClock });
    expect(withKey.move).toBe(withoutKey.move);
    expect(withKey.score).toBe(withoutKey.score);
    expect(withKey.nodes).toBeLessThanOrEqual(withoutKey.nodes);
  });

  it('handles non-alternating turns without flipping score sign', () => {
    interface PassState {
      turn: SearchSide;
      step: number;
      score0: number;
      passed: boolean;
    }
    const passGame: SearchGame<PassState, number> = {
      turn: (s) => s.turn,
      moves: (s) => (s.step === 0 ? [0, 1] : [2]),
      after: (s, m) =>
        s.step === 0
          ? m === 0
            ? { turn: 0, step: 1, score0: 0, passed: true }
            : { turn: 1, step: 1, score0: -10, passed: false }
          : { turn: s.turn, step: 2, score0: s.passed ? 20 : -20, passed: s.passed },
      end: (s) => (s.step === 2 ? { winner: s.score0 >= 0 ? 0 : 1 } : null),
      score: (s, side) => (side === 0 ? s.score0 : -s.score0),
    };
    const res = findBestMove(passGame, { turn: 0, step: 0, score0: 0, passed: false }, { level: 2, seed: 1, clock: zeroClock });
    expect(res.move).toBe(0);
    expect(res.score).toBe(1_000_000_000 - 2);
  });
});

describe('self-play proof on 6x6 Connect 4', () => {
  it('proves L3 beats L2, L2 beats L1, and first-player L3 stays at or below 60/100', () => {
    let l3OverL2 = 0;
    let l2OverL1 = 0;
    let l3FirstWins = 0;

    for (let i = 0; i < 100; i++) {
      const l3Side: SearchSide = i % 2 === 0 ? 0 : 1;
      const w32 = playMatch(l3Side === 0 ? 3 : 2, l3Side === 0 ? 2 : 3, 1000 + i);
      // Score a win as 1 and a draw as 0.5.
      if (w32 === l3Side) l3OverL2 += 1;
      else if (w32 === null) l3OverL2 += 0.5;

      const l2Side: SearchSide = i % 2 === 0 ? 0 : 1;
      const w21 = playMatch(l2Side === 0 ? 2 : 1, l2Side === 0 ? 1 : 2, 2000 + i);
      if (w21 === l2Side) l2OverL1 += 1;
      else if (w21 === null) l2OverL1 += 0.5;

      const w33 = playMatch(3, 3, 3000 + i);
      if (w33 === 0) l3FirstWins++;
    }

    expect(l3OverL2).toBeGreaterThanOrEqual(65);
    expect(l2OverL1).toBeGreaterThanOrEqual(65);
    expect(l3FirstWins).toBeLessThanOrEqual(60);
  });
});
