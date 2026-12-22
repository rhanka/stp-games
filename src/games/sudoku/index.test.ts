import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import {
  advance,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
} from '../../core/testing';
import gameModule, {
  BOARD_SIZE,
  BUTTON_ERASE,
  BUTTON_HINT,
  BUTTON_NOTES,
  BUTTON_UNDO,
  WIN_SECONDS,
  cellCenter,
  centreOf,
  padRect,
} from './index';
import type { ButtonRect } from './index';
import { coordOf, createDigger, diggerPuzzle, diggerStep, indexOf } from './rules';
import type { Coord, LevelId, Puzzle, Size } from './rules';

function options(size: Size, level: LevelId, symbols = 'digits'): Record<string, string> {
  return { size: String(size), level, symbols, conflicts: 'on' };
}

/** The puzzle the game will dig: same seed, same random source. */
function replicatedPuzzle(seed: number, size: Size, level: LevelId): Puzzle {
  const digger = createDigger(createRandom(seed), size, level);
  let guard = 0;
  while (!diggerStep(digger) && guard < 100000) guard += 1;
  return diggerPuzzle(digger);
}

/** Create a game and run the sliced generation until the grid is ready. */
function readyGame(seed: number, size: Size, level: LevelId, symbols = 'digits'): GameInstance {
  const game = gameModule.create(
    createTestContext({ seed, meta: gameModule.meta, options: options(size, level, symbols) }),
  );
  for (let i = 0; i < 200 && game.status.value.startsWith('Je prépare'); i++) {
    advance(game, 0.05);
  }
  expect(game.status.value.startsWith('Je prépare')).toBe(false);
  expect(game.outcome.value).toBeNull();
  return game;
}

function renderedTexts(game: GameInstance): string[] {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  return r.texts();
}

function tapCell(game: GameInstance, size: Size, coord: Coord): void {
  const centre = cellCenter(size, coord);
  tap(game, centre.x, centre.y);
}

function tapPad(game: GameInstance, size: Size, value: number): void {
  const centre = centreOf(padRect(size, value));
  tap(game, centre.x, centre.y);
}

function tapButton(game: GameInstance, rect: ButtonRect): void {
  const centre = centreOf(rect);
  tap(game, centre.x, centre.y);
}

function pointer(game: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
  game.input({ type: 'pointer', phase, x, y });
}

/**
 * Rebuild the board from render texts: with notes off, filled cells
 * are drawn as single digits in row-major order, before the pad.
 * `filled` is the set of cells the test knows to be filled.
 */
function readGrid(game: GameInstance, size: Size, filled: readonly boolean[]): number[] {
  const digits = renderedTexts(game)
    .filter((text) => /^[1-9]$/.test(text))
    .slice(0, filled.filter(Boolean).length)
    .map(Number);
  const grid: number[] = new Array(size * size).fill(0);
  let at = 0;
  filled.forEach((isFilled, index) => {
    if (isFilled) grid[index] = digits[at++];
  });
  return grid;
}

function filledMask(puzzle: Puzzle): boolean[] {
  return puzzle.givens.map((value) => value !== 0);
}

function firstEmpty(puzzle: Puzzle, from = 0): number {
  const at = puzzle.givens.indexOf(0, from);
  if (at < 0) throw new Error('no empty cell');
  return at;
}

describe('full round by touch', () => {
  it('wins a 9x9 Facile grid tapped cell by cell', () => {
    const seed = 8;
    const size = 9 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    puzzle.givens.forEach((value, index) => {
      if (value !== 0) return;
      const valueToPlace = puzzle.solution[index];
      tapCell(game, size, coordOf(index, size));
      tapPad(game, size, valueToPlace);
      tapPad(game, size, valueToPlace); // re-tap disarms the digit
      filled[index] = true;
    });
    expect(readGrid(game, size, filled)).toEqual(puzzle.solution);
    expect(game.outcome.value).toBeNull(); // win animation still running
    expect(game.status.value).toContain('Bravo');
    advance(game, WIN_SECONDS + 0.2);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(game.outcome.value?.message).toContain('terminée');
    expect(game.score.value).toBeNull();
  }, 30000);
});

