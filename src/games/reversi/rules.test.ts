import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { NODES_PER_SLICE, evaluate, planExpertMove, planMove } from './ai';
import {
  applyMove,
  countDiscs,
  flipsFor,
  hasAnyMove,
  indexOf,
  initialBoard,
  isTerminal,
  legalMoves,
  resolveTurn,
} from './rules';
import type { Board, Cell } from './rules';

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
  it('always returns a legal move at both levels', () => {
    const board = initialBoard();
    for (const level of ['facile', 'confirme'] as const) {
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

  it('keeps the search slice small enough to yield during a usual search', () => {
    // At 1024 nodes no tested position ever reached a yield; keep the slice well under a search.
    expect(NODES_PER_SLICE).toBeLessThanOrEqual(128);
  });

  it('repeats the same move for the same seed', () => {
    const board = initialBoard();
    const first = drain(planMove(board, 0, 'facile', createRandom(42)));
    const second = drain(planMove(board, 0, 'facile', createRandom(42)));
    expect(second!.index).toBe(first!.index);
  });
});
