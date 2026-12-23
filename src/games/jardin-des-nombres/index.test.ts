import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import type { Theme } from '../../gl/types';
import {
  advance,
  createEar,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
  testTheme,
} from '../../core/testing';
import type { RecordingRenderer } from '../../core/testing';
import gameModule, {
  BOARD_PANEL_WIDTH,
  BOARD_X,
  BOARD_Y,
  BUTTON_CLEAR,
  BUTTON_HINT,
  BUTTON_UNDO,
  CELL_PITCH,
  MIN_TEXT_SIZE,
  TILE_SIZE,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  layoutButton,
  layoutEquation,
  tileCenter,
} from './index';
import { ROUND_TARGETS, coordOf, findPath, isValidPath, maxPathLength, neighbours } from './rules';
import type { Coord, LevelId } from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

type TextCall = Parameters<RecordingRenderer['text']>;

/** Every recorded text call, in drawing order. */
function textCalls(r: RecordingRenderer): TextCall[] {
  return r.calls.flatMap((call) => (call.method === 'text' ? [call.args] : []));
}

/** Horizontal extent [left, right] of a recorded text call. */
function textExtent(r: RecordingRenderer, call: TextCall): { left: number; right: number } {
  const [value, x, , size, , options] = call;
  const width = r.measureText(value, size, options?.weight ? { weight: options.weight } : undefined);
  const align = options?.align ?? 'center';
  if (align === 'left') return { left: x, right: x + width };
  if (align === 'right') return { left: x - width, right: x };
  return { left: x - width / 2, right: x + width / 2 };
}

/** CSS px per logical unit at 360 px across, where the usable width is about 336 px. */
const CSS_PER_UNIT = 336 / VIEW_WIDTH;

/**
 * Read the board and the target back from what render() draws: tile
 * numbers are single-digit strings of tile size drawn in row-major
 * order, and the target number alone is the largest text on screen.
 * At the start of a target the path is empty, so no step badges add
 * extra single-digit strings.
 */
function readBoardAndTarget(game: GameInstance): { board: number[]; target: number } {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  const calls = textCalls(r);
  const board = calls
    .filter(([text, , , size]) => /^[1-9]$/.test(text) && size === 28)
    .slice(0, 25)
    .map(([text]) => Number(text));
  const targetCall = calls
    .filter(([text]) => /^\d+$/.test(text))
    .reduce((largest, call) => (call[3] > largest[3] ? call : largest));
  return { board, target: Number(targetCall[0]) };
}