describe('full round by keyboard', () => {
  it('wins a 4x4 grid with arrows, primary cycling and secondary erase', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    let cursor = coordOf(firstEmpty(puzzle), size);

    const moveTo = (target: Coord): void => {
      while (cursor.row < target.row) { press(game, 'down'); cursor = { ...cursor, row: cursor.row + 1 }; }
      while (cursor.row > target.row) { press(game, 'up'); cursor = { ...cursor, row: cursor.row - 1 }; }
      while (cursor.col < target.col) { press(game, 'right'); cursor = { ...cursor, col: cursor.col + 1 }; }
      while (cursor.col > target.col) { press(game, 'left'); cursor = { ...cursor, col: cursor.col - 1 }; }
    };

    let first = true;
    puzzle.givens.forEach((given, index) => {
      if (given !== 0) return;
      const coord = coordOf(index, size);
      const value = puzzle.solution[index];
      moveTo(coord);
      for (let pressCount = 0; pressCount < value; pressCount++) press(game, 'primary');
      filled[index] = true;
      if (first) {
        // Secondary erases the cell again; cycle it back to the value.
        press(game, 'secondary');
        filled[index] = false;
        expect(readGrid(game, size, filled)[index]).toBe(0);
        for (let pressCount = 0; pressCount < value; pressCount++) press(game, 'primary');
        filled[index] = true;
        first = false;
      }
    });
    expect(readGrid(game, size, filled)).toEqual(puzzle.solution);
    expect(game.outcome.value).toBeNull();
    advance(game, WIN_SECONDS + 0.2);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
  });
});

describe('real pointer order', () => {
  it('commits on release: slide selects the up cell, never the down cell', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    const a = firstEmpty(puzzle);
    const b = firstEmpty(puzzle, a + 1);
    const centreA = cellCenter(size, coordOf(a, size));
    const centreB = cellCenter(size, coordOf(b, size));

    // Press on A, slide to B, release: selection only, nothing placed.
    pointer(game, 'down', centreA.x, centreA.y);
    pointer(game, 'move', centreB.x, centreB.y);
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
    pointer(game, 'up', centreB.x, centreB.y);
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
    expect(game.status.value).toContain('Choisis');

    // A swipe arriving after the up must not act again.
    game.input({ type: 'swipe', direction: 'right' });
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);

    // Digit first: tap the pad value for B, it lands in the cursor cell (B).
    const valueB = puzzle.solution[b];
    tapPad(game, size, valueB);
    filled[b] = true;
    expect(readGrid(game, size, filled)[b]).toBe(valueB);
    expect(game.status.value).toContain('actif');

    // Slide with the armed digit: press on a given, release on A.
    // The digit must land in A (up cell), not complain about the given.
    const givenIndex = puzzle.givens.findIndex((value) => value !== 0);
    const centreGiven = cellCenter(size, coordOf(givenIndex, size));
    pointer(game, 'down', centreGiven.x, centreGiven.y);
    pointer(game, 'move', centreA.x, centreA.y);
    pointer(game, 'up', centreA.x, centreA.y);
    filled[a] = true;
    const grid = readGrid(game, size, filled);
    expect(grid[a]).toBe(valueB);
    expect(grid[givenIndex]).toBe(puzzle.givens[givenIndex]);
    expect(game.status.value).not.toContain('Case donnée');
  });

  it('places in one gesture from a cell down to a pad up', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    const a = firstEmpty(puzzle);
    const value = puzzle.solution[a];
    const centreA = cellCenter(size, coordOf(a, size));
    const padCentre = centreOf(padRect(size, value));
    pointer(game, 'down', centreA.x, centreA.y);
    pointer(game, 'move', padCentre.x, padCentre.y);
    pointer(game, 'up', padCentre.x, padCentre.y);
    filled[a] = true;
    expect(readGrid(game, size, filled)[a]).toBe(value);
  });

  it('moves the frame on hover without placing, and drops cancelled gestures', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    const b = firstEmpty(puzzle, firstEmpty(puzzle) + 1);
    const centreB = cellCenter(size, coordOf(b, size));

    // Hover (move without down): frame follows, board unchanged…
    pointer(game, 'move', centreB.x, centreB.y);
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
    // …so a keyboard primary cycles the hovered cell.
    press(game, 'primary');
    filled[b] = true;
    expect(readGrid(game, size, filled)[b]).toBe(1);
    press(game, 'secondary');
    filled[b] = false;
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);

    // A cancelled press commits nothing, and a later up alone does not either.
    const a = firstEmpty(puzzle);
    const centreA = cellCenter(size, coordOf(a, size));
    pointer(game, 'down', centreA.x, centreA.y);
    pointer(game, 'cancel', centreA.x, centreA.y);
    pointer(game, 'up', centreB.x, centreB.y);
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
  });

  it('cancels a button when the finger slides off it', () => {
    const seed = 3;
    const size = 4 as Size;
    const game = readyGame(seed, size, 'facile');
    const notesCentre = centreOf(BUTTON_NOTES);
    const someCell = cellCenter(size, coordOf(firstEmpty(replicatedPuzzle(seed, size, 'facile')), size));
    pointer(game, 'down', notesCentre.x, notesCentre.y);
    pointer(game, 'move', someCell.x, someCell.y);
    pointer(game, 'up', someCell.x, someCell.y);
    expect(game.status.value).not.toContain('Mode notes activé');
    tapButton(game, BUTTON_NOTES);
    expect(game.status.value).toContain('Mode notes activé');
    tapButton(game, BUTTON_NOTES);
    expect(game.status.value).toContain('Mode notes désactivé');
  });
});

