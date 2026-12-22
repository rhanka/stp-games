import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import {
  advance,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
  testTheme,
} from '../../core/testing';
import type { Color, Renderer, Theme } from '../../gl/types';
import module, { NUMBER_TEXT_SIZE, contrastRatio, numberColour, revealedBackground } from './index';
import {
  LEVELS,
  TOOLBAR_HEIGHT,
  TOOLBAR_X,
  TOOLBAR_Y,
  VIEW_HEIGHT,
  cellCenter,
  cellRect,
  createBoard,
  generateMines,
  layoutFor,
  neighboursOf,
  placeMines,
  uncover,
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

function downAt(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'down', x, y });
}

function moveAt(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'move', x, y });
}

function upAt(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'up', x, y });
}

/** A point well outside the board: sliding there aims at no cell. */
const outsideBelow = { x: 180, y: VIEW_HEIGHT - 2 } as const;

/** Fill colour of a cell in a rendering, from its recorded rect call. */
function cellFillAt(r: ReturnType<typeof createRecordingRenderer>, index: number): Color | undefined {
  const rect = cellRect(layout, facile.cols, index);
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, w, h, color, options] = call.args;
    if (x === rect.x && y === rect.y && w === rect.size && h === rect.size && !options?.stroke) return color;
  }
  return undefined;
}

/** True when the pressed-cell highlight (accent fill at 25%) covers the cell. */
function isHighlighted(r: ReturnType<typeof createRecordingRenderer>, index: number): boolean {
  const rect = cellRect(layout, facile.cols, index);
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, w, h, color] = call.args;
    if (x === rect.x && y === rect.y && w === rect.size && h === rect.size && color[3] === 0.25) return true;
  }
  return false;
}

/** Every text call of one rendering, with its position and size. */
function renderedTextCalls(game: GameInstance): { value: string; x: number; y: number; size: number }[] {
  const r = createRecordingRenderer(module.meta.view);
  game.render(r);
  const out: { value: string; x: number; y: number; size: number }[] = [];
  for (const call of r.calls) {
    if (call.method !== 'text') continue;
    out.push({ value: call.args[0], x: call.args[1], y: call.args[2], size: call.args[3] });
  }
  return out;
}

