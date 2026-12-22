import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import {
  advance,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
} from '../../core/testing';
import type { Renderer, Theme } from '../../gl/types';
import module, { NUMBER_TEXT_SIZE, contrastRatio, numberColour, revealedBackground } from './index';
import {
  LEVELS,
  TOOLBAR_HEIGHT,
  TOOLBAR_X,
  TOOLBAR_Y,
  cellCenter,
  generateMines,
  layoutFor,
} from './rules';
import type { LevelId } from './rules';

const facile = LEVELS.facile;
const layout = layoutFor(facile);

function makeGame(seed = 7, niveau: LevelId = 'facile'): GameInstance {
  return module.create(createTestContext({ seed, meta: module.meta, options: { niveau } }));
}

function tapCell(game: GameInstance, index: number): void {
  const centre = cellCenter(layout, facile.cols, index);
  tap(game, centre.x, centre.y);
}

function tapSegment(game: GameInstance, segment: 'uncover' | 'mark'): void {
  const x = TOOLBAR_X + (segment === 'mark' ? 104 + 8 : 0) + 52;
  tap(game, x, TOOLBAR_Y + TOOLBAR_HEIGHT / 2);
}

/** Replays the seeded generation the game performs on the first uncover at `safe`. */
function replicatedMines(seed: number, niveau: LevelId, safe: number): number[] {
  const config = LEVELS[niveau];
  const mines = generateMines(config, safe, createRandom(seed), 5000);
  if (!mines) throw new Error('no solvable placement replicated');
  return mines;
}

function renderedTexts(game: GameInstance): string[] {
  const r = createRecordingRenderer(module.meta.view);
  game.render(r);
  return r.texts();
}

describe('real input order', () => {
  it('acts on release, not on press', () => {
    const game = makeGame(7);
    const centre = cellCenter(layout, facile.cols, 0);
    game.input({ type: 'pointer', phase: 'down', x: centre.x, y: centre.y });
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Facile : découvre une case.');
    game.input({ type: 'pointer', phase: 'up', x: centre.x, y: centre.y });
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    game.dispose();
  });

  it('ignores the swipe reported after the pointer up', () => {
    const game = makeGame(7);
    tapCell(game, 0);
    game.input({ type: 'swipe', direction: 'right' });
    advance(game, 0.5);
    const score = game.score.value;
    expect(score ?? 0).toBeGreaterThan(0);
    game.input({ type: 'swipe', direction: 'down' });
    advance(game, 0.3);
    expect(game.score.value).toBe(score);
    game.dispose();
  });

  it('treats a drag ending in a swipe as no tap at all', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    const end = cellCenter(layout, facile.cols, 20);
    game.input({ type: 'pointer', phase: 'down', x: start.x, y: start.y });
    game.input({ type: 'pointer', phase: 'move', x: end.x, y: end.y });
    game.input({ type: 'pointer', phase: 'up', x: end.x, y: end.y });
    game.input({ type: 'swipe', direction: 'down' });
    advance(game, 0.5);
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Facile : découvre une case.');
    game.dispose();
  });

  it('moves the cursor on a hovering move with no press before it', () => {
    const game = makeGame(7);
    const centre = cellCenter(layout, facile.cols, 9);
    game.input({ type: 'pointer', phase: 'move', x: centre.x, y: centre.y });
    press(game, 'primary');
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    // The placement matches a first reveal at the hovered cell, and only it.
    const mines = replicatedMines(7, 'facile', 9);
    tapCell(game, mines[0]);
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('lost');
    game.dispose();
  });

  it('does nothing after a cancelled press', () => {
    const game = makeGame(7);
    const centre = cellCenter(layout, facile.cols, 0);
    game.input({ type: 'pointer', phase: 'down', x: centre.x, y: centre.y });
    game.input({ type: 'pointer', phase: 'cancel', x: centre.x, y: centre.y });
    game.input({ type: 'pointer', phase: 'up', x: centre.x, y: centre.y });
    advance(game, 0.4);
    expect(game.score.value).toBe(0);
    game.dispose();
  });

  it('marks on a long press and does not also uncover on release', () => {
    const game = makeGame(7);
    const centre = cellCenter(layout, facile.cols, 5);
    game.input({ type: 'pointer', phase: 'down', x: centre.x, y: centre.y });
    advance(game, 0.6);
    expect(renderedTexts(game)).toContain('Reste : 9');
    game.input({ type: 'pointer', phase: 'up', x: centre.x, y: centre.y });
    advance(game, 0.3);
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Marque posée sur le champ.');
    game.dispose();
  });

  it('switches tools with the two-state button, on release', () => {
    const game = makeGame(7);
    tapSegment(game, 'mark');
    tapCell(game, 0);
    expect(renderedTexts(game)).toContain('Reste : 9');
    expect(game.score.value).toBe(0);
    tapSegment(game, 'uncover');
    tapCell(game, 0);
    expect(game.status.value).toBe('Case marquée : retire la marque.');
    tapSegment(game, 'mark');
    tapCell(game, 0);
    expect(renderedTexts(game)).toContain('Reste : 10');
    tapSegment(game, 'uncover');
    tapCell(game, 0);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    game.dispose();
  });

  it('marks at the cursor with the secondary action', () => {
    const game = makeGame(7);
    press(game, 'secondary');
    expect(renderedTexts(game)).toContain('Reste : 9');
    press(game, 'secondary');
    expect(renderedTexts(game)).toContain('Reste : 10');
    game.dispose();
  });
});