describe('notes, undo, erase, conflict and hint', () => {
  it('writes notes in notes mode, undoes, erases and shows conflicts', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    const givenCount = puzzle.givens.filter((value) => value !== 0).length;
    const a = firstEmpty(puzzle);

    tapButton(game, BUTTON_NOTES);
    tapCell(game, size, coordOf(a, size));
    tapPad(game, size, 2);
    // One extra small digit in the render, board still has only givens.
    const withNote = renderedTexts(game).filter((text) => /^[1-9]$/.test(text));
    expect(withNote).toHaveLength(givenCount + size + 1);
    tapPad(game, size, 2);
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
    const withoutNote = renderedTexts(game).filter((text) => /^[1-9]$/.test(text));
    expect(withoutNote).toHaveLength(givenCount + size);
    tapButton(game, BUTTON_NOTES);

    // Place the solution value in A, then the same value in its row neighbour.
    const valueA = puzzle.solution[a];
    tapCell(game, size, coordOf(a, size));
    tapPad(game, size, valueA);
    tapPad(game, size, valueA); // disarm
    filled[a] = true;
    const row = coordOf(a, size).row;
    let neighbour = -1;
    for (let col = 0; col < size && neighbour < 0; col++) {
      const at = indexOf({ row, col }, size);
      if (puzzle.givens[at] === 0 && at !== a) neighbour = at;
    }
    tapCell(game, size, coordOf(neighbour, size));
    tapPad(game, size, valueA);
    tapPad(game, size, valueA);
    filled[neighbour] = true;
    expect(game.status.value).toContain('Conflit');
    expect(game.status.value).toContain(`ligne ${row + 1}`);

    // Annuler removes the conflicted placement; Effacer empties A.
    tapButton(game, BUTTON_UNDO);
    filled[neighbour] = false;
    expect(game.status.value).toBe('Coup annulé.');
    expect(readGrid(game, size, filled)[neighbour]).toBe(0);
    tapCell(game, size, coordOf(a, size));
    tapButton(game, BUTTON_ERASE);
    filled[a] = false;
    expect(readGrid(game, size, filled)).toEqual(puzzle.givens);
    tapButton(game, BUTTON_ERASE);
    expect(game.status.value).toContain('Case vide');
  });

  it('gives a named-technique hint that fills a cell', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const filled = filledMask(puzzle);
    tapButton(game, BUTTON_HINT);
    expect(game.status.value).toMatch(/Case nue|Case cachée/);
    // The status names the cell: exactly that one new cell is filled,
    // with its solution value.
    const hinted = hintedIndex(game, puzzle);
    expect(hinted).toBeGreaterThanOrEqual(0);
    expect(puzzle.givens[hinted]).toBe(0);
    filled[hinted] = true;
    expect(readGrid(game, size, filled)[hinted]).toBe(puzzle.solution[hinted]);
  });

  it('refuses given cells and empty undo with a named cause', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile');
    const givenIndex = puzzle.givens.findIndex((value) => value !== 0);
    tapCell(game, size, coordOf(givenIndex, size));
    tapPad(game, size, puzzle.solution[givenIndex]);
    expect(game.status.value).toContain('Case donnée');
    tapButton(game, BUTTON_UNDO);
    expect(game.status.value).toContain('Rien à annuler');
  });
});

