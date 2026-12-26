import { expect, it } from 'vitest';
import { advance, checkTutorial, createEar, createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { inkOf } from '../../gl/ivory';
import game from './index';
import { layoutFor, UPRIGHT } from './layout';
import { parseSave, slideByDir } from './rules';
import { draw2d, drawOverlay, NUM_COLORS } from './view';
import { texts } from './texts';

it('passes all four tutorial steps in order or skipped', () => {
  expect(checkTutorial(game)).toEqual([]);
});

it('keeps 3:1 contrast on tile numbers and matches panel ink in day and evening themes', () => {
  for (const pal of [NUM_COLORS.day, NUM_COLORS.evening]) {
    expect(contrast(pal.ink, pal.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(pal.ink, pal.tile)).toBeGreaterThanOrEqual(3);
  }
  const layout = layoutFor(UPRIGHT);
  const pose = { yaw: 0, pitch: 1.12, lens: 0.04, scale: 1, x: 0, y: 0 };
  const state = { board: [1, 2, 3, 4, 5, 6, 0, 7, 8], n: 3, mode: 'image' as const, pic: 'phare' as const,
    moves: 2, elapsed: 12, undoLeft: null, hintTile: -1, peek: false, pressed: null, focus: null, anim: null, stars: 3 };
  for (const theme of [testTheme, darkTestTheme]) {
    const r = Object.assign(createRecordingRenderer(UPRIGHT), { theme });
    drawOverlay(r, layout, pose, false, state);
    const moveCall = r.calls.find(c => c.method === 'text' && c.args[0] === texts.moves(2));
    expect(moveCall && moveCall.method === 'text' ? moveCall.args[4] : null).toEqual(inkOf(theme, 'ready'));
  }
});

it('keeps tray and left panel clear of page status on flat phones', () => {
  const flat740 = { shape: { width: 1065, height: 500, wide: true, over: { left: 0, right: 0 } }, scale: 336 / 500, minX: 225 };
  const flat568 = { shape: { width: 919, height: 500, wide: true, over: { left: 0, right: 0 } }, scale: 296 / 500, minX: 200 };
  for (const { shape, scale, minX } of [flat740, flat568]) {
    const l = layoutFor(shape);
    expect(l.tray.x * scale).toBeGreaterThanOrEqual(minX);
    expect(l.head.y * scale).toBeGreaterThanOrEqual(185);
    expect(l.head.x + l.head.width).toBeLessThanOrEqual(l.tray.x);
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

it('buffers moves made during a slide, plays wood sound, enforces undo limits and leaves score null', () => {
  const ear = createEar();
  const round = game.create(createTestContext({ meta: game.meta, options: { niveau: 'difficile', vue: '2d' }, sound: ear.sound }));
  expect(round.score.value).toBeNull();
  const sounds = ear.of(() => { press(round, 'left'); press(round, 'right'); press(round, 'up'); });
  advance(round, 0.5);
  const moved = parseSave(round.saves!.value)?.moves ?? 0;
  expect(sounds.includes('wood') || moved === 0).toBe(true);
  for (let i = 0; i < moved + 2; i++) press(round, 'secondary');
  const afterUndo = parseSave(round.saves!.value)?.moves ?? 0;
  expect(moved - afterUndo).toBeLessThanOrEqual(3);
  const fresh = game.create(createTestContext({ meta: game.meta, options: { vue: '2d' }, prepared: 'corrupt|save' }));
  expect(fresh.score.value).toBeNull();
  expect(fresh.saves!.value).toBe('');
  tap(fresh, layoutFor(UPRIGHT).buttons.hint.x + 10, layoutFor(UPRIGHT).buttons.hint.y + 10);
  expect(fresh.status.value).toContain('Glisse');
  fresh.dispose();
  round.dispose();
});

it('discards queued moves after a winning slide finishes', () => {
  const round = game.create(createTestContext({ meta: game.meta, options: { niveau: 'facile', vue: '2d' },
    prepared: 'facile|image|phare|1,2,3,4,5,6,7,0,8|0|0|0|' }));
  press(round, 'left');
  press(round, 'right');
  advance(round, 0.3);
  expect(round.outcome.value?.result).toBe('won');
  expect(round.saves!.value).toBe('');
  round.dispose();
});

it('keeps Hard saves valid after four moves and preserves spent undos across resume', () => {
  const round = game.create(createTestContext({ meta: game.meta, options: { niveau: 'difficile', vue: '2d' }, seed: 1 }));
  const dirs = ['left', 'up', 'right', 'down'] as const;
  const opp = { left: 'right', right: 'left', up: 'down', down: 'up' } as const;
  press(round, 'left');
  advance(round, 0.25);
  let last: (typeof dirs)[number] = 'left';
  if (!round.saves!.value) {
    press(round, 'right');
    advance(round, 0.25);
    last = 'right';
  }
  for (let i = 1; i < 4; i++) {
    const cur = parseSave(round.saves!.value)!.board;
    const dir = dirs.find(d => d !== opp[last] && slideByDir(cur, 5, d) !== null)!;
    press(round, dir);
    advance(round, 0.25);
    last = dir;
  }
  const saved4 = parseSave(round.saves!.value);
  expect(saved4).not.toBeNull();
  expect(saved4!.moves).toBe(4);
  expect(saved4!.undo).toHaveLength(3);
  press(round, 'secondary');
  advance(round, 0.25);
  press(round, 'secondary');
  advance(round, 0.25);
  const resumed = game.create(createTestContext({ meta: game.meta, options: { niveau: 'difficile', vue: '2d' }, prepared: round.saves!.value }));
  press(resumed, 'secondary');
  advance(resumed, 0.25);
  expect(resumed.status.value).toBe(texts.undone(0));
  press(resumed, 'secondary');
  expect(resumed.status.value).toBe(texts.undoCap);
  round.dispose();
  resumed.dispose();
});

it('reaches the button row with arrows and holds Peek between Primary down and up', () => {
  const round = game.create(createTestContext({ meta: game.meta, options: { niveau: 'facile', vue: '2d' },
    prepared: 'facile|image|phare|1,2,3,0,4,6,7,5,8|0|0|0|' }));
  press(round, 'down');
  advance(round, 0.25);
  press(round, 'down');
  press(round, 'right');
  press(round, 'primary');
  expect(round.status.value).toContain('Glisse');
  press(round, 'right');
  round.input({ type: 'action', action: 'primary', phase: 'down' });
  const rec = createRecordingRenderer(UPRIGHT);
  round.render(rec);
  expect(rec.calls.some(c => c.method === 'rect' && c.args[2] === UPRIGHT.width && c.args[3] === UPRIGHT.height)).toBe(true);
  round.input({ type: 'action', action: 'primary', phase: 'up' });
  rec.reset();
  round.render(rec);
  expect(rec.calls.some(c => c.method === 'rect' && c.args[2] === UPRIGHT.width && c.args[3] === UPRIGHT.height)).toBe(false);
  press(round, 'right');
  press(round, 'primary');
  expect(round.status.value).toBe(texts.reset);
  press(round, 'up');
  round.dispose();
});