describe('full rounds', () => {
  it('wins a whole round by touch alone', () => {
    const game = makeGame(11);
    tapCell(game, 0);
    advance(game, 0.6);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    const mines = new Set(replicatedMines(11, 'facile', 0));
    for (let index = 0; index < facile.cols * facile.rows; index++) {
      if (!mines.has(index)) tapCell(game, index);
    }
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('won');
    expect(game.outcome.value?.score).toBe(facile.cols * facile.rows - facile.mines);
    game.dispose();
  });

  it('wins a whole round by keyboard alone', () => {
    const game = makeGame(13);
    const cols = facile.cols;
    let cursor = Math.floor(facile.rows / 2) * cols + Math.floor(cols / 2);
    const moveTo = (target: number): void => {
      const fromRow = Math.floor(cursor / cols);
      const fromCol = cursor % cols;
      const toRow = Math.floor(target / cols);
      const toCol = target % cols;
      for (let i = fromRow; i < toRow; i++) press(game, 'down');
      for (let i = fromRow; i > toRow; i--) press(game, 'up');
      for (let i = fromCol; i < toCol; i++) press(game, 'right');
      for (let i = fromCol; i > toCol; i--) press(game, 'left');
      cursor = target;
    };

    press(game, 'primary'); // first, safe reveal at the starting cursor
    advance(game, 0.6);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    const mines = new Set(replicatedMines(13, 'facile', cursor));
    for (let index = 0; index < cols * facile.rows; index++) {
      if (mines.has(index)) continue;
      moveTo(index);
      press(game, 'primary');
    }
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('won');
    game.dispose();
  });

  it('holds the outcome until the waking animation has played', () => {
    const game = makeGame(7);
    tapCell(game, 0);
    advance(game, 0.6);
    const mines = replicatedMines(7, 'facile', 0);
    tapCell(game, mines[0]);
    expect(game.outcome.value).toBeNull();
    advance(game, 0.3);
    expect(game.outcome.value).toBeNull();
    advance(game, 1.2);
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.status.value.length).toBeLessThanOrEqual(38);
    game.dispose();
  });
});

describe('contract stability, per level', () => {
  it.each(['facile', 'moyen', 'difficile'] as LevelId[])(
    'renders identically twice and plays generic inputs at %s',
    (niveau) => {
      const game = module.create(createTestContext({ seed: 1, meta: module.meta, options: { niveau } }));
      for (const reducedMotion of [false, true]) {
        const r = createRecordingRenderer({ ...module.meta.view, reducedMotion });
        game.render(r);
        const first = JSON.stringify(r.calls);
        r.reset();
        game.render(r);
        expect(JSON.stringify(r.calls)).toBe(first);
        expect(r.calls.length).toBeGreaterThan(0);
      }
      expect(game.status.value.trim()).not.toBe('');
      for (const action of ['right', 'primary', 'down', 'left', 'up', 'secondary'] as const) {
        if (!game.outcome.value) press(game, action);
        advance(game, 1 / 3);
        expect(game.status.value.length).toBeLessThanOrEqual(38);
      }
      game.render(createRecordingRenderer(module.meta.view));
      game.dispose();
    },
  );
});

describe('legibility', () => {
  it('keeps the initial status on one line', () => {
    const game = makeGame(7);
    expect(game.status.value.length).toBeLessThanOrEqual(38);
    game.dispose();
  });

  it('draws no text below the legible sizes at 360 px wide', () => {
    expect(NUMBER_TEXT_SIZE * (336 / 360)).toBeGreaterThanOrEqual(16);
    const game = makeGame(7);
    tapCell(game, 0);
    advance(game, 0.6);
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    for (const call of r.calls) {
      if (call.method !== 'text') continue;
      const size = call.args[3];
      expect(size * (336 / 360)).toBeGreaterThanOrEqual(12);
      if (/^\d$/.test(call.args[0])) expect(size).toBeGreaterThanOrEqual(NUMBER_TEXT_SIZE);
    }
    expect(r.texts()).toContain('Découvrir');
    expect(r.texts()).toContain('Marquer');
    game.dispose();
  });

  it('gives every number colour 4.5:1 contrast on its cell, light and dark', () => {
    const light = createRecordingRenderer(module.meta.view);
    for (let count = 1; count <= 8; count++) {
      expect(contrastRatio(numberColour(light, count), revealedBackground(light.theme))).toBeGreaterThanOrEqual(4.5);
    }
    const darkTheme: Theme = {
      ...light.theme,
      dark: true,
      background: [0.04, 0.05, 0.07, 1],
      surface: [0.08, 0.09, 0.12, 1],
      raised: [0.12, 0.13, 0.17, 1],
      inverse: [0.92, 0.94, 0.97, 1],
      text: [0.92, 0.94, 0.97, 1],
      textInverse: [0.05, 0.06, 0.08, 1],
      textSecondary: [0.75, 0.78, 0.85, 1],
      textMuted: [0.6, 0.64, 0.72, 1],
    };
    const dark = { theme: darkTheme } as unknown as Renderer;
    for (let count = 1; count <= 8; count++) {
      expect(contrastRatio(numberColour(dark, count), revealedBackground(darkTheme))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