/** Every recorded text fits the view and renders at at least 12 CSS px at 360x640. */
function expectAllTextsFit(r: RecordingRenderer): void {
  for (const call of textCalls(r)) {
    const [value, , y, size] = call;
    expect(size * CSS_PER_UNIT, `${value} at ${size}`).toBeGreaterThanOrEqual(12);
    const { left, right } = textExtent(r, call);
    expect(left, `${value} left`).toBeGreaterThanOrEqual(0);
    expect(right, `${value} right`).toBeLessThanOrEqual(VIEW_WIDTH);
    expect(y - size / 2, `${value} top`).toBeGreaterThanOrEqual(0);
    expect(y + size / 2, `${value} bottom`).toBeLessThanOrEqual(VIEW_HEIGHT);
  }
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
  it('draws the target number, the level, the buttons and 25 tiles', () => {
    const game = gameModule.create(createTestContext({ seed: 5, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const texts = r.texts();
    expect(texts).toContain('Addition jusqu’à 10');
    expect(texts).toContain('Indice');
    expect(texts).toContain('Annuler');
    expect(texts).toContain('Effacer');
    expect(textCalls(r).filter(([text, , , size]) => /^[1-9]$/.test(text) && size === 28)).toHaveLength(25);
    expect(r.calls[0]?.method).toBe('clear');
  });

  it('keeps touch targets at least 44 CSS px at 360 px wide', () => {
    // one logical unit is about 336 / view.width CSS px at 360 px wide
    const cssPerUnit = 336 / gameModule.meta.view.width;
    for (const rect of [BUTTON_HINT, BUTTON_UNDO, BUTTON_CLEAR]) {
      expect(rect.height * cssPerUnit).toBeGreaterThanOrEqual(44);
      expect(rect.width * cssPerUnit).toBeGreaterThanOrEqual(44);
    }
    expect(TILE_SIZE * cssPerUnit).toBeGreaterThanOrEqual(44);
    // the board panel spans most of the usable width, not half of it
    expect(BOARD_PANEL_WIDTH * cssPerUnit).toBeGreaterThanOrEqual(0.85 * 336);
  });
});

it.each([['add10', 'Ajoute'], ['add20', 'Ajoute'], ['mult', 'Multiplie']])('says at level %s the target, what to do and the two tiles that touch, before any mistake', (level, verb) => {
  for (let seed = 1; seed <= 20; seed++) {
    const game = gameModule.create(createTestContext({ seed, meta: gameModule.meta, options: { level } }));
    const target = /^Cible : (\d+)\. /.exec(game.status.value)?.[1];
    expect(game.status.value).toBe(`Cible : ${target}. ${verb} au moins 2 tuiles qui se touchent.`);
    expect(renderedTexts(game)).toEqual(expect.arrayContaining([target, 'Au moins deux tuiles qui se touchent']));
  }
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
    expect(afterUndo.texts()).toContain('Au moins deux tuiles qui se touchent');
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
    expect(r.texts()).toContain('Au moins deux tuiles qui se touchent');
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
    expect(renderedTexts(game)).toContain('Au moins deux tuiles qui se touchent');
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
      expect(renderedTexts(game)).toContain('Au moins deux tuiles qui se touchent');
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

describe('recorded layout', () => {
  const BUTTONS = [
    { rect: BUTTON_HINT, label: 'Indice' },
    { rect: BUTTON_UNDO, label: 'Annuler' },
    { rect: BUTTON_CLEAR, label: 'Effacer' },
  ];

  it('keeps every button label inside its button, clear of its icon, as a centred group', () => {
    const game = gameModule.create(createTestContext({ seed: 5, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    for (const { rect, label } of BUTTONS) {
      const labelIndex = r.calls.findIndex(
        (call) => call.method === 'text' && call.args[0] === label,
      );
      expect(labelIndex, label).toBeGreaterThanOrEqual(0);
      const labelArgs = (r.calls[labelIndex] as { args: TextCall }).args;
      const { left, right } = textExtent(r, labelArgs);
      // at least 6 units from every button edge (the layout keeps 8)
      expect(left - rect.x, `${label} left padding`).toBeGreaterThanOrEqual(6);
      expect(rect.x + rect.width - right, `${label} right padding`).toBeGreaterThanOrEqual(6);
      // icon calls sit between the button background and its label
      let buttonStart = -1;
      for (let i = labelIndex - 1; i >= 0; i--) {
        const call = r.calls[i];
        if (
          call.method === 'rect' &&
          call.args[0] === rect.x &&
          call.args[1] >= rect.y &&
          call.args[2] === rect.width &&
          call.args[1] + call.args[3] <= rect.y + rect.height &&
          !call.args[5]?.stroke
        ) {
          buttonStart = i;
          break;
        }
      }
      expect(buttonStart, `${label} background`).toBeGreaterThanOrEqual(0);
      const iconXs: number[] = [];
      for (const call of r.calls.slice(buttonStart + 1, labelIndex)) {
        if (call.method === 'poly') {
          call.args[0].forEach((point, index) => {
            if (index % 2 === 0) iconXs.push(point);
          });
        } else if (call.method === 'line') {
          iconXs.push(call.args[0], call.args[2]);
        }
      }
      expect(iconXs.length, `${label} icon`).toBeGreaterThan(0);
      const iconLeft = Math.min(...iconXs);
      const iconRight = Math.max(...iconXs);
      // no icon over the label: a real gap separates them
      expect(left - iconRight, `${label} icon gap`).toBeGreaterThanOrEqual(6);
      // icon, gap and label form one centred group
      const leftPad = iconLeft - rect.x;
      const rightPad = rect.x + rect.width - right;
      expect(Math.abs(leftPad - rightPad), `${label} centring`).toBeLessThanOrEqual(2);
    }
  });

  it('drops the button icon when the group does not fit, never the label', () => {
    const r = createRecordingRenderer(gameModule.meta.view);
    const narrow = { x: 0, y: 0, width: 72, height: 50 };
    const layout = layoutButton(r, narrow, 'Annuler', 'hint');
    expect(layout.iconCenterX).toBeNull();
    expect(layout.labelSize).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    const width = r.measureText('Annuler', layout.labelSize, { weight: 'bold' });
    expect(layout.labelX).toBeGreaterThanOrEqual(6);
    expect(layout.labelX + width).toBeLessThanOrEqual(narrow.width - 6);
    // a roomy button keeps icon and label, centred as one group
    const wide = layoutButton(r, { x: 0, y: 0, width: 110, height: 50 }, 'Annuler', 'hint');
    expect(wide.iconCenterX).not.toBeNull();
    expect(wide.labelSize).toBe(16);
  });

  it('draws the order badge after the cursor frame that surrounds it', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { level: 'add10' } }),
    );
    const centre = tileCenter({ row: 0, col: 0 });
    tap(game, centre.x, centre.y);
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const x = BOARD_X + (CELL_PITCH - TILE_SIZE) / 2;
    const y = BOARD_Y + (CELL_PITCH - TILE_SIZE) / 2;
    const frameIndex = r.calls.findIndex(
      (call) =>
        call.method === 'rect' &&
        call.args[0] === x - 3 &&
        call.args[1] === y - 3 &&
        call.args[2] === TILE_SIZE + 6 &&
        call.args[3] === TILE_SIZE + 6 &&
        call.args[5]?.stroke === 5,
    );
    const badgeIndex = r.calls.findIndex(
      (call) =>
        call.method === 'circle' &&
        call.args[0] === x + TILE_SIZE - 5 &&
        call.args[1] === y + 5 &&
        call.args[2] === 10,
    );
    const badgeTextIndex = r.calls.findIndex(
      (call, index) =>
        index > badgeIndex &&
        call.method === 'text' &&
        call.args[0] === '1' &&
        call.args[3] === MIN_TEXT_SIZE,
    );
    expect(frameIndex).toBeGreaterThanOrEqual(0);
    expect(badgeIndex).toBeGreaterThan(frameIndex);
    expect(badgeTextIndex).toBeGreaterThan(badgeIndex);
  });

  it('draws no score or target wording the shell already shows, target number largest', () => {
    for (const level of ['add10', 'add20', 'mult'] as LevelId[]) {
      const game = gameModule.create(
        createTestContext({ seed: 5, meta: gameModule.meta, options: { level } }),
      );
      const r = createRecordingRenderer(gameModule.meta.view);
      game.render(r);
      const texts = r.texts();
      expect(texts.some((text) => text.includes('Score')), level).toBe(false);
      expect(texts.some((text) => text.includes('Cible')), level).toBe(false);
      const statusTarget = /Cible : (\d+)/.exec(game.status.value)?.[1];
      expect(statusTarget, level).toBeTruthy();
      const calls = textCalls(r);
      const largest = calls.reduce((a, b) => (b[3] > a[3] ? b : a));
      expect(largest[0], level).toBe(statusTarget);
      expect(largest[3], level).toBeGreaterThan(28);
    }
  });

  it('abbreviates a long equation instead of shrinking it under the minimum size', () => {
    const r = createRecordingRenderer(gameModule.meta.view);
    const board = Array.from({ length: 25 }, () => 9);
    const snake: Coord[] = [
      { row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }, { row: 0, col: 3 }, { row: 0, col: 4 },
      { row: 1, col: 4 }, { row: 1, col: 3 }, { row: 1, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 0 },
      { row: 2, col: 0 }, { row: 2, col: 1 },
    ];
    for (const level of ['add20', 'mult'] as LevelId[]) {
      const layout = layoutEquation(r, board, snake, level, level === 'mult' ? 81 : 20);
      expect(layout.text, level).toContain('…');
      expect(layout.size, level).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
      expect(r.measureText(layout.text, layout.size, { weight: 'bold' }), level).toBeLessThanOrEqual(
        VIEW_WIDTH - 24,
      );
    }
    const short = layoutEquation(r, board, snake.slice(0, 2), 'add10', 10);
    expect(short.text).toBe('9 + 9 = 18 — trop grand');
    expect(short.size).toBe(23);
  });

  it('keeps every text inside the view at 12 CSS px or more, in every state', () => {
    for (const level of ['add10', 'add20', 'mult'] as LevelId[]) {
      const game = gameModule.create(
        createTestContext({ seed: 11, meta: gameModule.meta, options: { level } }),
      );
      const r = createRecordingRenderer(gameModule.meta.view);
      game.render(r);
      expectAllTextsFit(r);
      // mid-path: first tile of the solution selected
      const { board, target } = readBoardAndTarget(game);
      const solution = findPath(board, target, level) as Coord[];
      const first = tileCenter(solution[0]);
      tap(game, first.x, first.y);
      const mid = createRecordingRenderer(gameModule.meta.view);
      game.render(mid);
      expectAllTextsFit(mid);
      // completing the path: flower, then fall
      for (const coord of solution.slice(1)) {
        const centre = tileCenter(coord);
        tap(game, centre.x, centre.y);
      }
      expect(game.score.value).toBeGreaterThan(0);
      const flowering = createRecordingRenderer(gameModule.meta.view);
      game.render(flowering);
      expectAllTextsFit(flowering);
      advance(game, 0.6);
      const falling = createRecordingRenderer(gameModule.meta.view);
      game.render(falling);
      expect(falling.texts()).toContain('De nouvelles tuiles tombent.');
      expectAllTextsFit(falling);
    }
    // end of a round
    const done = playFullRound('add10', 7);
    const end = createRecordingRenderer(gameModule.meta.view);
    done.render(end);
    expectAllTextsFit(end);
  });

  it('keeps a long traced path inside the view in Multiplication and addition', () => {
    const snake: Coord[] = [
      { row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }, { row: 0, col: 3 }, { row: 0, col: 4 },
      { row: 1, col: 4 }, { row: 1, col: 3 }, { row: 1, col: 2 }, { row: 1, col: 1 }, { row: 1, col: 0 },
      { row: 2, col: 0 }, { row: 2, col: 1 },
    ];
    for (const level of ['add20', 'mult'] as LevelId[]) {
      let checked = false;
      for (let seed = 1; seed <= 80 && !checked; seed++) {
        const game = gameModule.create(
          createTestContext({ seed, meta: gameModule.meta, options: { level } }),
        );
        for (const coord of snake) {
          const centre = tileCenter(coord);
          tap(game, centre.x, centre.y);
        }
        if ((game.score.value ?? 0) > 0) continue; // flowered on the way: try another seed
        const r = createRecordingRenderer(gameModule.meta.view);
        game.render(r);
        expect(r.texts().some((text) => text.includes('…')), level).toBe(true);
        expectAllTextsFit(r);
        checked = true;
      }
      expect(checked, level).toBe(true);
    }
  });

  it('still lays out every text with the dark theme', () => {
    const game = gameModule.create(createTestContext({ seed: 5, meta: gameModule.meta }));
    const centre = tileCenter({ row: 2, col: 2 });
    tap(game, centre.x, centre.y);
    const r = createRecordingRenderer(gameModule.meta.view);
    (r as unknown as { theme: Theme }).theme = {
      ...testTheme,
      dark: true,
      background: [0.05, 0.05, 0.08, 1],
      text: [0.95, 0.95, 0.95, 1],
    };
    expect(() => game.render(r)).not.toThrow();
    expectAllTextsFit(r);
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(gameModule).meta)).toBe('calm');
});

it('gives one sound to each tile, to a path taken back, to a mistake and to a flower', () => {
  const ear = createEar();
  const game = gameModule.create(createTestContext({ seed: 3, meta: gameModule.meta, sound: ear.sound }));
  const { board, target } = readBoardAndTarget(game);
  const path = findPath(board, target, 'add10')!;
  const touch = ({ x, y }: { x: number; y: number }) => ear.of(() => tap(game, x, y));
  const button = ({ x, y, width, height }: typeof BUTTON_UNDO) => touch({ x: x + width / 2, y: y + height / 2 });
  expect(button(BUTTON_CLEAR), 'nothing to clear').toEqual([]);
  expect(button(BUTTON_HINT)).toEqual([]);
  expect(touch(tileCenter(path[0]))).toEqual(['move']);
  const far = { row: path[0].row < 2 ? 4 : 0, col: path[0].col };
  expect(touch(tileCenter(far)), 'not a neighbour').toEqual(['tap']);
  button(BUTTON_CLEAR);
  expect(ear.of(() => {
    game.input({ type: 'pointer', phase: 'down', ...tileCenter(path[0]) });
    for (let i = 0; i < 5; i++) game.input({ type: 'pointer', phase: 'move', ...tileCenter(far) });
    game.input({ type: 'pointer', phase: 'up', ...tileCenter(far) });
  }), 'a finger that slides over it').toEqual(['move']);
  button(BUTTON_CLEAR);
  touch(tileCenter(path[0]));
  expect(button(BUTTON_UNDO)).toEqual(['card']);
  path.forEach((tile, i) => expect(touch(tileCenter(tile))).toEqual([i === path.length - 1 ? 'pickup' : 'move']));
  expect(ear.of(() => { advance(game, 3); }), 'the new tiles').toEqual([]);

  const next = readBoardAndTarget(game);
  const at = ({ row, col }: Coord) => next.board[row * 5 + col];
  const [first, second] = next.board.map((_, index) => coordOf(index))
    .flatMap((one) => neighbours(one).map((other) => [one, other] as const))
    .find(([one, other]) => at(one) < next.target && at(one) + at(other) > next.target)!;
  expect(touch(tileCenter(first))).toEqual(['move']);
  expect(touch(tileCenter(second)), 'too much').toEqual(['tap']);
});
