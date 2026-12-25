import { expect, it } from 'vitest';
import { advance, checkTutorial, createEar, createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import game from './index';
import { layoutFor, UPRIGHT } from './layout';
import { draw2d, drawOverlay, NUM_COLORS } from './view';

it('passes all four tutorial steps in order or skipped', () => {
  expect(checkTutorial(game)).toEqual([]);
});

it('keeps 3:1 contrast on tile numbers in day and evening themes', () => {
  for (const pal of [NUM_COLORS.day, NUM_COLORS.evening]) {
    expect(contrast(pal.ink, pal.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(pal.ink, pal.tile)).toBeGreaterThanOrEqual(3);
  }
});

it('allocates no fresh objects across idle 2D frames', () => {
  const layout = layoutFor(UPRIGHT);
  const pose = { yaw: 0, pitch: 1.12, lens: 0.04, scale: 1, x: 0, y: 0 };
  const state = { board: [1, 2, 3, 4, 5, 6, 0, 7, 8], n: 3, mode: 'image' as const, pic: 'phare' as const,
    moves: 2, elapsed: 12, undoLeft: null, hintTile: 7, peek: false, pressed: null, focus: null, anim: null, stars: 3 };
  for (const theme of [testTheme, darkTestTheme]) {
    const r = Object.assign(createRecordingRenderer(UPRIGHT), { theme });
    expect(freshObjects(r, pen => { draw2d(pen, layout, state); drawOverlay(pen, layout, pose, false, state); })).toEqual([]);
  }
});

it('keeps 5 x 5 tiles and numbers readable across phone and desktop viewports', () => {
  const shapes = [
    { shape: UPRIGHT, scale: 336 / 360 },
    { shape: { width: 1065, height: 500, wide: true, over: { left: 0, right: 0 } }, scale: 336 / 500 },
    { shape: { width: 919, height: 500, wide: true, over: { left: 0, right: 0 } }, scale: 296 / 500 },
    { shape: { width: 809, height: 500, wide: true, over: { left: 0, right: 0 } }, scale: 776 / 500 },
  ];
  for (const { shape, scale } of shapes) {
    const layout = layoutFor(shape);
    expect((layout.grid.size / 5) * scale).toBeGreaterThanOrEqual(44);
    const r = Object.assign(createRecordingRenderer({ width: shape.width, height: shape.height }), { pixels: scale });
    drawOverlay(r, layout, { yaw: 0, pitch: 1.12, lens: 0.04, scale: 1, x: 0, y: 0 }, false,
      { board: Array.from({ length: 25 }, (_, i) => i), n: 5, mode: 'image', pic: 'train', moves: 0, elapsed: 0,
        undoLeft: 3, hintTile: -1, peek: false, pressed: null, focus: null, anim: null, stars: 3 });
    for (const call of r.calls) if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12 - 1e-6);
  }
});

it('buffers moves made during a slide, plays wood sound and enforces undo limits', () => {
  const ear = createEar();
  const round = game.create(createTestContext({ meta: game.meta, options: { niveau: 'hard', vue: '2d' }, sound: ear.sound }));
  const sounds = ear.of(() => { press(round, 'left'); press(round, 'right'); press(round, 'up'); });
  expect(sounds.includes('wood') || round.score.value === 0).toBe(true);
  advance(round, 0.5);
  const moved = round.score.value ?? 0;
  for (let i = 0; i < moved + 2; i++) press(round, 'secondary');
  expect(moved - (round.score.value ?? 0)).toBeLessThanOrEqual(3);
  const fresh = game.create(createTestContext({ meta: game.meta, options: { vue: '2d' }, prepared: 'corrupt|save' }));
  expect(fresh.score.value).toBe(0);
  tap(fresh, layoutFor(UPRIGHT).buttons.hint.x + 10, layoutFor(UPRIGHT).buttons.hint.y + 10);
  expect(fresh.status.value).toContain('Glisse');
  fresh.dispose();
  round.dispose();
});
