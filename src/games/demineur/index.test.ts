import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import {
  advance,
  createEar,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
  testTheme,
} from '../../core/testing';
import type { Color, Renderer, Theme } from '../../gl/types';
import module, {
  BUBBLE_GAP,
  BUBBLE_TIP_REACH,
  MIN_TEXT_SIZE,
  NUMBER_TEXT_SIZE,
  aimBubblePlacement,
  aimBubbleTip,
  cellAction,
  contrastRatio,
  numberColor,
  revealedBackground,
} from './index';
import {
  LEVELS,
  TOOLBAR_HEIGHT,
  TOOLBAR_X,
  TOOLBAR_Y,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  cellCenter,
  cellRect,
  createBoard,
  generateMines,
  layoutFor,
  nearestCellAt,
  neighborStats,
  neighborsOf,
  placeMines,
  toggleFlag,
  uncover,
} from './rules';
import type { BoardState, LevelId } from './rules';
import { energyOf } from '../../shell/catalogue/organise';

const facile = LEVELS.facile;
const layout = layoutFor(facile);

function makeGame(seed = 7, niveau: LevelId = 'facile'): GameInstance {
  return module.create(createTestContext({ seed, meta: module.meta, options: { niveau } }));
}

function tapCell(game: GameInstance, index: number): void {
  const center = cellCenter(layout, facile.cols, index);
  tap(game, center.x, center.y);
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
const outsideBelow = { x: VIEW_WIDTH + 40, y: VIEW_HEIGHT - 2 } as const;

/** Fill color of a cell in a rendering, from its recorded rect call. */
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

/**
 * Shell scale at a 360x640 window: the canvas gets about 336 x 494 CSS
 * px, so the scale is the smaller of the width and height ratios
 * (about 336/360 in both dimensions for this view).
 */
const SHELL_SCALE = Math.min(336 / VIEW_WIDTH, 494 / VIEW_HEIGHT);

/** The aim bubble's border rect in a rendering, if one is drawn. */
function bubbleRectOf(r: ReturnType<typeof createRecordingRenderer>): { x: number; y: number; width: number; height: number } | null {
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, w, h, , options] = call.args;
    if (options?.radius === 14 && options?.stroke === 3) return { x, y, width: w, height: h };
  }
  return null;
}

/** Distance in CSS px from a finger point to a logical-units rect (0 when inside). */
function fingerDistanceCss(rect: { x: number; y: number; width: number; height: number }, fx: number, fy: number): number {
  const dx = Math.max(rect.x - fx, 0, fx - (rect.x + rect.width));
  const dy = Math.max(rect.y - fy, 0, fy - (rect.y + rect.height));
  return Math.hypot(dx, dy) * SHELL_SCALE;
}

/** Distance in CSS px from a finger point to the bubble's drawn tip point. */
function tipDistanceCss(
  place: ReturnType<typeof aimBubblePlacement>,
  fx: number,
  fy: number,
): number {
  const tip = aimBubbleTip(place, fx, fy);
  return Math.hypot(tip.x - fx, tip.y - fy) * SHELL_SCALE;
}

/** How far above the finger an above bubble's bottom edge must stay so the row above `index` (tip included) stays readable. */
function rowAboveClearanceFor(
  levelLayout: ReturnType<typeof layoutFor>,
  config: (typeof LEVELS)[LevelId],
  finger: { x: number; y: number },
  index: number,
): number {
  const rect = cellRect(levelLayout, config.cols, index);
  const rowAboveTop = rect.y - levelLayout.gap - levelLayout.cell;
  return finger.y - (rowAboveTop - BUBBLE_TIP_REACH - 2);
}

