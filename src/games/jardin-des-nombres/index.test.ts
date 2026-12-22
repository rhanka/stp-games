import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import {
  advance,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
} from '../../core/testing';
import gameModule, {
  BUTTON_CLEAR,
  BUTTON_HINT,
  BUTTON_UNDO,
  TILE_SIZE,
  tileCenter,
} from './index';
import { ROUND_TARGETS, coordOf, findPath, isValidPath, maxPathLength, neighbours } from './rules';
import type { Coord, LevelId } from './rules';

/**
 * Read the board and the target back from what render() draws: tile
 * numbers are single-digit strings drawn in row-major order, and the
 * target is drawn as "Cible : N". At the start of a target the path is
 * empty, so no step badges add extra single-digit strings.
 */
function readBoardAndTarget(game: GameInstance): { board: number[]; target: number } {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  const texts = r.texts();
  const board = texts.filter((text) => /^[1-9]$/.test(text)).slice(0, 25).map(Number);
  const targetText = texts.find((text) => text.startsWith('Cible :'));
  const target = Number(targetText?.replace('Cible :', '').trim());
  return { board, target };
}

function buttonCenter(rect: { x: number; y: number; width: number; height: number }): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function moveTo(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'move', x, y });
}

function downAt(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'down', x, y });
}

function renderedTexts(game: GameInstance): string[] {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  return r.texts();
}

/** A valid path starting at the given tile, within the level length, or null. */
function findPathStartingAt(
  board: readonly number[],
  target: number,
  level: LevelId,
  start: Coord,
): Coord[] | null {
  const limit = maxPathLength(level);
  const path: Coord[] = [start];
  const visited = new Set([start.row * 5 + start.col]);
  const walk = (coord: Coord): Coord[] | null => {
    if (path.length >= 2 && isValidPath(board, path, target, level)) return [...path];
    if (path.length >= limit) return null;
    for (const neighbour of neighbours(coord)) {
      const key = neighbour.row * 5 + neighbour.col;
      if (visited.has(key)) continue;
      visited.add(key);
      path.push(neighbour);
      const found = walk(neighbour);
      if (found) return found;
      path.pop();
      visited.delete(key);
    }
    return null;
  };
  return walk(start);
}

function playFullRound(level: LevelId, seed: number): GameInstance {
  const game = gameModule.create(
    createTestContext({ seed, meta: gameModule.meta, options: { level } }),
  );
  for (let round = 1; round <= ROUND_TARGETS; round++) {
    expect(game.outcome.value).toBeNull();
    const { board, target } = readBoardAndTarget(game);
    expect(board).toHaveLength(25);
    expect(Number.isInteger(target)).toBe(true);
    const solution = findPath(board, target, level);
    expect(solution).not.toBeNull();
    for (const coord of solution as Coord[]) {
      const centre = tileCenter(coord);
      tap(game, centre.x, centre.y);
    }
    advance(game, 1.2);
    if (round < ROUND_TARGETS) {
      expect(game.outcome.value).toBeNull();
    }
  }
  return game;
}

describe('full round through input and update', () => {
  it('finishes after ten targets at Addition jusqu’à 10', () => {
    const game = playFullRound('add10', 7);
    const outcome = game.outcome.value;
    expect(outcome).not.toBeNull();
    expect(outcome?.result).toBe('finished');
    expect(outcome?.score).toBe(game.score.value);
    expect(outcome?.score).toBeGreaterThan(0);
    expect(outcome?.message).toContain('Partie terminée');
  });

  it('finishes after ten targets at Multiplication', () => {
    const game = playFullRound('mult', 11);
    expect(game.outcome.value?.result).toBe('finished');
    expect(game.outcome.value?.score).toBeGreaterThan(0);
  });

  it('still renders after the outcome is set', () => {
    const game = playFullRound('add20', 3);
    const r = createRecordingRenderer(gameModule.meta.view);
    expect(() => game.render(r)).not.toThrow();
    expect(r.calls.length).toBeGreaterThan(0);
  });
});