function hintedIndex(game: GameInstance, puzzle: Puzzle): number {
  const match = /ligne (\d+), colonne (\d+)/.exec(game.status.value);
  if (!match) return -1;
  return indexOf({ row: Number(match[1]) - 1, col: Number(match[2]) - 1 }, puzzle.size);
}

describe('preparation and rendering', () => {
  it('stays safe and non-empty while the grid is being dug', () => {
    const game = gameModule.create(
      createTestContext({ seed: 9, meta: gameModule.meta, options: options(9, 'facile') }),
    );
    expect(game.status.value.trim()).not.toBe('');
    for (const action of ['right', 'primary', 'down', 'left', 'up', 'secondary'] as const) {
      press(game, action);
      advance(game, 1 / 60);
      expect(game.status.value.trim()).not.toBe('');
    }
    const r = createRecordingRenderer(gameModule.meta.view);
    expect(() => game.render(r)).not.toThrow();
    expect(r.calls.length).toBeGreaterThan(0);
  });

  it('keeps every text at 14 units or more and targets tall enough', () => {
    const cssPerUnit = 336 / gameModule.meta.view.width;
    for (const size of [4, 6, 9] as const) {
      const game = readyGame(4, size, 'facile');
      const r = createRecordingRenderer(gameModule.meta.view);
      game.render(r);
      for (const call of r.calls) {
        if (call.method === 'text') {
          expect(call.args[3]).toBeGreaterThanOrEqual(14);
          expect(call.args[3] * cssPerUnit).toBeGreaterThanOrEqual(12);
        }
      }
      const texts = r.texts();
      for (const label of ['Notes', 'Indice', 'Annuler', 'Effacer']) {
        expect(texts).toContain(label);
      }
      for (let value = 1; value <= size; value++) {
        expect(padRect(size, value).height * cssPerUnit).toBeGreaterThanOrEqual(44);
      }
      for (const rect of [BUTTON_NOTES, BUTTON_HINT, BUTTON_UNDO, BUTTON_ERASE]) {
        expect(rect.height * cssPerUnit).toBeGreaterThanOrEqual(44);
      }
    }
    // 9x9 cells are about 37 CSS px at 360 px wide, by design.
    const cellCss = (BOARD_SIZE / 9) * cssPerUnit;
    expect(cellCss).toBeGreaterThan(34);
    expect(cellCss).toBeLessThan(39);
  });

  it('draws shapes instead of digits in 4x4 shapes mode', () => {
    const seed = 3;
    const size = 4 as Size;
    const puzzle = replicatedPuzzle(seed, size, 'facile');
    const game = readyGame(seed, size, 'facile', 'shapes');
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    // No single-digit texts anywhere: cells and pad are geometric shapes.
    expect(r.texts().filter((text) => /^[1-9]$/.test(text))).toHaveLength(0);
    expect(r.calls.some((call) => call.method === 'poly' || call.method === 'circle')).toBe(true);
    const a = firstEmpty(puzzle);
    tapCell(game, size, coordOf(a, size));
    tapPad(game, size, puzzle.solution[a]);
    expect(game.status.value).not.toContain('Case donnée');
    const after = createRecordingRenderer(gameModule.meta.view);
    game.render(after);
    expect(after.texts().filter((text) => /^[1-9]$/.test(text))).toHaveLength(0);
  });
});
