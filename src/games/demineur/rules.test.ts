import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  LEVELS,
  BOARD_BOTTOM,
  BOARD_TOP,
  TOOLBAR_X,
  VIEW_WIDTH,
  cellAt,
  cellCenter,
  computeCounts,
  createBoard,
  generateMines,
  isWon,
  layoutFor,
  neighboursOf,
  nearestCellAt,
  placeMines,
  remainingMarks,
  solvesByLogic,
  toggleFlag,
  uncover,
} from './rules';
import type { BoardState, LevelConfig } from './rules';

/** Small hand-checked board: 4 cols x 3 rows, hedgehogs at 5 and 10. */
const small = (mines: number): LevelConfig => ({ id: 'facile', label: 'Test', cols: 4, rows: 3, mines });

function smallBoard(): BoardState {
  const board = createBoard(small(2));
  placeMines(board, [5, 10]);
  return board;
}

describe('counting', () => {
  it('counts neighbouring hedgehogs for every cell', () => {
    expect(computeCounts(4, 3, new Set([5, 10]))).toEqual([1, 1, 1, 0, 1, 1, 2, 1, 1, 2, 1, 1]);
    const board = smallBoard();
    expect(board.count).toEqual([1, 1, 1, 0, 1, 1, 2, 1, 1, 2, 1, 1]);
  });
});

describe('area opening', () => {
  it('floods an empty area plus its border numbers', () => {
    const board = smallBoard();
    const result = uncover(board, 3);
    expect(result.woke).toBeNull();
    expect(new Set(result.revealed)).toEqual(new Set([3, 2, 6, 7]));
    expect(board.revealed[1]).toBe(false);
  });

  it('never floods through a mark', () => {
    const board = smallBoard();
    toggleFlag(board, 7);
    const result = uncover(board, 3);
    expect(board.revealed[7]).toBe(false);
    expect(result.revealed).not.toContain(7);
    expect(toggleFlag(board, 7).flagged).toBe(false);
  });
});

describe('marks', () => {
  it('toggles marks and counts what remains', () => {
    const board = smallBoard();
    expect(remainingMarks(board)).toBe(2);
    expect(toggleFlag(board, 0)).toEqual({ changed: true, flagged: true });
    expect(remainingMarks(board)).toBe(1);
    expect(toggleFlag(board, 0)).toEqual({ changed: true, flagged: false });
    expect(remainingMarks(board)).toBe(2);
  });

  it('refuses marks on revealed cells and uncovering a marked cell', () => {
    const board = smallBoard();
    uncover(board, 3);
    expect(toggleFlag(board, 3).changed).toBe(false);
    toggleFlag(board, 0);
    const result = uncover(board, 0);
    expect(result.changed).toBe(false);
    expect(board.revealed[0]).toBe(false);
  });

  it('lets the remaining count go negative with extra marks', () => {
    const board = smallBoard();
    toggleFlag(board, 0);
    toggleFlag(board, 1);
    toggleFlag(board, 2);
    expect(remainingMarks(board)).toBe(-1);
  });
});

describe('neighbour opening (chord)', () => {
  it('opens the neighbours of a satisfied number', () => {
    const board = smallBoard();
    uncover(board, 3);
    toggleFlag(board, 5);
    const early = uncover(board, 6);
    expect(early.changed).toBe(false);
    toggleFlag(board, 10);
    const result = uncover(board, 6);
    expect(result.chord).toBe(true);
    expect(result.woke).toBeNull();
    expect(new Set(result.revealed)).toEqual(new Set([1, 9, 11]));
  });

  it('wakes a hedgehog hidden by a wrong mark', () => {
    const board = smallBoard();
    uncover(board, 3);
    toggleFlag(board, 5);
    toggleFlag(board, 1);
    const result = uncover(board, 6);
    expect(result.chord).toBe(true);
    expect(result.woke).toBe(10);
  });
});