/** True when two logical-units rects overlap with positive area. */
function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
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
    const center = cellCenter(layout, facile.cols, 0);
    game.input({ type: 'pointer', phase: 'down', x: center.x, y: center.y });
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Facile : découvre une case.');
    game.input({ type: 'pointer', phase: 'up', x: center.x, y: center.y });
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

  it('shows an enlarged aim bubble with the action while the finger is down, clear of the finger', () => {
    const game = makeGame(7);
    const start = cellCenter(layout, facile.cols, 0);
    const aimed = cellCenter(layout, facile.cols, 1);
    downAt(game, start.x, start.y);
    moveAt(game, aimed.x, aimed.y);
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    const rect = bubbleRectOf(r);
    expect(rect).not.toBeNull();
    // The bubble label sits inside the bubble, at a legible size.
    const label = renderedTextCalls(game).find(
      (call) =>
        call.value === 'Découvrir' &&
        rect !== null &&
        call.x >= rect.x &&
        call.x <= rect.x + rect.width &&
        call.y >= rect.y &&
        call.y <= rect.y + rect.height,
    );
    expect(label).toBeDefined();
    expect(label?.size).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    expect((label?.size ?? 0) * SHELL_SCALE).toBeGreaterThanOrEqual(12);
    // A magnified copy of the cell sits inside the bubble too.
    const hasMiniCell =
      rect !== null &&
      r.calls.some(
        (call) =>
          call.method === 'rect' &&
          call.args[2] >= 36 &&
          call.args[2] === call.args[3] &&
          call.args[0] >= rect.x &&
          call.args[1] >= rect.y &&
          call.args[0] + call.args[2] <= rect.x + rect.width &&
          call.args[1] + call.args[3] <= rect.y + rect.height,
      );
    expect(hasMiniCell).toBe(true);
    // Top row: the bubble is beside the finger, never under it.
    if (rect) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(VIEW_WIDTH);
      expect(rect.y + rect.height).toBeLessThanOrEqual(VIEW_HEIGHT);
      expect(fingerDistanceCss(rect, aimed.x, aimed.y)).toBeGreaterThanOrEqual(24);
      expect(rect.y + rect.height).toBeLessThanOrEqual(aimed.y);
    }
    upAt(game, aimed.x, aimed.y);
    advance(game, 0.5);
    game.dispose();
    // With the mark tool selected, the bubble announces marking instead.
    const marking = makeGame(7);
    tapSegment(marking, 'mark');
    const other = cellCenter(layout, facile.cols, 2);
    downAt(marking, other.x, other.y);
    const markRectRenderer = createRecordingRenderer(module.meta.view);
    marking.render(markRectRenderer);
    const markRect = bubbleRectOf(markRectRenderer);
    const markLabel = renderedTextCalls(marking).find(
      (call) =>
        call.value === 'Marquer' &&
        markRect !== null &&
        call.x >= markRect.x &&
        call.x <= markRect.x + markRect.width &&
        call.y >= markRect.y &&
        call.y <= markRect.y + markRect.height,
    );
    expect(markLabel).toBeDefined();
    if (markRect) expect(fingerDistanceCss(markRect, other.x, other.y)).toBeGreaterThanOrEqual(24);
    upAt(marking, other.x, other.y);
    marking.dispose();
  });

  it('keeps the aim bubble inside the view and clear of the finger for every cell of every level', () => {
    const r = createRecordingRenderer(module.meta.view);
    // The bubble sizes the drawing can produce, from the widest labels.
    for (const niveau of ['facile', 'moyen', 'difficile'] as LevelId[]) {
      const config = LEVELS[niveau];
      const levelLayout = layoutFor(config);
      const mini = Math.max(36, Math.min(64, levelLayout.cell * 1.9));
      const bubbleH = mini + 44;
      for (const labelText of [
        'Découvrir',
        'Marquer',
        'Ouvrir les voisines',
        'Retirer',
        'Marquée',
        'Marques à poser',
        'Voisins cachés',
        'Case déjà ouverte.',
      ]) {
        const labelWidth = r.measureText(labelText, 15, { weight: 'bold' });
        const bubbleW = Math.ceil(Math.max(mini + 16, labelWidth + 16));
        const compactW = Math.ceil(44 + labelWidth + 24);
        for (let index = 0; index < config.cols * config.rows; index++) {
          const finger = cellCenter(levelLayout, config.cols, index);
          const place = aimBubblePlacement(
            finger.x,
            finger.y,
            bubbleW,
            bubbleH,
            compactW,
            rowAboveClearanceFor(levelLayout, config, finger, index),
          );
          const where = `${niveau} cell ${index} label "${labelText}"`;
          expect(place.x, where).toBeGreaterThanOrEqual(0);
          expect(place.y, where).toBeGreaterThanOrEqual(0);
          expect(place.x + place.width, where).toBeLessThanOrEqual(VIEW_WIDTH);
          expect(place.y + place.height, where).toBeLessThanOrEqual(VIEW_HEIGHT);
          // Never overlapping a circle of 24 CSS px around the finger,
          // tip included.
          expect(fingerDistanceCss(place, finger.x, finger.y), where).toBeGreaterThanOrEqual(24);
          expect(tipDistanceCss(place, finger.x, finger.y), where).toBeGreaterThanOrEqual(24);
          // Never below the contact point.
          expect(place.y + place.height, where).toBeLessThanOrEqual(finger.y);
          if (index === 0) expect(place.beside, where).toBe(true);
          if (index === config.cols * config.rows - 1) expect(place.beside, where).toBe(false);
        }
      }
    }
  });

  it('keeps the bubble and its tip 24 CSS px clear of every aiming finger position, just under the toolbar included', () => {
    const r = createRecordingRenderer(module.meta.view);
    for (const niveau of ['facile', 'moyen', 'difficile'] as LevelId[]) {
      const config = LEVELS[niveau];
      const levelLayout = layoutFor(config);
      const mini = Math.max(36, Math.min(64, levelLayout.cell * 1.9));
      const bubbleH = mini + 44;
      for (const labelText of ['Découvrir', 'Marquer', 'Ouvrir les voisines', 'Case déjà ouverte.', 'Voisins cachés']) {
        const labelWidth = r.measureText(labelText, 15, { weight: 'bold' });
        const bubbleW = Math.ceil(Math.max(mini + 16, labelWidth + 16));
        const compactW = Math.ceil(44 + labelWidth + 24);
        // Sweep every aiming position below the toolbar, not only cell
        // centers: edges of cells and just under the toolbar included.
        for (let fy = TOOLBAR_Y + TOOLBAR_HEIGHT + 1; fy <= VIEW_HEIGHT; fy += 9) {
          for (let fx = 0; fx <= VIEW_WIDTH; fx += 12) {
            const aimed = nearestCellAt(levelLayout, config, fx, fy);
            if (aimed === null) continue;
            const place = aimBubblePlacement(
              fx,
              fy,
              bubbleW,
              bubbleH,
              compactW,
              rowAboveClearanceFor(levelLayout, config, { x: fx, y: fy }, aimed),
            );
            const where = `${niveau} finger (${fx},${fy}) aimed ${aimed} label "${labelText}"`;
            expect(place.x, where).toBeGreaterThanOrEqual(0);
            expect(place.y, where).toBeGreaterThanOrEqual(0);
            expect(place.x + place.width, where).toBeLessThanOrEqual(VIEW_WIDTH);
            expect(place.y + place.height, where).toBeLessThanOrEqual(VIEW_HEIGHT);
            expect(fingerDistanceCss(place, fx, fy), where).toBeGreaterThanOrEqual(24);
            expect(tipDistanceCss(place, fx, fy), where).toBeGreaterThanOrEqual(24);
            expect(place.y + place.height, where).toBeLessThanOrEqual(fy);
          }
        }
      }
    }
  });

  it('keeps the row above the aimed cell readable where the view allows', () => {
    const r = createRecordingRenderer(module.meta.view);
    for (const niveau of ['facile', 'moyen', 'difficile'] as LevelId[]) {
      const config = LEVELS[niveau];
      const levelLayout = layoutFor(config);
      const mini = Math.max(36, Math.min(64, levelLayout.cell * 1.9));
      const bubbleH = mini + 44;
      for (const labelText of ['Découvrir', 'Marquer', 'Ouvrir les voisines', 'Case déjà ouverte.']) {
        const labelWidth = r.measureText(labelText, 15, { weight: 'bold' });
        const bubbleW = Math.ceil(Math.max(mini + 16, labelWidth + 16));
        const compactW = Math.ceil(44 + labelWidth + 24);
        for (let index = config.cols; index < config.cols * config.rows; index++) {
          const finger = cellCenter(levelLayout, config.cols, index);
          const place = aimBubblePlacement(
            finger.x,
            finger.y,
            bubbleW,
            bubbleH,
            compactW,
            rowAboveClearanceFor(levelLayout, config, finger, index),
          );
          const where = `${niveau} cell ${index} label "${labelText}"`;
          const horizontalGap = Math.max(place.x - finger.x, 0, finger.x - (place.x + place.width));
          // Fallback compact bubble over the finger (wide label in the
          // top rows): the view does not allow both, so it is exempt.
          if (place.beside && horizontalGap < BUBBLE_GAP) continue;
          const aboveCell = cellRect(levelLayout, config.cols, index - config.cols);
          const aboveRect = { x: aboveCell.x, y: aboveCell.y, width: aboveCell.size, height: aboveCell.size };
          const bubbleRect = { x: place.x, y: place.y, width: place.width, height: place.height };
          expect(rectsOverlap(bubbleRect, aboveRect), where).toBe(false);
          const tip = aimBubbleTip(place, finger.x, finger.y);
          const tipInsideAbove =
            tip.x > aboveRect.x &&
            tip.x < aboveRect.x + aboveRect.width &&
            tip.y > aboveRect.y &&
            tip.y < aboveRect.y + aboveRect.height;
          expect(tipInsideAbove, where).toBe(false);
        }
      }
    }
  });

  it('aims at the edge cell when the press starts just outside the grid', () => {
    const game = makeGame(7);
    const center = cellCenter(layout, facile.cols, 0);
    tap(game, layout.left - 2, center.y);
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
    const center = cellCenter(layout, facile.cols, 9);
    game.input({ type: 'pointer', phase: 'move', x: center.x, y: center.y });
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
    const center = cellCenter(layout, facile.cols, 0);
    game.input({ type: 'pointer', phase: 'down', x: center.x, y: center.y });
    game.input({ type: 'pointer', phase: 'cancel', x: center.x, y: center.y });
    game.input({ type: 'pointer', phase: 'up', x: center.x, y: center.y });
    advance(game, 0.4);
    expect(game.score.value).toBe(0);
    game.dispose();
  });

  it('does nothing while a finger rests on a cell, then uncovers on release', () => {
    const game = makeGame(7);
    const center = cellCenter(layout, facile.cols, 5);
    game.input({ type: 'pointer', phase: 'down', x: center.x, y: center.y });
    // A finger may rest as long as it likes (time to read the bubble):
    // nothing acts before the release — no mark, no uncover.
    advance(game, 2);
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe('Facile : découvre une case.');
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    const rect = bubbleRectOf(r);
    expect(rect).not.toBeNull();
    if (rect) expect(fingerDistanceCss(rect, center.x, center.y)).toBeGreaterThanOrEqual(24);
    game.input({ type: 'pointer', phase: 'up', x: center.x, y: center.y });
    advance(game, 0.5);
    // The release plays exactly what the bubble announced: uncover.
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    expect(renderedTexts(game)).toContain('Reste : 10');
    game.dispose();
  });

  it('plays the slid-to cell on release after resting elsewhere, with the uncover tool', () => {
    const game = makeGame(7);
    const a = cellCenter(layout, facile.cols, 5);
    const b = cellCenter(layout, facile.cols, 6);
    downAt(game, a.x, a.y);
    advance(game, 1);
    expect(game.score.value).toBe(0);
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    moveAt(game, b.x, b.y);
    advance(game, 1);
    expect(game.score.value).toBe(0);
    expect(renderedTexts(game)).not.toContain('Reste : 9');
    upAt(game, b.x, b.y);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    // The placement matches a first reveal at the slid-to cell (6), only it.
    const mines = replicatedMines(7, 'facile', 6);
    tapCell(game, mines[0]);
    advance(game, 1.5);
    expect(game.outcome.value?.result).toBe('lost');
    game.dispose();
  });

  it('with the mark tool, resting then sliding marks only the release cell', () => {
    const game = makeGame(7);
    tapSegment(game, 'mark');
    const a = cellCenter(layout, facile.cols, 5);
    const b = cellCenter(layout, facile.cols, 6);
    downAt(game, a.x, a.y);
    advance(game, 1);
    // The bubble announces marking, but nothing happens before release.
    expect(renderedTexts(game)).toContain('Reste : 10');
    expect(game.status.value).toBe('Facile : découvre une case.');
    moveAt(game, b.x, b.y);
    advance(game, 1);
    expect(renderedTexts(game)).toContain('Reste : 10');
    upAt(game, b.x, b.y);
    // The release marks cell 6 — exactly what the bubble announced.
    expect(renderedTexts(game)).toContain('Reste : 9');
    expect(game.status.value).toBe('Marque posée sur le champ.');
    tapSegment(game, 'uncover');
    tapCell(game, 6);
    expect(game.status.value).toBe('Case marquée : retire la marque.');
    tapCell(game, 5);
    advance(game, 0.5);
    expect(game.score.value ?? 0).toBeGreaterThan(0);
    game.dispose();
  });

  it('activates a tool button after holding it down', () => {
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

  it('switches tools when the button is touched during preparation', () => {
    const game = makeGame(7);
    // First uncover starts the preparation; no update has run yet.
    tapCell(game, 0);
    expect(game.status.value).toBe('Le champ se prépare…');
    // The tool button shows as pressed while touched — and must work.
    tapSegment(game, 'mark');
    advance(game, 0.5);
    // Preparation done, first cell uncovered. With the mark tool now
    // selected, tapping a hedgehog cell marks it instead of waking it.
    const mines = replicatedMines(7, 'facile', 0);
    tapCell(game, mines[0]);
    expect(renderedTexts(game)).toContain('Reste : 9');
    expect(game.status.value).toBe('Marque posée sur le champ.');
    expect(game.outcome.value).toBeNull();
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

describe('one action for the bubble, the touch release and the keyboard', () => {
  type MatrixState = 'covered' | 'marked' | 'openZero' | 'missing' | 'exact' | 'tooMany' | 'openNoHidden';
  type Effect = 'uncover' | 'chord' | 'mark' | 'unmark' | 'noop';
  interface Expectation {
    bubble: string;
    effect: Effect;
    status?: string;
  }
  const alreadyOpen: Expectation = { bubble: 'Case déjà ouverte.', effect: 'noop', status: 'Case déjà ouverte.' };
  const EXPECTATIONS: Record<MatrixState, Record<'uncover' | 'mark', Expectation>> = {
    covered: {
      uncover: { bubble: 'Découvrir', effect: 'uncover' },
      mark: { bubble: 'Marquer', effect: 'mark' },
    },
    marked: {
      uncover: { bubble: 'Marquée', effect: 'noop', status: 'Case marquée : retire la marque.' },
      mark: { bubble: 'Retirer', effect: 'unmark' },
    },
    openZero: { uncover: alreadyOpen, mark: alreadyOpen },
    missing: {
      uncover: { bubble: 'Marques à poser', effect: 'noop', status: 'Encore des marques à poser.' },
      mark: { bubble: 'Marques à poser', effect: 'noop', status: 'Encore des marques à poser.' },
    },
    exact: {
      uncover: { bubble: 'Ouvrir les voisines', effect: 'chord' },
      mark: { bubble: 'Ouvrir les voisines', effect: 'chord' },
    },
    tooMany: {
      uncover: { bubble: 'Voisins cachés', effect: 'noop', status: 'Ce nombre garde des voisins cachés.' },
      mark: { bubble: 'Voisins cachés', effect: 'noop', status: 'Ce nombre garde des voisins cachés.' },
    },
    openNoHidden: { uncover: alreadyOpen, mark: alreadyOpen },
  };

  function findInMirror(mirror: BoardState, predicate: (index: number) => boolean): number {
    const index = mirror.revealed.findIndex((_, i) => predicate(i));
    expect(index).toBeGreaterThanOrEqual(0);
    return index;
  }

  function safeHiddenNeighbors(mirror: BoardState, index: number): number[] {
    return neighborsOf(facile.cols, facile.rows, index).filter(
      (n) => !mirror.mine[n] && !mirror.revealed[n] && !mirror.flagged[n],
    );
  }

  function findOpenNumber(mirror: BoardState, minSafeHidden: number): number {
    return findInMirror(
      mirror,
      (i) =>
        mirror.revealed[i] &&
        mirror.count[i] > 0 &&
        neighborStats(mirror, i).hidden > 0 &&
        neighborsOf(facile.cols, facile.rows, i).some((n) => mirror.mine[n]) &&
        safeHiddenNeighbors(mirror, i).length >= minSafeHidden,
    );
  }

  function mirrorAfterFirstReveal(): BoardState {
    const mirror = createBoard(facile);
    placeMines(mirror, replicatedMines(7, 'facile', 0));
    uncover(mirror, 0);
    return mirror;
  }

  function flagMineNeighbors(game: GameInstance, mirror: BoardState, target: number): void {
    tapSegment(game, 'mark');
    for (const n of neighborsOf(facile.cols, facile.rows, target)) {
      if (mirror.mine[n]) tapCell(game, n);
    }
  }

  /** A fresh game dealt like seed 7's first reveal at cell 0, driven to `state` by real taps. */
  function setupState(state: MatrixState): { game: GameInstance; target: number } {
    const game = makeGame(7);
    tapCell(game, 0);
    advance(game, 0.6);
    const mirror = mirrorAfterFirstReveal();
    let target: number;
    switch (state) {
      case 'covered':
        target = findInMirror(mirror, (i) => !mirror.revealed[i] && !mirror.mine[i]);
        break;
      case 'marked':
        target = findInMirror(mirror, (i) => mirror.mine[i] && !mirror.revealed[i]);
        tapSegment(game, 'mark');
        tapCell(game, target);
        break;
      case 'openZero':
        target = findInMirror(mirror, (i) => mirror.revealed[i] && mirror.count[i] === 0);
        break;
      case 'missing':
        target = findOpenNumber(mirror, 1);
        break;
      case 'exact':
        target = findOpenNumber(mirror, 1);
        flagMineNeighbors(game, mirror, target);
        break;
      case 'tooMany':
        target = findOpenNumber(mirror, 2);
        flagMineNeighbors(game, mirror, target);
        tapCell(game, safeHiddenNeighbors(mirror, target)[0]);
        break;
      case 'openNoHidden':
        target = findOpenNumber(mirror, 1);
        flagMineNeighbors(game, mirror, target);
        tapSegment(game, 'uncover');
        tapCell(game, target);
        break;
    }
    return { game, target };
  }

  function remainingShown(game: GameInstance): number {
    const text = renderedTexts(game).find((value) => value.startsWith('Reste :'));
    return text === undefined ? Number.NaN : Number.parseInt(text.slice('Reste :'.length), 10);
  }

  const matrixStates: MatrixState[] = ['covered', 'marked', 'openZero', 'missing', 'exact', 'tooMany', 'openNoHidden'];
  for (const state of matrixStates) {
    for (const tool of ['uncover', 'mark'] as const) {
      for (const via of ['touch', 'keyboard'] as const) {
        it(`${state} with the ${tool} tool by ${via} plays exactly what the bubble announces`, () => {
          const { game, target } = setupState(state);
          const expected = EXPECTATIONS[state][tool];
          const scoreBefore = game.score.value;
          const remainingBefore = remainingShown(game);
          const center = cellCenter(layout, facile.cols, target);
          if (via === 'touch') {
            tapSegment(game, tool);
            downAt(game, center.x, center.y);
            // The bubble label is the last text drawn in the frame.
            expect(renderedTexts(game).at(-1)).toBe(expected.bubble);
            upAt(game, center.x, center.y);
          } else {
            // The opposite segment is selected: the keyboard action
            // (primary = uncover tool, secondary = mark tool) is what
            // counts, through the same `cellAction`.
            tapSegment(game, tool === 'uncover' ? 'mark' : 'uncover');
            game.input({ type: 'pointer', phase: 'move', x: center.x, y: center.y });
            press(game, tool === 'uncover' ? 'primary' : 'secondary');
          }
          switch (expected.effect) {
            case 'uncover':
            case 'chord':
              expect(game.score.value ?? 0).toBeGreaterThan(scoreBefore ?? 0);
              break;
            case 'mark':
              expect(game.status.value).toBe('Marque posée sur le champ.');
              expect(remainingShown(game)).toBe(remainingBefore - 1);
              break;
            case 'unmark':
              expect(game.status.value).toBe('Marque retirée.');
              expect(remainingShown(game)).toBe(remainingBefore + 1);
              break;
            case 'noop':
              expect(game.status.value).toBe(expected.status);
              expect(game.score.value).toBe(scoreBefore);
              expect(remainingShown(game)).toBe(remainingBefore);
              expect(game.outcome.value).toBeNull();
              break;
          }
          game.dispose();
        });
      }
    }
  }

  for (const tool of ['uncover', 'mark'] as const) {
    for (const via of ['touch', 'keyboard'] as const) {
      it(`preparation with the ${tool} tool by ${via} does nothing and shows no bubble`, () => {
        const game = makeGame(7);
        tapCell(game, 0);
        expect(game.status.value).toBe('Le champ se prépare…');
        const center = cellCenter(layout, facile.cols, 5);
        if (via === 'touch') {
          tapSegment(game, tool);
          downAt(game, center.x, center.y);
          const r = createRecordingRenderer(module.meta.view);
          game.render(r);
          expect(bubbleRectOf(r)).toBeNull();
          upAt(game, center.x, center.y);
        } else {
          game.input({ type: 'pointer', phase: 'move', x: center.x, y: center.y });
          press(game, tool === 'uncover' ? 'primary' : 'secondary');
        }
        expect(game.status.value).toBe('Le champ se prépare…');
        expect(game.score.value).toBe(0);
        expect(remainingShown(game)).toBe(10);
        // Preparation itself is undisturbed and completes normally.
        advance(game, 0.6);
        expect(game.score.value ?? 0).toBeGreaterThan(0);
        game.dispose();
      });

      it(`end of round with the ${tool} tool by ${via} does nothing and shows no bubble`, () => {
        const game = makeGame(7);
        tapCell(game, 0);
        advance(game, 0.6);
        tapCell(game, replicatedMines(7, 'facile', 0)[0]);
        expect(game.status.value).toBe('Un hérisson se réveille en douceur.');
        expect(game.outcome.value).toBeNull();
        const scoreBefore = game.score.value;
        const center = cellCenter(layout, facile.cols, 5);
        if (via === 'touch') {
          tapSegment(game, tool);
          downAt(game, center.x, center.y);
          const r = createRecordingRenderer(module.meta.view);
          game.render(r);
          expect(bubbleRectOf(r)).toBeNull();
          upAt(game, center.x, center.y);
        } else {
          game.input({ type: 'pointer', phase: 'move', x: center.x, y: center.y });
          press(game, tool === 'uncover' ? 'primary' : 'secondary');
        }
        expect(game.status.value).toBe('Un hérisson se réveille en douceur.');
        expect(game.score.value).toBe(scoreBefore);
        expect(game.outcome.value).toBeNull();
        advance(game, 1.5);
        expect(game.outcome.value?.result).toBe('lost');
        // Once ended, further attempts still change nothing.
        press(game, 'primary');
        press(game, 'secondary');
        expect(game.score.value).toBe(scoreBefore);
        game.dispose();
      });
    }
  }

  it('cellAction returns the same kind and bubble for every tool, cell state and phase', () => {
    const board = mirrorAfterFirstReveal();
    const covered = findInMirror(board, (i) => !board.revealed[i] && !board.mine[i]);
    const mine = findInMirror(board, (i) => board.mine[i] && !board.revealed[i]);
    const openZero = findInMirror(board, (i) => board.revealed[i] && board.count[i] === 0);
    const numberCell = findOpenNumber(board, 2);

    expect(cellAction(board, 'playing', 'uncover', covered)).toEqual({ kind: 'uncover', bubbleLabel: 'Découvrir' });
    expect(cellAction(board, 'playing', 'mark', covered)).toEqual({ kind: 'mark', bubbleLabel: 'Marquer' });
    toggleFlag(board, mine);
    expect(cellAction(board, 'playing', 'uncover', mine)).toEqual({ kind: 'flagged', bubbleLabel: 'Marquée' });
    expect(cellAction(board, 'playing', 'mark', mine)).toEqual({ kind: 'unmark', bubbleLabel: 'Retirer' });
    toggleFlag(board, mine);
    for (const tool of ['uncover', 'mark'] as const) {
      expect(cellAction(board, 'playing', tool, openZero)).toEqual({
        kind: 'alreadyOpen',
        bubbleLabel: 'Case déjà ouverte.',
      });
      expect(cellAction(board, 'playing', tool, numberCell)).toEqual({
        kind: 'missingMarks',
        bubbleLabel: 'Marques à poser',
      });
    }
    for (const n of neighborsOf(facile.cols, facile.rows, numberCell)) {
      if (board.mine[n]) toggleFlag(board, n);
    }
    for (const tool of ['uncover', 'mark'] as const) {
      expect(cellAction(board, 'playing', tool, numberCell)).toEqual({
        kind: 'chord',
        bubbleLabel: 'Ouvrir les voisines',
      });
    }
    toggleFlag(board, safeHiddenNeighbors(board, numberCell)[0]);
    for (const tool of ['uncover', 'mark'] as const) {
      expect(cellAction(board, 'playing', tool, numberCell)).toEqual({
        kind: 'stillHidden',
        bubbleLabel: 'Voisins cachés',
      });
    }
    for (const phase of ['preparing', 'ending', 'ended'] as const) {
      for (const tool of ['uncover', 'mark'] as const) {
        for (const index of [covered, mine, openZero, numberCell]) {
          expect(cellAction(board, phase, tool, index)).toEqual({ kind: 'none', bubbleLabel: '' });
        }
      }
    }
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

  it('draws no text below the legible sizes at the real 360x640 scale', () => {
    // Real scale: 336 x 494 CSS px for the canvas (see SHELL_SCALE).
    expect(MIN_TEXT_SIZE * SHELL_SCALE).toBeGreaterThanOrEqual(12);
    expect(NUMBER_TEXT_SIZE * SHELL_SCALE).toBeGreaterThanOrEqual(16);
    const game = makeGame(7);
    tapCell(game, 0);
    advance(game, 0.6);
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    let smallest = Number.POSITIVE_INFINITY;
    for (const call of r.calls) {
      if (call.method !== 'text') continue;
      const size = call.args[3];
      smallest = Math.min(smallest, size);
      expect(size * SHELL_SCALE).toBeGreaterThanOrEqual(12);
      if (/^\d$/.test(call.args[0])) expect(size).toBeGreaterThanOrEqual(NUMBER_TEXT_SIZE);
    }
    expect(smallest).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    expect(r.texts()).toContain('Découvrir');
    expect(r.texts()).toContain('Marquer');
    game.dispose();
  });

  it('gives every number color 4.5:1 contrast on its cell, light and dark', () => {
    const light = createRecordingRenderer(module.meta.view);
    for (let count = 1; count <= 8; count++) {
      expect(contrastRatio(numberColor(light, count), revealedBackground(light.theme))).toBeGreaterThanOrEqual(4.5);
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
      expect(contrastRatio(numberColor(dark, count), revealedBackground(darkTheme))).toBeGreaterThanOrEqual(4.5);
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
    // number that touches a hedgehog and still hides a safe neighbor.
    const mines = replicatedMines(7, 'facile', 0);
    const mirror = createBoard(facile);
    placeMines(mirror, mines);
    uncover(mirror, 0);
    const target = mirror.revealed.findIndex(
      (isRevealed, index) =>
        isRevealed &&
        mirror.count[index] > 0 &&
        neighborsOf(facile.cols, facile.rows, index).some((n) => mirror.mine[n]) &&
        neighborsOf(facile.cols, facile.rows, index).some((n) => !mirror.mine[n] && !mirror.revealed[n]),
    );
    expect(target).toBeGreaterThanOrEqual(0);

    // No neighboring marks yet: the message asks for marks, not hidden cells.
    tapCell(game, target);
    expect(game.status.value).toBe('Encore des marques à poser.');

    // Flag every neighboring hedgehog, then chord the number open.
    tapSegment(game, 'mark');
    for (const n of neighborsOf(facile.cols, facile.rows, target)) {
      if (mirror.mine[n]) tapCell(game, n);
    }
    tapSegment(game, 'uncover');
    // Resting a long time on the satisfied number (time to read the
    // "Ouvrir les voisines" bubble) must not fire anything: the chord
    // still happens on the release, exactly as announced.
    const scoreBeforeChord = game.score.value;
    const targetCenter = cellCenter(layout, facile.cols, target);
    downAt(game, targetCenter.x, targetCenter.y);
    advance(game, 1);
    expect(game.score.value).toBe(scoreBeforeChord);
    expect(game.status.value).toBe('Marque posée sur le champ.');
    const chordRenderer = createRecordingRenderer(module.meta.view);
    game.render(chordRenderer);
    const chordRect = bubbleRectOf(chordRenderer);
    expect(chordRect).not.toBeNull();
    const chordLabel = renderedTextCalls(game).find(
      (call) =>
        call.value === 'Ouvrir les voisines' &&
        chordRect !== null &&
        call.x >= chordRect.x &&
        call.x <= chordRect.x + chordRect.width &&
        call.y >= chordRect.y &&
        call.y <= chordRect.y + chordRect.height,
    );
    expect(chordLabel).toBeDefined();
    upAt(game, targetCenter.x, targetCenter.y);
    advance(game, 0.3);
    expect(game.score.value ?? 0).toBeGreaterThan(scoreBeforeChord ?? 0);

    // Nothing hidden remains next to it: tapping again must not claim
    // that hidden neighbors are being kept.
    tapCell(game, target);
    expect(game.status.value).toBe('Case déjà ouverte.');
    game.dispose();
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});

it('gives one sound to an opening, however wide, to a mark and to a touch without effect, and lets a hedgehog jump', () => {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 7, meta: module.meta, sound: ear.sound }));
  const mines = replicatedMines(7, 'facile', 0);
  const touch = (index: number) => ear.of(() => {
    tapCell(game, index);
    advance(game, 0.5);
  });
  expect(touch(0), 'the first meadow, once it is ready').toEqual(['card']);
  expect(game.score.value).toBeGreaterThan(1);
  expect(touch(0), 'already open').toEqual(['tap']);
  expect(ear.of(() => tapSegment(game, 'mark'))).toEqual([]);
  expect(touch(mines[0]), 'marked').toEqual(['move']);
  tapSegment(game, 'uncover');
  expect(touch(mines[0]), 'protected by its mark').toEqual(['tap']);
  tapSegment(game, 'mark');
  expect(touch(mines[0]), 'mark taken away').toEqual(['move']);
  tapSegment(game, 'uncover');
  expect(ear.of(() => {
    tapCell(game, mines[0]);
    advance(game, 3);
  }), 'awake').toEqual(['hop']);
  expect(game.outcome.value?.result).toBe('lost');
});
