import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  COLS,
  MIN_PATH_LENGTH,
  ROUND_TARGETS,
  ROWS,
  TILE_COUNT,
  TILE_MAX,
  TILE_MIN,
  chooseTarget,
  coordOf,
  findPath,
  generateBoard,
  indexOf,
  isSimplePath,
  isValidPath,
  pathTerms,
  pathValue,
  refillBoard,
} from './rules';
import type { Coord, LevelId } from './rules';

const LEVELS: LevelId[] = ['add10', 'add20', 'mult'];

/** Hand-checked board: path (0,0)-(0,1)-(1,1) reads 3, 4, 2. */
const FIXTURE: number[] = [
  3, 4, 9, 9, 9,
  9, 2, 5, 9, 9,
  9, 9, 6, 1, 9,
  9, 9, 9, 9, 9,
  9, 9, 9, 9, 9,
];

function stubRandom(values: readonly number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('board generation', () => {
  it('produces 25 tiles numbered 1 to 9', () => {
    const board = generateBoard(createRandom(42));
    expect(board).toHaveLength(TILE_COUNT);
    expect(TILE_COUNT).toBe(ROWS * COLS);
    expect(board.every((value) => Number.isInteger(value) && value >= TILE_MIN && value <= TILE_MAX)).toBe(true);
  });

  it('is deterministic for a seed and varies with the seed', () => {
    expect(generateBoard(createRandom(7))).toEqual(generateBoard(createRandom(7)));
    expect(generateBoard(createRandom(7))).not.toEqual(generateBoard(createRandom(8)));
  });

  it('round constants match the brief', () => {
    expect(ROUND_TARGETS).toBe(10);
    expect(MIN_PATH_LENGTH).toBe(2);
  });
});

describe('path validity, sum and product', () => {
  const bent: Coord[] = [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 1, col: 1 },
  ];

  it('reads the terms of a path in order', () => {
    expect(pathTerms(FIXTURE, bent)).toEqual([3, 4, 2]);
  });

  it('sums a bent path for the addition levels', () => {
    expect(pathValue(FIXTURE, bent, 'add10')).toBe(9);
    expect(pathValue(FIXTURE, bent, 'add20')).toBe(9);
    expect(isValidPath(FIXTURE, bent, 9, 'add10')).toBe(true);
    expect(isValidPath(FIXTURE, bent, 10, 'add10')).toBe(false);
  });

  it('multiplies the same path at the Multiplication level', () => {
    expect(pathValue(FIXTURE, bent, 'mult')).toBe(24);
    expect(isValidPath(FIXTURE, bent, 24, 'mult')).toBe(true);
    expect(isValidPath(FIXTURE, bent, 9, 'mult')).toBe(false);
  });

  it('rejects a diagonal step, a jump, a repeated tile and a single tile', () => {
    const diagonal: Coord[] = [
      { row: 0, col: 0 },
      { row: 1, col: 1 },
    ];
    const jump: Coord[] = [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 2, col: 1 },
    ];
    const repeated: Coord[] = [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 0 },
    ];
    expect(isSimplePath(diagonal)).toBe(false);
    expect(isSimplePath(jump)).toBe(false);
    expect(isSimplePath(repeated)).toBe(false);
    expect(isSimplePath([])).toBe(false);
    expect(isValidPath(FIXTURE, diagonal, 5, 'add10')).toBe(false);
    expect(isValidPath(FIXTURE, [{ row: 0, col: 0 }], 3, 'add10')).toBe(false);
    expect(isValidPath(FIXTURE, [], 0, 'add10')).toBe(false);
    expect(isValidPath(FIXTURE, [{ row: 0, col: 5 }], 9, 'add10')).toBe(false);
  });
});

describe('finding a path', () => {
  it('finds a summing path and a multiplying path', () => {
    const sum = findPath(FIXTURE, 12, 'add20');
    expect(sum).not.toBeNull();
    expect(isValidPath(FIXTURE, sum as Coord[], 12, 'add20')).toBe(true);
    const product = findPath(FIXTURE, 24, 'mult', 3);
    expect(product).not.toBeNull();
    expect(isValidPath(FIXTURE, product as Coord[], 24, 'mult')).toBe(true);
  });

  it('returns null when no path reaches the target', () => {
    expect(findPath(FIXTURE, 99, 'add20')).toBeNull();
    expect(findPath(FIXTURE, 97, 'mult', 3)).toBeNull();
    expect(findPath(generateBoard(createRandom(1)), 1, 'add10')).toBeNull();
  });
});