const darkTheme: Theme = {
  ...testTheme,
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

  it('plays the cell under the finger on release after sliding to correct the aim', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    const end = cellCenter(layout, facile.cols, 1);
    downAt(game, start.x, start.y);
    moveAt(game, end.x, end.y);
    // While the finger is down, the highlight sits on the cell to be played.
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    expect(isHighlighted(r, 1)).toBe(true);
    expect(isHighlighted(r, 0)).toBe(false);
    upAt(game, end.x, end.y);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    // The placement matches a first reveal at the slid-to cell, and only it.
    const mines = replicatedMines(7, 'facile', 1);
    tapCell(game, mines[0]);
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('lost');
    game.dispose();
  });

  it('cancels when the finger slides out of the grid, and ignores the swipe after', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    downAt(game, start.x, start.y);
    moveAt(game, outsideBelow.x, outsideBelow.y);
    // No highlight and no aim bubble while the finger aims at nothing.
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    expect(isHighlighted(r, 0)).toBe(false);
    expect(r.calls.some((call) => call.method === 'text' && call.args[2] > TOOLBAR_Y + TOOLBAR_HEIGHT + 20)).toBe(false);
    upAt(game, outsideBelow.x, outsideBelow.y);
    expect(game.status.value).toBe('Relâche sur une case.');
    game.input({ type: 'swipe', direction: 'down' });
    advance(game, 0.5);
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Relâche sur une case.');
    game.dispose();
  });

  it('plays the final cell after sliding out and back in', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    const end = cellCenter(layout, facile.cols, 3);
    downAt(game, start.x, start.y);
    moveAt(game, outsideBelow.x, outsideBelow.y);
    moveAt(game, end.x, end.y);
    upAt(game, end.x, end.y);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    const mines = replicatedMines(7, 'facile', 3);
    tapCell(game, mines[0]);
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('lost');
    game.dispose();
  });

  it('shows an enlarged aim bubble with the action while the finger is down', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    const aimed = cellCenter(layout, facile.cols, 1);
    downAt(game, start.x, start.y);
    moveAt(game, aimed.x, aimed.y);
    const bubble = renderedTextCalls(game).filter(
      (call) => call.value === 'Découvrir' && call.y > TOOLBAR_Y + TOOLBAR_HEIGHT + 30,
    );
    expect(bubble).toHaveLength(1);
    expect(bubble[0].size * (336 / 360)).toBeGreaterThanOrEqual(12);
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    const hasMiniCell = r.calls.some(
      (call) =>
        call.method === 'rect' &&
        call.args[2] > layout.cell * 1.4 &&
        call.args[2] < 110 &&
        call.args[3] > layout.cell * 1.4 &&
        call.args[1] > TOOLBAR_Y + TOOLBAR_HEIGHT,
    );
    expect(hasMiniCell).toBe(true);
    upAt(game, aimed.x, aimed.y);
    advance(game, 0.5);
    game.dispose();
    // With the mark tool pressed, the bubble announces marking instead.
    const marking = makeGame(7);
    tapSegment(marking, 'mark');
    const other = cellCenter(layout, facile.cols, 2);
    downAt(marking, other.x, other.y);
    const markBubble = renderedTextCalls(marking).filter(
      (call) => call.value === 'Marquer' && call.y > TOOLBAR_Y + TOOLBAR_HEIGHT + 30,
    );
    expect(markBubble).toHaveLength(1);
    upAt(marking, other.x, other.y);
    marking.dispose();
  });

  it('aims at the edge cell when the press starts just outside the grid', () => {
    const game = makeGame(7);
    const centre = cellCenter(layout, facile.cols, 0);
    tap(game, layout.left - 2, centre.y);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    const mines = replicatedMines(7, 'facile', 0);
    tapCell(game, mines[0]);
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('lost');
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

  it('activates a tool button held for a long time', () => {
    const game = makeGame(7);
    const x = TOOLBAR_X + 104 + 8 + 52;
    const y = TOOLBAR_Y + TOOLBAR_HEIGHT / 2;
    downAt(game, x, y);
    advance(game, 0.6);
    upAt(game, x, y);
    tapCell(game, 0);
    expect(renderedTexts(game)).toContain('Reste : 9');
    expect(game.score.value).toBe(0);
    game.dispose();
  });

  it('activates a tool button after a small slide inside it', () => {
    const game = makeGame(7);
    const x = TOOLBAR_X + 104 + 8 + 30;
    const y = TOOLBAR_Y + TOOLBAR_HEIGHT / 2;
    downAt(game, x, y);
    moveAt(game, x + 20, y);
    upAt(game, x + 20, y);
    tapCell(game, 0);
    expect(renderedTexts(game)).toContain('Reste : 9');
    expect(game.score.value).toBe(0);
    game.dispose();
  });

  it('cancels the tool button when the finger slides out of it', () => {
    const game = makeGame(7);
    const markX = TOOLBAR_X + 104 + 8 + 52;
    const uncoverX = TOOLBAR_X + 52;
    const y = TOOLBAR_Y + TOOLBAR_HEIGHT / 2;
    downAt(game, markX, y);
    moveAt(game, uncoverX, y);
    upAt(game, uncoverX, y);
    // Still on the uncover tool: the tap uncovers instead of marking.
    tapCell(game, 0);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    expect(renderedTexts(game)).toContain('Reste : 10');
    game.dispose();
  });

  it('marks the cell where a slid finger comes to rest, never the cells slid through', () => {
    const game = makeGame(7);
    const a = cellCenter(layout, facile.cols, 5);
    const b = cellCenter(layout, facile.cols, 6);
    const c = cellCenter(layout, facile.cols, 7);
    downAt(game, a.x, a.y);
    advance(game, 0.3);
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    moveAt(game, b.x, b.y);
    advance(game, 0.3);
    // 0.6 s since the press, but only 0.3 s resting on this cell: no mark yet.
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    moveAt(game, c.x, c.y);
    advance(game, 0.44);
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    advance(game, 0.1);
    expect(renderedTexts(game)).toContain('Reste : 9');
    upAt(game, c.x, c.y);
    advance(game, 0.2);
    expect(game.score.value).toBe(0);
    // The mark sits on the resting cell (7), not on the slid-through ones.
    tapCell(game, 5);
    advance(game, 1.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    tapCell(game, 7);
    expect(game.status.value).toBe('Case marquée : retire la marque.');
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

  it('tells covered and revealed cells apart at a glance, in light and dark themes', () => {
    const fillRatio = (theme: Theme): number => {
      const coveredGame = makeGame(7);
      const coveredRenderer = createRecordingRenderer(module.meta.view);
      Object.assign(coveredRenderer, { theme });
      coveredGame.render(coveredRenderer);
      const covered = cellFillAt(coveredRenderer, 0);
      coveredGame.dispose();

      const revealedGame = makeGame(7);
      tapCell(revealedGame, 0);
      advance(revealedGame, 0.6);
      const revealedRenderer = createRecordingRenderer(module.meta.view);
      Object.assign(revealedRenderer, { theme });
      revealedGame.render(revealedRenderer);
      const revealed = cellFillAt(revealedRenderer, 0);
      revealedGame.dispose();

      expect(covered).toBeDefined();
      expect(revealed).toBeDefined();
      return contrastRatio(covered as Color, revealed as Color);
    };
    expect(fillRatio(testTheme)).toBeGreaterThanOrEqual(1.35);
    expect(fillRatio(darkTheme)).toBeGreaterThanOrEqual(1.35);
  });

  it('keeps toolbar icons at least 6 units from the button edges', () => {
    const game = makeGame(7);
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const call of r.calls) {
      if (call.method === 'circle') {
        const [, cy, radius, , options] = call.args;
        const lo = cy - radius - (options?.stroke ?? 0) / 2;
        const hi = cy + radius + (options?.stroke ?? 0) / 2;
        if (hi > TOOLBAR_Y && lo < TOOLBAR_Y + TOOLBAR_HEIGHT) {
          top = Math.min(top, lo);
          bottom = Math.max(bottom, hi);
        }
      } else if (call.method === 'line') {
        const [, y1, , y2, width] = call.args;
        const lo = Math.min(y1, y2) - width / 2;
        const hi = Math.max(y1, y2) + width / 2;
        if (hi > TOOLBAR_Y && lo < TOOLBAR_Y + TOOLBAR_HEIGHT) {
          top = Math.min(top, lo);
          bottom = Math.max(bottom, hi);
        }
      } else if (call.method === 'poly') {
        const ys = call.args[0].filter((_, i) => i % 2 === 1);
        const lo = Math.min(...ys);
        const hi = Math.max(...ys);
        if (hi > TOOLBAR_Y && lo < TOOLBAR_Y + TOOLBAR_HEIGHT) {
          top = Math.min(top, lo);
          bottom = Math.max(bottom, hi);
        }
      }
    }
    expect(top).toBeGreaterThanOrEqual(TOOLBAR_Y + 6);
    expect(bottom).toBeLessThanOrEqual(TOOLBAR_Y + TOOLBAR_HEIGHT - 6);
    game.dispose();
  });

  it('reports what an unsatisfied number still needs, and says nothing false about a satisfied one', () => {
    const game = makeGame(7);
    tapCell(game, 0);
    advance(game, 0.6);
    // Mirror the dealt board with the pure rules to pick a revealed
    // number that touches a hedgehog and still hides a safe neighbour.
    const mines = replicatedMines(7, 'facile', 0);
    const mirror = createBoard(facile);
    placeMines(mirror, mines);
    uncover(mirror, 0);
    const target = mirror.revealed.findIndex(
      (isRevealed, index) =>
        isRevealed &&
        mirror.count[index] > 0 &&
        neighboursOf(facile.cols, facile.rows, index).some((n) => mirror.mine[n]) &&
        neighboursOf(facile.cols, facile.rows, index).some((n) => !mirror.mine[n] && !mirror.revealed[n]),
    );
    expect(target).toBeGreaterThanOrEqual(0);

    // No neighbouring marks yet: the message asks for marks, not hidden cells.
    tapCell(game, target);
    expect(game.status.value).toBe('Encore des marques à poser.');

    // Flag every neighbouring hedgehog, then chord the number open.
    tapSegment(game, 'mark');
    for (const n of neighboursOf(facile.cols, facile.rows, target)) {
      if (mirror.mine[n]) tapCell(game, n);
    }
    tapSegment(game, 'uncover');
    tapCell(game, target);
    advance(game, 0.3);

    // Nothing hidden remains next to it: tapping again must not claim
    // that hidden neighbours are being kept.
    tapCell(game, target);
    expect(game.status.value).toBe('Case déjà ouverte.');
    game.dispose();
  });
});
