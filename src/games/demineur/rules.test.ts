import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  LEVELS,
  BOARD_BOTTOM,
  BOARD_TOP,
  TOOLBAR_X,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  cellAt,
  cellCenter,
  computeCounts,
  createBoard,
  generateMines,
  isWon,
  layoutFor,
  neighborStats,
  neighborsOf,
  nearestCellAt,
  placeMines,
  remainingMarks,
  solvesByLogic,
  toggleFlag,
  uncover,
} from './rules';
import type { BoardState, LevelConfig } from './rules';

/** Small hand-checked board: 4 cols x 3 rows, hedgehogs at 5 and 10. */
const small = (mines: number): LevelConfig => ({ id: 'facile', cols: 4, rows: 3, mines });

function smallBoard(): BoardState {
  const board = createBoard(small(2));
  placeMines(board, [5, 10]);
  return board;
}

describe('counting', () => {
  it('counts neighboring hedgehogs for every cell', () => {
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

describe('neighbor opening (chord)', () => {
  it('opens the neighbors of a satisfied number', () => {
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
  it('keeps the first cell and its neighbors free in every level, at corners, edges and center, for several seeds', () => {
    for (const id of ['facile', 'moyen', 'difficile'] as const) {
      const config = LEVELS[id];
      const midRow = Math.floor(config.rows / 2);
      const midCol = Math.floor(config.cols / 2);
      const safes = [
        0, // top-left corner
        config.cols - 1, // top-right corner
        config.cols * config.rows - 1, // bottom-right corner
        midRow * config.cols, // left edge
        midRow * config.cols + midCol, // center
      ];
      for (const safe of safes) {
        for (const seed of [42, 7]) {
          const mines = generateMines(config, safe, createRandom(seed), 3000);
          expect(mines, `${id} safe=${safe} seed=${seed}`).not.toBeNull();
          expect(mines).toHaveLength(config.mines);
          const forbidden = new Set([safe, ...neighborsOf(config.cols, config.rows, safe)]);
          for (const mine of mines ?? []) expect(forbidden.has(mine)).toBe(false);
          expect(solvesByLogic(config, mines ?? [], safe)).toBe(true);

          const board = createBoard(config);
          placeMines(board, mines ?? []);
          const result = uncover(board, safe);
          expect(result.woke).toBeNull();
          for (const index of forbidden) expect(result.revealed).toContain(index);
          expect(board.count[safe]).toBe(0);
        }
      }
    }
  });

  it('rejects a board that needs a guess and accepts a fully deduced one', () => {
    const guessy: LevelConfig = { id: 'facile', cols: 3, rows: 2, mines: 1 };
    expect(solvesByLogic(guessy, [4], 0)).toBe(false);
    const trivial: LevelConfig = { id: 'facile', cols: 3, rows: 3, mines: 1 };
    expect(solvesByLogic(trivial, [8], 0)).toBe(true);
    expect(solvesByLogic(trivial, [0], 0)).toBe(false);
  });

  it('solves the 1-2-1 edge pattern, which basic single-number rules cannot', () => {
    // 3x3, hedgehogs at the top corners (0 and 2). Opening the bottom
    // left corner floods the whole bottom row and reveals the numbers
    // 1-2-1 in the middle row. No single number then has an actionable
    // constraint ({0,1}=1, {0,1,2}=2, {1,2}=1 over the hidden top row):
    // only the subset differences ({0,1,2}-{0,1}={2}=1, and mirrored)
    // prove the corners are hedgehogs and the middle top cell is safe.
    // Without subset reasoning this board stalls and returns false.
    const pattern: LevelConfig = { id: 'facile', cols: 3, rows: 3, mines: 2 };
    expect(solvesByLogic(pattern, [0, 2], 6)).toBe(true);
  });

  it('returns null when the attempt budget is spent', () => {
    const config = LEVELS.difficile;
    expect(generateMines(config, 0, createRandom(1), 0)).toBeNull();
  });
});

describe('both ends of a round', () => {
  it('wins when every safe cell is uncovered', () => {
    const tiny: LevelConfig = { id: 'facile', cols: 2, rows: 2, mines: 1 };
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
  it('keeps every level inside the portrait board area with the largest cells the view holds', () => {
    for (const id of ['facile', 'moyen', 'difficile'] as const) {
      const config = LEVELS[id];
      const layout = layoutFor(config);
      expect(layout.width).toBeLessThanOrEqual(VIEW_WIDTH - TOOLBAR_X * 2 + 16);
      expect(layout.top).toBeGreaterThanOrEqual(BOARD_TOP);
      expect(layout.top + layout.height).toBeLessThanOrEqual(BOARD_BOTTOM);
      const center = cellCenter(layout, config.cols, 0);
      expect(cellAt(layout, config, center.x, center.y)).toBe(0);
    }
    // Logical units, then CSS px at the real scale of a 360x640 window,
    // where the shell leaves about 336 x 494 CSS px for the canvas.
    const shellScale = Math.min(336 / VIEW_WIDTH, 494 / VIEW_HEIGHT);
    expect(layoutFor(LEVELS.facile).cell).toBe(42);
    expect(layoutFor(LEVELS.moyen).cell).toBe(36);
    expect(layoutFor(LEVELS.difficile).cell).toBe(33);
    expect(layoutFor(LEVELS.facile).cell * shellScale).toBeGreaterThanOrEqual(39);
    expect(layoutFor(LEVELS.moyen).cell * shellScale).toBeGreaterThanOrEqual(33);
    expect(layoutFor(LEVELS.difficile).cell * shellScale).toBeGreaterThanOrEqual(30);
    // The view keeps the 336:494 ratio, so both shell dimensions are
    // used (no letterboxing) and the scale is the same either way.
    expect(VIEW_WIDTH / VIEW_HEIGHT).toBeGreaterThan((336 / 494) * 0.99);
    expect(VIEW_WIDTH / VIEW_HEIGHT).toBeLessThan((336 / 494) * 1.01);
    expect(Math.abs(336 / VIEW_WIDTH - 494 / VIEW_HEIGHT)).toBeLessThan(0.002);
    // Grid shapes follow the board-area ratio so cells stay large.
    expect(LEVELS.difficile.cols).toBe(10);
    expect(LEVELS.difficile.rows).toBe(13);
  });

  it('snaps releases near the edge to the nearest cell, and nowhere far away', () => {
    const config = LEVELS.facile;
    const layout = layoutFor(config);
    const last = config.cols * config.rows - 1;
    const center = cellCenter(layout, config.cols, last);
    expect(nearestCellAt(layout, config, center.x + layout.cell * 0.4, center.y)).toBe(last);
    expect(nearestCellAt(layout, config, center.x + layout.cell * 2, center.y)).toBeNull();
    expect(nearestCellAt(layout, config, 0, 0)).toBeNull();
    // A point just outside the first cell still aims at it.
    const first = cellCenter(layout, config.cols, 0);
    expect(nearestCellAt(layout, config, layout.left - 2, first.y)).toBe(0);
  });

  it('counts hidden and flagged neighbors', () => {
    const board = smallBoard();
    uncover(board, 3);
    expect(neighborStats(board, 6)).toEqual({ hidden: 5, flagged: 0 });
    toggleFlag(board, 5);
    expect(neighborStats(board, 6)).toEqual({ hidden: 4, flagged: 1 });
    toggleFlag(board, 10);
    uncover(board, 6);
    expect(neighborStats(board, 6)).toEqual({ hidden: 0, flagged: 2 });
  });
});