describe('the guarantee that a solution exists', () => {
  it('chooses a reachable target on many seeded boards, for every level', () => {
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 60; seed++) {
        const board = generateBoard(createRandom(seed * 31 + level.length));
        const choice = chooseTarget(board, createRandom(seed * 17 + 3), level);
        expect(isValidPath(board, choice.solution, choice.target, level)).toBe(true);
        const found = findPath(board, choice.target, level);
        expect(found).not.toBeNull();
        expect(isValidPath(board, found as Coord[], choice.target, level)).toBe(true);
        if (level === 'add10') expect(choice.target).toBeLessThanOrEqual(10);
        if (level === 'add20') expect(choice.target).toBeLessThanOrEqual(20);
        if (level === 'mult') {
          expect(choice.solution).toHaveLength(2);
          const [a, b] = pathTerms(board, choice.solution);
          expect(a).toBeGreaterThanOrEqual(2);
          expect(b).toBeGreaterThanOrEqual(2);
          expect(choice.target).toBe(a * b);
        }
      }
    }
  });

  it('keeps the guarantee after every refill, step after step', () => {
    for (const level of LEVELS) {
      const random = createRandom(1234 + level.length);
      let board = generateBoard(random);
      for (let step = 0; step < 150; step++) {
        const choice = chooseTarget(board, random, level);
        expect(isValidPath(board, choice.solution, choice.target, level)).toBe(true);
        const found = findPath(board, choice.target, level);
        expect(found).not.toBeNull();
        board = refillBoard(board, choice.solution, random).board;
        expect(board).toHaveLength(TILE_COUNT);
        expect(
          board.every((value) => Number.isInteger(value) && value >= TILE_MIN && value <= TILE_MAX),
        ).toBe(true);
      }
    }
  });

  it('prefers targets above 10 at Addition jusqu’à 20 when the board offers one', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const board = generateBoard(createRandom(seed * 13 + 7));
      const choice = chooseTarget(board, createRandom(seed * 29 + 3), 'add20');
      expect(choice.target).toBeGreaterThan(10);
      expect(choice.target).toBeLessThanOrEqual(20);
    }
  });

  it('still offers a pair on a pathological all-nines board', () => {
    const board = Array.from({ length: TILE_COUNT }, () => 9);
    for (const level of LEVELS) {
      const choice = chooseTarget(board, createRandom(5), level);
      expect(isValidPath(board, choice.solution, choice.target, level)).toBe(true);
    }
  });
});

describe('refill', () => {
  it('settles retained tiles to the bottom of their column and fills the top', () => {
    const board = Array.from({ length: TILE_COUNT }, () => 7);
    // column 1 before refill, top to bottom: 1, 2, 3, 4, 5
    [1, 2, 3, 4, 5].forEach((value, row) => {
      board[indexOf({ row, col: 1 })] = value;
    });
    const removed: Coord[] = [
      { row: 0, col: 1 },
      { row: 2, col: 1 },
      { row: 4, col: 1 },
    ];
    // stub draws map to fresh tiles 1, 5, 9 (1 + floor(draw * 9))
    const result = refillBoard(board, removed, stubRandom([0, 0.5, 0.999]));
    const column = (row: number): number => result.board[indexOf({ row, col: 1 })];
    const falls = (row: number): number => result.fallRows[indexOf({ row, col: 1 })];
    expect([column(0), column(1), column(2), column(3), column(4)]).toEqual([1, 5, 9, 2, 4]);
    expect([falls(0), falls(1), falls(2), falls(3), falls(4)]).toEqual([3, 3, 3, 2, 1]);
    // other columns are untouched and do not fall
    expect(result.board[indexOf({ row: 2, col: 0 })]).toBe(7);
    expect(result.fallRows[indexOf({ row: 2, col: 0 })]).toBe(0);
    expect(coordOf(indexOf({ row: 3, col: 4 }))).toEqual({ row: 3, col: 4 });
  });

  it('changes nothing and draws no random tile when nothing is removed', () => {
    const board = generateBoard(createRandom(9));
    const result = refillBoard(board, [], () => {
      throw new Error('random must not be drawn');
    });
    expect(result.board).toEqual(board);
    expect(result.fallRows.every((rows) => rows === 0)).toBe(true);
  });

  it('refills a whole column when every tile flowered', () => {
    const board = Array.from({ length: TILE_COUNT }, () => 7);
    const removed: Coord[] = [0, 1, 2, 3, 4].map((row) => ({ row, col: 2 }));
    const result = refillBoard(board, removed, stubRandom([0]));
    for (let row = 0; row < ROWS; row++) {
      expect(result.board[indexOf({ row, col: 2 })]).toBe(TILE_MIN);
      expect(result.fallRows[indexOf({ row, col: 2 })]).toBe(ROWS);
    }
  });
});
