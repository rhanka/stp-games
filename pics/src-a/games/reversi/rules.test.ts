import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { costsOf } from '../../core/testing';
import { NODES_PER_SLICE, evaluate, planExpertMove, planMove } from './ai';
import type { AiLevel } from './ai';
import {
  applyMove,
  countDiscs,
  flipsFor,
  hasAnyMove,
  indexOf,
  initialBoard,
  isTerminal,
  legalMoves,
  opponent,
  resolveTurn,
} from './rules';
import type { Board, Cell, Player } from './rules';

function boardWith(setup: (put: (row: number, column: number, player: 0 | 1) => void) => void): Cell[] {
  const board: Cell[] = Array.from({ length: 64 }, () => null);
  setup((row, column, player) => {
    board[indexOf(row, column)] = player;
  });
  return board;
}

function drain<T>(generator: Generator<void, T>): T {
  let result = generator.next();
  while (!result.done) result = generator.next();
  return result.value;
}

describe('initial position', () => {
  it('starts with two discs each in the centre', () => {
    const board = initialBoard();
    expect(countDiscs(board)).toEqual([2, 2]);
    expect(board[indexOf(3, 3)]).toBe(0);
    expect(board[indexOf(4, 4)]).toBe(0);
    expect(board[indexOf(3, 4)]).toBe(1);
    expect(board[indexOf(4, 3)]).toBe(1);
  });

  it('gives the first player the four familiar opening moves', () => {
    expect(legalMoves(initialBoard(), 0).map((move) => move.index)).toEqual([
      indexOf(2, 4),
      indexOf(3, 5),
      indexOf(4, 2),
      indexOf(5, 3),
    ]);
    expect(legalMoves(initialBoard(), 1).map((move) => move.index)).toEqual([
      indexOf(2, 3),
      indexOf(3, 2),
      indexOf(4, 5),
      indexOf(5, 4),
    ]);
  });
});

describe('flips', () => {
  const directions: readonly (readonly [string, number, number])[] = [
    ['north', -1, 0],
    ['south', 1, 0],
    ['west', 0, -1],
    ['east', 0, 1],
    ['north-west', -1, -1],
    ['north-east', -1, 1],
    ['south-west', 1, -1],
    ['south-east', 1, 1],
  ];

  it.each(directions)('flips along the %s direction only', (_name, dr, dc) => {
    const target = indexOf(3, 3);
    const board = boardWith((put) => {
      put(3 + dr, 3 + dc, 1);
      put(3 + 2 * dr, 3 + 2 * dc, 0);
    });
    expect(flipsFor(board, 0, target)).toEqual([indexOf(3 + dr, 3 + dc)]);
  });

  it('flips in all eight directions at once from the centre', () => {
    const board = boardWith((put) => {
      for (const [_name, dr, dc] of directions) {
        put(3 + dr, 3 + dc, 1);
        put(3 + 2 * dr, 3 + 2 * dc, 0);
      }
    });
    const flips = flipsFor(board, 0, indexOf(3, 3));
    expect(flips).toHaveLength(8);
    expect(new Set(flips)).toEqual(
      new Set(directions.map(([, dr, dc]) => indexOf(3 + dr, 3 + dc))),
    );
    const applied = applyMove(board, 0, indexOf(3, 3));
    expect(applied).not.toBeNull();
    expect(countDiscs(applied!.board)).toEqual([17, 0]);
  });

  it('flips a whole run and stops at the anchor disc', () => {
    const board = boardWith((put) => {
      put(0, 1, 1);
      put(0, 2, 1);
      put(0, 3, 1);
      put(0, 4, 0);
    });
    expect(flipsFor(board, 0, indexOf(0, 0))).toEqual([indexOf(0, 1), indexOf(0, 2), indexOf(0, 3)]);
  });

  it('rejects occupied squares, squares that flip nothing, and bad indexes', () => {
    const board = initialBoard();
    expect(flipsFor(board, 0, indexOf(3, 3))).toEqual([]);
    expect(flipsFor(board, 0, indexOf(0, 0))).toEqual([]);
    expect(flipsFor(board, 0, -1)).toEqual([]);
    expect(flipsFor(board, 0, 64)).toEqual([]);
    expect(applyMove(board, 0, indexOf(0, 0))).toBeNull();
  });

  it('does not mutate the board it applies a move to', () => {
    const board = initialBoard();
    const applied = applyMove(board, 0, indexOf(2, 4));
    expect(applied).not.toBeNull();
    expect(countDiscs(board)).toEqual([2, 2]);
    expect(countDiscs(applied!.board)).toEqual([4, 1]);
    expect(applied!.board[indexOf(2, 4)]).toBe(0);
    expect(applied!.board[indexOf(3, 4)]).toBe(0);
  });
});

