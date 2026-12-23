import { expect, it } from 'vitest';
import { placeBoard } from './placeBoard';

// The boards of chess and of draughts, and the buttons of their view as shell.css draws them: at least 44 px high.
const VIEWS = [{ width: 328, height: 428 }, { width: 360, height: 480 }];
const ROW = { width: 312, height: 44 };
const COLUMN = { width: 128, height: 200 };
const largest = (stage: { width: number; height: number }, view: { width: number; height: number }) =>
  Math.min(stage.width / view.width, stage.height / view.height);
/** Stages from a small phone on its side to a large screen. */
const stages = [280, 320, 336, 366, 410, 616, 744, 1000, 1256].flatMap((width) =>
  [230, 330, 410, 460, 486, 494, 560, 650, 780, 1000].map((height) => ({ width, height })));

it('keeps the size of the board on a screen of 360 x 640', () => {
  // The header, the message and the gaps leave 336 x 486 at least.
  for (const height of [486, 494]) {
    const { scale, controls, controlsTop, top } = placeBoard({ width: 336, height }, VIEWS[0], ROW, COLUMN);
    expect(controls).toBe('below');
    expect(scale * 328).toBeCloseTo(336, 6);
    expect(controlsTop).toBeGreaterThanOrEqual(top + 428 * scale);
  }
});

it.each(VIEWS)('keeps the buttons off the board and on the stage, whatever the size: %o', (view) => {
  for (const stage of stages) {
    const { scale, left, top, controls, controlsLeft, controlsTop } = placeBoard(stage, view, ROW, COLUMN);
    const size = controls === 'below' ? ROW : COLUMN;
    const [right, bottom] = [left + view.width * scale, top + view.height * scale];
    const about = JSON.stringify(stage);
    expect(controls === 'below' ? controlsTop - bottom : controlsLeft - right, about).toBeGreaterThanOrEqual(-1e-9);
    for (const value of [left, top, controlsTop, stage.width - right, stage.height - bottom, stage.height - controlsTop - size.height]) {
      expect(value, about).toBeGreaterThanOrEqual(-1e-9);
    }
    if (stage.width >= size.width) expect(controlsLeft + size.width, about).toBeLessThanOrEqual(stage.width + 1e-9);
    // Never smaller than with a row of its own under the stage, as large as without any button when there is room.
    expect(scale, about).toBeGreaterThanOrEqual(largest({ width: stage.width, height: stage.height - ROW.height - 8 }, view) - 1e-9);
    const full = largest(stage, view);
    expect(scale, about).toBeLessThanOrEqual(full + 1e-9);
    const free = Math.max(stage.height - view.height * full - ROW.height, stage.width - view.width * full - COLUMN.width - 8);
    if (free >= 0 && stage.height >= COLUMN.height) expect(scale, about).toBeCloseTo(full, 9);
  }
});

it('leaves the room of a tall phone over the board, where the lamp is, and puts the buttons on the side of a wide screen', () => {
  const tall = placeBoard({ width: 336, height: 650 }, VIEWS[0], ROW, COLUMN);
  expect(tall.top).toBeGreaterThan(150);
  expect(tall.controlsTop - tall.top - 428 * tall.scale).toBeCloseTo(8, 6);
  const wide = placeBoard({ width: 1256, height: 650 }, VIEWS[0], ROW, COLUMN);
  expect(wide).toMatchObject({ controls: 'beside', top: 0 });
  expect(wide.left).toBeCloseTo((1256 - 328 * wide.scale) / 2, 6);
});
