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
import { ROUND_TARGETS, findPath, isValidPath, maxPathLength, neighbours } from './rules';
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
});