describe('pass and end of game', () => {
  /** Full board of player 0 except one player 1 disc and the empty corner player 0 can flip from. */
  const passBoard = (): Board => {
    const board = boardWith((put) => {
      for (let row = 0; row < 8; row++) {
        for (let column = 0; column < 8; column++) put(row, column, 0);
      }
      put(0, 1, 1);
    });
    board[indexOf(0, 0)] = null;
    return board;
  };

  it('detects a forced pass: no move for one player, a move for the other', () => {
    const board = passBoard();
    expect(hasAnyMove(board, 1)).toBe(false);
    expect(hasAnyMove(board, 0)).toBe(true);
    expect(resolveTurn(board, 1)).toEqual({ kind: 'pass', passer: 1, player: 0 });
  });

  it('keeps the turn when the next player can move', () => {
    expect(resolveTurn(initialBoard(), 1)).toEqual({ kind: 'play', player: 1 });
  });

  it('ends the game on a full board', () => {
    const board: Cell[] = Array.from({ length: 64 }, (_, i) => (i % 3 === 0 ? 1 : 0));
    expect(isTerminal(board)).toBe(true);
    expect(resolveTurn(board, 0)).toEqual({ kind: 'end', counts: countDiscs(board) });
  });

  it('ends the game when both players are blocked with a square still empty', () => {
    const board: Cell[] = Array.from({ length: 64 }, () => 0);
    board[indexOf(0, 0)] = null;
    expect(hasAnyMove(board, 0)).toBe(false);
    expect(hasAnyMove(board, 1)).toBe(false);
    expect(isTerminal(board)).toBe(true);
    expect(resolveTurn(board, 1)).toEqual({ kind: 'end', counts: [63, 0] });
  });

  it('ends once the last rival disc is flipped and nobody can move', () => {
    const board = passBoard();
    const played = applyMove(board, 0, indexOf(0, 0));
    expect(played).not.toBeNull();
    expect(countDiscs(played!.board)).toEqual([64, 0]);
    expect(resolveTurn(played!.board, 1)).toEqual({ kind: 'end', counts: [64, 0] });
  });
});

describe('computer opponent', () => {
  it('always returns a legal move at the three levels', () => {
    const board = initialBoard();
    for (const level of ['facile', 'moyen', 'difficile'] as const) {
      const move = drain(planMove(board, 0, level, createRandom(11)));
      expect(move).not.toBeNull();
      expect(legalMoves(board, 0).map((candidate) => candidate.index)).toContain(move!.index);
    }
  });

  it('returns null when the computer has no move', () => {
    const board: Cell[] = Array.from({ length: 64 }, () => 0);
    board[indexOf(0, 1)] = 1;
    board[indexOf(0, 0)] = null;
    expect(drain(planExpertMove(board, 1, createRandom(3)))).toBeNull();
  });

  it('takes an available corner', () => {
    const board = boardWith((put) => {
      put(0, 1, 1);
      put(0, 2, 0);
      put(3, 3, 0);
      put(4, 4, 0);
      put(3, 4, 1);
      put(4, 3, 1);
    });
    const move = drain(planExpertMove(board, 0, createRandom(5)));
    expect(move!.index).toBe(indexOf(0, 0));
  });

  it('values a corner above a plain developing move', () => {
    const opening = (put: (row: number, column: number, player: 0 | 1) => void): void => {
      put(3, 3, 0);
      put(4, 4, 0);
      put(3, 4, 1);
      put(4, 3, 1);
    };
    const withCorner = boardWith((put) => {
      opening(put);
      put(0, 0, 0);
    });
    const plain = boardWith((put) => {
      opening(put);
      put(2, 2, 0);
    });
    expect(evaluate(withCorner, 0)).toBeGreaterThan(evaluate(plain, 0));
  });

  it('scores a board from each side as exact opposites', () => {
    // Evaluation is a zero-sum score: swapping the perspective player must only
    // flip the sign, including where a rival disc sits beside a taken corner.
    const boards: Board[] = [
      initialBoard(),
      boardWith((put) => {
        put(0, 0, 0);
        put(0, 1, 1);
      }),
      boardWith((put) => {
        put(0, 0, 0);
        put(1, 1, 1);
      }),
      boardWith((put) => {
        put(0, 0, 0);
        put(0, 1, 1);
        put(1, 0, 0);
        put(1, 1, 1);
        put(3, 3, 0);
        put(3, 4, 1);
      }),
      boardWith((put) => {
        put(7, 7, 1);
        put(7, 6, 0);
        put(6, 7, 0);
      }),
      boardWith((put) => {
        put(0, 7, 1);
        put(0, 6, 0);
        put(1, 6, 1);
      }),
      boardWith((put) => {
        put(7, 0, 0);
        put(6, 1, 1);
        put(6, 0, 0);
        put(7, 1, 1);
      }),
      boardWith((put) => {
        put(0, 0, 0);
        put(0, 1, 1);
        put(7, 7, 1);
        put(6, 6, 0);
        put(6, 7, 1);
      }),
    ];
    for (const board of boards) {
      expect(evaluate(board, 0) === -evaluate(board, 1)).toBe(true);
    }
  });

  it('keeps the search slice small enough to yield during a usual search', () => {
    // At 1024 nodes no tested position ever reached a yield; keep the slice well under a search.
    expect(NODES_PER_SLICE).toBeLessThanOrEqual(128);
  });

  it('answers moyen and difficile within 300 ms on a crowded middle-game board', () => {
    // Seeded random play down to 24 empty squares (40 discs on the board), then
    // time each searched level's full answer on the side to move.
    const rand = createRandom(77);
    let board: Board = initialBoard();
    let current: Player = 0;
    while (board.filter((cell) => cell === null).length > 24) {
      const moves = legalMoves(board, current);
      if (moves.length === 0) {
        current = opponent(current);
        continue;
      }
      board = applyMove(board, current, moves[Math.floor(rand() * moves.length)].index)!.board;
      current = opponent(current);
    }
    if (legalMoves(board, current).length === 0) current = opponent(current);
    expect(board.filter((cell) => cell === null)).toHaveLength(24);
    for (const level of ['moyen', 'difficile'] as const) {
      const think = () => drain(planMove(board, current, level, createRandom(5)));
      const move = think();
      const [answer] = costsOf((measure) => measure(() => void think()));
      expect(move).not.toBeNull();
      expect(legalMoves(board, current).map((candidate) => candidate.index)).toContain(move!.index);
      expect(answer).toBeLessThan(300);
    }
  });

  it('repeats the same move for the same seed', () => {
    const board = initialBoard();
    const first = drain(planMove(board, 0, 'facile', createRandom(42)));
    const second = drain(planMove(board, 0, 'facile', createRandom(42)));
    expect(second!.index).toBe(first!.index);
  });
});