describe('render', () => {
  it('draws the target, the level, the buttons and 25 tiles', () => {
    const game = gameModule.create(createTestContext({ seed: 5, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const texts = r.texts();
    expect(texts.some((text) => text.startsWith('Cible :'))).toBe(true);
    expect(texts).toContain("Addition jusqu'à 10");
    expect(texts).toContain('Indice');
    expect(texts).toContain('Annuler');
    expect(texts).toContain('Effacer');
    expect(texts.filter((text) => /^[1-9]$/.test(text))).toHaveLength(25);
    expect(r.calls[0]?.method).toBe('clear');
  });

  it('keeps touch targets at least 44 CSS px at 360 px wide', () => {
    // one logical unit is about 328 / view.width CSS px at 360 px wide
    const cssPerUnit = 328 / gameModule.meta.view.width;
    for (const rect of [BUTTON_HINT, BUTTON_UNDO, BUTTON_CLEAR]) {
      expect(rect.height * cssPerUnit).toBeGreaterThanOrEqual(44);
      expect(rect.width * cssPerUnit).toBeGreaterThanOrEqual(44);
    }
    expect(TILE_SIZE * cssPerUnit).toBeGreaterThanOrEqual(44);
  });
});

describe('keyboard and hint button', () => {
  it('moves the cursor to the hinted first tile, adds it with primary and undoes with secondary', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board, target } = readBoardAndTarget(game);
    const hintCentre = buttonCenter(BUTTON_HINT);
    tap(game, hintCentre.x, hintCentre.y);
    expect(game.status.value).toContain('Indice');
    const hintMatch = /ligne (\d+), colonne (\d+)/.exec(game.status.value);
    expect(hintMatch).not.toBeNull();
    const first: Coord = {
      row: Number(hintMatch?.[1]) - 1,
      col: Number(hintMatch?.[2]) - 1,
    };
    // the hinted tile really starts a path that reaches the target
    expect(findPathStartingAt(board, target, 'add10', first)).not.toBeNull();

    press(game, 'primary');
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const expectedEquation = `${board[first.row * 5 + first.col]} = ${board[first.row * 5 + first.col]}`;
    expect(r.texts()).toContain(expectedEquation);

    press(game, 'secondary');
    const afterUndo = createRecordingRenderer(gameModule.meta.view);
    game.render(afterUndo);
    expect(afterUndo.texts()).not.toContain(expectedEquation);
    expect(afterUndo.texts()).toContain('Touche des tuiles voisines');
  });

  it('ignores a non-neighbouring tile and clears the path with Effacer', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const corner = tileCenter({ row: 0, col: 0 });
    const opposite = tileCenter({ row: 4, col: 4 });
    tap(game, corner.x, corner.y);
    tap(game, opposite.x, opposite.y);
    expect(game.status.value).toContain('voisine');
    const clearCentre = buttonCenter(BUTTON_CLEAR);
    tap(game, clearCentre.x, clearCentre.y);
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(r.texts()).toContain('Touche des tuiles voisines');
  });

  it('gives the hint with secondary when the path is empty', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board } = readBoardAndTarget(game);
    press(game, 'secondary');
    expect(game.status.value).toContain('Indice');
    const hintMatch = /ligne (\d+), colonne (\d+)/.exec(game.status.value);
    expect(hintMatch).not.toBeNull();
    const first: Coord = {
      row: Number(hintMatch?.[1]) - 1,
      col: Number(hintMatch?.[2]) - 1,
    };
    press(game, 'primary');
    const value = board[first.row * 5 + first.col];
    expect(renderedTexts(game)).toContain(`${value} = ${value}`);
  });

  it('moves the cursor with the arrow keys', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board } = readBoardAndTarget(game);
    // seed precondition: the mirrored corner holds a different value
    expect(board[0]).not.toBe(board[4]);
    expect(board[0]).not.toBe(board[20]);
    press(game, 'left');
    press(game, 'left');
    press(game, 'up');
    press(game, 'up');
    press(game, 'primary');
    expect(renderedTexts(game)).toContain(`${board[0]} = ${board[0]}`);
  });
});