describe('first-move safety and solvability', () => {
  it('keeps the first cell and its neighbours free in every level', () => {
    for (const id of ['facile', 'moyen', 'difficile'] as const) {
      const config = LEVELS[id];
      const safe = Math.floor(config.rows / 2) * config.cols + Math.floor(config.cols / 2);
      const mines = generateMines(config, safe, createRandom(42), 3000);
      expect(mines).not.toBeNull();
      expect(mines).toHaveLength(config.mines);
      const forbidden = new Set([safe, ...neighboursOf(config.cols, config.rows, safe)]);
      for (const mine of mines ?? []) expect(forbidden.has(mine)).toBe(false);
      expect(solvesByLogic(config, mines ?? [], safe)).toBe(true);

      const board = createBoard(config);
      placeMines(board, mines ?? []);
      const result = uncover(board, safe);
      expect(result.woke).toBeNull();
      for (const index of forbidden) expect(result.revealed).toContain(index);
      expect(board.count[safe]).toBe(0);
    }
  });

  it('rejects a board that needs a guess and accepts a fully deduced one', () => {
    const guessy: LevelConfig = { id: 'facile', label: 'Test', cols: 3, rows: 2, mines: 1 };
    expect(solvesByLogic(guessy, [4], 0)).toBe(false);
    const trivial: LevelConfig = { id: 'facile', label: 'Test', cols: 3, rows: 3, mines: 1 };
    expect(solvesByLogic(trivial, [8], 0)).toBe(true);
    expect(solvesByLogic(trivial, [0], 0)).toBe(false);
  });

  it('returns null when the attempt budget is spent', () => {
    const config = LEVELS.difficile;
    expect(generateMines(config, 0, createRandom(1), 0)).toBeNull();
  });
});

describe('both ends of a round', () => {
  it('wins when every safe cell is uncovered', () => {
    const tiny: LevelConfig = { id: 'facile', label: 'Test', cols: 2, rows: 2, mines: 1 };
    const board = createBoard(tiny);
    placeMines(board, [3]);
    expect(uncover(board, 0).won).toBe(false);
    expect(uncover(board, 1).won).toBe(false);
    expect(uncover(board, 2).won).toBe(true);
    expect(isWon(board)).toBe(true);
  });

  it('wakes the hedgehog on its cell and reveals nothing', () => {
    const board = smallBoard();
    const result = uncover(board, 5);
    expect(result.woke).toBe(5);
    expect(result.revealed).toEqual([]);
    expect(result.won).toBe(false);
  });
});

describe('layout', () => {
  it('keeps every level inside the portrait board area with finger-sized cells', () => {
    for (const id of ['facile', 'moyen', 'difficile'] as const) {
      const config = LEVELS[id];
      const layout = layoutFor(config);
      expect(layout.width).toBeLessThanOrEqual(VIEW_WIDTH - TOOLBAR_X * 2 + 16);
      expect(layout.top).toBeGreaterThanOrEqual(BOARD_TOP);
      expect(layout.top + layout.height).toBeLessThanOrEqual(BOARD_BOTTOM);
      expect(layout.cell).toBeGreaterThanOrEqual(28);
      const centre = cellCenter(layout, config.cols, 0);
      expect(cellAt(layout, config, centre.x, centre.y)).toBe(0);
    }
    expect(layoutFor(LEVELS.facile).cell).toBeGreaterThanOrEqual(40);
  });

  it('snaps releases near the edge to the nearest cell, and nowhere far away', () => {
    const config = LEVELS.facile;
    const layout = layoutFor(config);
    const last = config.cols * config.rows - 1;
    const centre = cellCenter(layout, config.cols, last);
    expect(nearestCellAt(layout, config, centre.x + layout.cell * 0.4, centre.y)).toBe(last);
    expect(nearestCellAt(layout, config, centre.x + layout.cell * 2, centre.y)).toBeNull();
    expect(nearestCellAt(layout, config, 0, 0)).toBeNull();
  });
});