/**
 * Seeded level series: every game alternates which colour the first named
 * strategy plays, and each side draws its randomness from its own stream.
 * `greedy` stands in for a child who watches corners and mobility on each
 * move (one-ply evaluation, no lookahead); `random` plays any legal move.
 */
type Strategy = AiLevel | 'greedy' | 'random';

function chooseMove(board: Board, player: 0 | 1, strategy: Strategy, rand: () => number): number | null {
  const moves = legalMoves(board, player);
  if (moves.length === 0) return null;
  if (strategy === 'random') return moves[Math.floor(rand() * moves.length)].index;
  if (strategy === 'greedy') {
    let best = moves[0].index;
    let bestScore = -Infinity;
    for (const move of moves) {
      const score = evaluate(applyMove(board, player, move.index)!.board, player) + rand() * 0.01;
      if (score > bestScore) {
        bestScore = score;
        best = move.index;
      }
    }
    return best;
  }
  const planned = drain(planMove(board, player, strategy, rand));
  return planned ? planned.index : null;
}

/** Wins for strategy `a` over `games` seeded games against `b`, colours alternated. Draws count for neither. */
function seriesWins(a: Strategy, b: Strategy, games: number, seedBase: number): number {
  let wins = 0;
  for (let i = 0; i < games; i++) {
    const aPlayer: 0 | 1 = i % 2 === 0 ? 0 : 1;
    const randA = createRandom((seedBase + i) * 2 + 1);
    const randB = createRandom((seedBase + i) * 2 + 2);
    let board: Board = initialBoard();
    let current: 0 | 1 = 0;
    for (let turn = 0; turn < 300; turn++) {
      const index = chooseMove(board, current, current === aPlayer ? a : b, current === aPlayer ? randA : randB);
      if (index === null) {
        if (legalMoves(board, current === 0 ? 1 : 0).length === 0) break;
        current = current === 0 ? 1 : 0;
        continue;
      }
      board = applyMove(board, current, index)!.board;
      current = current === 0 ? 1 : 0;
    }
    const counts = countDiscs(board);
    const winner = counts[0] === counts[1] ? null : counts[0] > counts[1] ? 0 : 1;
    if (winner === aPlayer) wins++;
  }
  return wins;
}

describe('level series', () => {
  it('moyen beats facile in a clear majority of 12 seeded games, colours alternated', () => {
    expect(seriesWins('moyen', 'facile', 12, 3000)).toBeGreaterThanOrEqual(8);
  });

  it('difficile beats moyen in a clear majority of 12 seeded games, colours alternated', () => {
    expect(seriesWins('difficile', 'moyen', 12, 4000)).toBeGreaterThanOrEqual(8);
  }, 30000);

  it('facile is beatable by a greedy child yet not absurd against random play', () => {
    // A child playing one-ply corner/mobility moves wins most of 40 games...
    expect(seriesWins('greedy', 'facile', 40, 2000)).toBeGreaterThanOrEqual(24);
    // ...while facile still wins most games against a purely random opponent.
    expect(seriesWins('facile', 'random', 40, 1000)).toBeGreaterThanOrEqual(24);
  });
});