describe('dragging and hovering', () => {
  it('keeps the tile under a moving finger and completes the path by dragging', () => {
    const game = gameModule.create(
      createTestContext({ seed: 7, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board, target } = readBoardAndTarget(game);
    const solution = findPath(board, target, 'add10') as Coord[];
    const firstCentre = tileCenter(solution[0]);
    downAt(game, firstCentre.x, firstCentre.y);
    moveTo(game, firstCentre.x + 4, firstCentre.y + 3);
    moveTo(game, firstCentre.x - 3, firstCentre.y + 2);
    moveTo(game, firstCentre.x + 2, firstCentre.y - 2);
    const firstValue = board[solution[0].row * 5 + solution[0].col];
    expect(renderedTexts(game)).toContain(`${firstValue} = ${firstValue}`);
    for (const coord of solution.slice(1)) {
      const centre = tileCenter(coord);
      moveTo(game, centre.x, centre.y);
      moveTo(game, centre.x + 3, centre.y - 2);
    }
    expect(game.score.value).toBeGreaterThan(0);
  });

  it('keeps the previous tile when dragging back onto it', () => {
    let game: GameInstance | null = null;
    let board: number[] = [];
    let solution: Coord[] = [];
    for (let seed = 1; seed <= 80 && !game; seed++) {
      const candidate = gameModule.create(
        createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
      );
      const read = readBoardAndTarget(candidate);
      const found = findPath(read.board, read.target, 'add10');
      if (found && found.length >= 3) {
        game = candidate;
        board = read.board;
        solution = found;
      }
    }
    expect(game).not.toBeNull();
    const active = game as GameInstance;
    const firstCentre = tileCenter(solution[0]);
    const secondCentre = tileCenter(solution[1]);
    downAt(active, firstCentre.x, firstCentre.y);
    moveTo(active, secondCentre.x, secondCentre.y);
    moveTo(active, firstCentre.x, firstCentre.y);
    const a = board[solution[0].row * 5 + solution[0].col];
    const b = board[solution[1].row * 5 + solution[1].col];
    const texts = renderedTexts(active);
    expect(texts).toContain(`${a} = ${a}`);
    expect(texts).not.toContain(`${a} + ${b} = ${a + b}`);
  });

  it('ignores mouse hover on the next target after a flower', () => {
    const game = gameModule.create(
      createTestContext({ seed: 7, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board, target } = readBoardAndTarget(game);
    const solution = findPath(board, target, 'add10') as Coord[];
    for (const coord of solution) {
      const centre = tileCenter(coord);
      tap(game, centre.x, centre.y);
    }
    expect(game.score.value).toBeGreaterThan(0);
    advance(game, 1.2);
    expect(game.outcome.value).toBeNull();
    const score = game.score.value;
    const corner = tileCenter({ row: 0, col: 0 });
    moveTo(game, corner.x, corner.y);
    expect(renderedTexts(game)).toContain('Touche des tuiles voisines');
    expect(game.score.value).toBe(score);
  });
});

describe('path limits and refill', () => {
  it('does not flower a single tile worth the target', () => {
    let checked = false;
    for (let seed = 1; seed <= 80 && !checked; seed++) {
      const game = gameModule.create(
        createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
      );
      const { board, target } = readBoardAndTarget(game);
      const index = board.indexOf(target);
      if (index < 0) continue;
      const centre = tileCenter(coordOf(index));
      tap(game, centre.x, centre.y);
      expect(game.status.value).toContain('deux tuiles');
      advance(game, 1.0);
      expect(game.score.value).toBe(0);
      expect(game.outcome.value).toBeNull();
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('does not flower an overshooting path and clears the warning with Effacer', () => {
    let checked = false;
    for (let seed = 1; seed <= 80 && !checked; seed++) {
      const game = gameModule.create(
        createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
      );
      const { board, target } = readBoardAndTarget(game);
      let pair: [Coord, Coord] | null = null;
      for (let row = 0; row < 5 && !pair; row++) {
        for (let col = 0; col < 4 && !pair; col++) {
          if (board[row * 5 + col] + board[row * 5 + col + 1] > target) {
            pair = [{ row, col }, { row, col: col + 1 }];
          }
        }
      }
      if (!pair) continue;
      for (const coord of pair) {
        const centre = tileCenter(coord);
        tap(game, centre.x, centre.y);
      }
      expect(game.status.value).toContain('Trop grand');
      advance(game, 0.7);
      expect(game.score.value).toBe(0);
      const clearCentre = buttonCenter(BUTTON_CLEAR);
      tap(game, clearCentre.x, clearCentre.y);
      expect(game.status.value).not.toContain('Trop grand');
      expect(game.status.value).toContain('Cible');
      expect(renderedTexts(game)).toContain('Touche des tuiles voisines');
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('clears the neighbour warning after a valid neighbouring tile', () => {
    let checked = false;
    for (let seed = 1; seed <= 80 && !checked; seed++) {
      const game = gameModule.create(
        createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
      );
      const { board, target } = readBoardAndTarget(game);
      const neighbour: Coord =
        board[0] + board[1] < target
          ? { row: 0, col: 1 }
          : board[0] + board[5] < target
            ? { row: 1, col: 0 }
            : { row: -1, col: -1 };
      if (neighbour.row < 0) continue;
      const corner = tileCenter({ row: 0, col: 0 });
      const opposite = tileCenter({ row: 4, col: 4 });
      tap(game, corner.x, corner.y);
      tap(game, opposite.x, opposite.y);
      expect(game.status.value).toContain('voisine');
      const centre = tileCenter(neighbour);
      tap(game, centre.x, centre.y);
      expect(game.status.value).not.toContain('Choisis');
      expect(game.status.value).toContain('Cible');
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('refills the flowered tiles with new tiles', () => {
    const game = gameModule.create(
      createTestContext({ seed: 7, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const before = readBoardAndTarget(game);
    const solution = findPath(before.board, before.target, 'add10') as Coord[];
    for (const coord of solution) {
      const centre = tileCenter(coord);
      tap(game, centre.x, centre.y);
    }
    advance(game, 1.2);
    const after = readBoardAndTarget(game);
    expect(after.board).not.toEqual(before.board);
  });

  it('charges points for the hint', () => {
    const seed = 9;
    const probe = gameModule.create(
      createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const { board, target } = readBoardAndTarget(probe);
    const hintCentre = buttonCenter(BUTTON_HINT);
    tap(probe, hintCentre.x, hintCentre.y);
    const hintMatch = /ligne (\d+), colonne (\d+)/.exec(probe.status.value);
    expect(hintMatch).not.toBeNull();
    const first: Coord = {
      row: Number(hintMatch?.[1]) - 1,
      col: Number(hintMatch?.[2]) - 1,
    };
    const path = findPathStartingAt(board, target, 'add10', first) as Coord[];
    const complete = (useHint: boolean): number => {
      const game = gameModule.create(
        createTestContext({ seed, meta: gameModule.meta, options: { level: 'add10' } }),
      );
      if (useHint) tap(game, hintCentre.x, hintCentre.y);
      for (const coord of path) {
        const centre = tileCenter(coord);
        tap(game, centre.x, centre.y);
      }
      return game.score.value ?? 0;
    };
    expect(complete(false) - complete(true)).toBe(30);
  });
});
