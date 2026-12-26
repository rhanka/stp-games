import { expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { placeWide } from '../../shell/placeBoard';
import { upright, type Box } from '../../tiles/layout';
import game from './index';
import { C } from './view2d';

const open = (vue = '3d', prepared?: string) => game.create(createTestContext({ meta: game.meta, options: { vue }, prepared }));
const center = (b: Box) => [b.x + b.width/2, b.y + b.height/2] as const;
const corner = center(game.meta.tutorial![0].target!);
const middle = center(game.meta.tutorial![4].target!);

it('can play every tutorial step after skipping any earlier ones', () => {
  expect(checkTutorial(game)).toEqual([]);
});

it('keeps two releases even if one solves the house while the other is held', () => {
  const round = open();
  const touch = (finger: 0 | 1, phase: 'down' | 'up') => {
    const [x, y] = finger ? corner : middle;
    round.input({ type: 'pointer', finger, phase, x, y });
  };
  touch(0, 'down');
  touch(1, 'down');
  touch(0, 'up');
  advance(round, 2);
  touch(1, 'up');
  touch(1, 'up');
  expect(round.saves!.value).toBe('0/0/0/0/ea');
  const resumed = open('2d', round.saves!.value);
  press(resumed, 'secondary');
  expect(resumed.saves!.value).toBe('0/0/0/0/e');
  press(resumed, 'secondary');
  expect(resumed.saves!.value).toBe('0/0/0/0/');
});

it('counts a double tap twice, cancels a drag and can start over', () => {
  const round = open();
  tap(round, ...middle);
  advance(round, 0.1);
  tap(round, ...middle);
  expect(round.saves!.value).toBe('0/0/0/0/ee');
  for (const phase of ['down', 'move', 'up'] as const) {
    const [x, y] = phase === 'move' ? middle : corner;
    round.input({ type: 'pointer', phase, x, y });
  }
  expect(round.saves!.value).toBe('0/0/0/0/ee');
  tap(round, ...center(upright.buttons.again));
  expect(round.saves!.value).toBe('0/0/0/0/');
});

it('shows the same hint, plays a whole stage and keeps the scene under the controls', () => {
  const rounds = ['2d', '3d'].map(vue => open(vue, '0/0/0/0/'));
  for (let level = 0; level < 3; level++) {
    for (const round of rounds) tap(round, ...center(upright.buttons.hint));
    expect(rounds[0].status.value).toBe(rounds[1].status.value);
    for (const [i, round] of rounds.entries()) {
      const r = createRecordingRenderer(game.meta.view);
      round.render(r);
      expect(r.calls.some(c => c.method === 'clear')).toBe(i === 0);
      tap(round, ...center(upright.buttons.hint));
      advance(round, 2);
      if (level < 2) press(round, 'primary');
    }
  }
  expect(rounds[0].outcome.value?.result).toBe('won');
  expect(rounds[0].outcome.value).toEqual(rounds[1].outcome.value);
});

it('shows status messages on wide screens instead of hiding them', () => {
  const round = open('3d');
  round.fit!(placeWide({ width: 1256, height: 776 }, 540, null).shape);
  expect(round.status.value).not.toBe('');
  expect(round.written!.value).toBe(false);
});

it('refuses damaged, inconsistent or newer saves without writing them back', () => {
  const bad = ['0/0/0/0', '0/0/0/0/ay', '0/0/0/1/ay', '0/0/0/0/a/extra', 'v2/0/0/0/0/a', '0/0/6/0/', '0/2/0/0/', '89/0/0/0/'];
  for (const text of bad) expect(open('2d', text).saves!.value).toBe('');
  const dailyBad = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', partie: 'jour' }, prepared: '2026-02-31/0/0/0/' }));
  expect(dailyBad.saves!.value).toBe('');
});

it('does not skip the win pause when a second finger is released late', () => {
  const round = open('2d', '0/0/0/0/');
  const hintBtn = center(upright.buttons.hint);
  round.input({ type: 'pointer', finger: 0, phase: 'down', x: middle[0], y: middle[1] });
  round.input({ type: 'pointer', finger: 1, phase: 'down', x: hintBtn[0], y: hintBtn[1] });
  round.input({ type: 'pointer', finger: 0, phase: 'up', x: middle[0], y: middle[1] });
  advance(round, 2);
  round.input({ type: 'pointer', finger: 1, phase: 'cancel', x: hintBtn[0], y: hintBtn[1] });
  advance(round, 1 / 60);
  press(round, 'primary');
  expect(round.chapter!.value.count).toBe('1/90');
});

it('keeps hint penalty on restart and clears focus before undo', () => {
  const fresh = open('2d', '0/0/0/0/');
  const before = fresh.status.value;
  tap(fresh, ...center(upright.buttons.again));
  expect(fresh.status.value).toBe(before);
  press(fresh, 'secondary');
  expect(fresh.status.value).not.toBe(before);

  const helped = open('2d', '0/0/0/0/');
  tap(helped, ...center(upright.buttons.hint));
  tap(helped, ...corner);
  tap(helped, ...center(upright.buttons.again));
  expect(helped.saves!.value).toBe('0/0/0/1/');

  const focused = open('2d', '0/0/0/0/');
  tap(focused, ...corner);
  press(focused, 'down');
  press(focused, 'down');
  press(focused, 'down');
  press(focused, 'secondary');
  expect(focused.saves!.value).toBe('0/0/0/0/a');

});

it('keeps the hint button at least 44 px high in compact landscape with no overlay', () => {
  for (const [width, height] of [[568, 320], [544, 296]]) {
    const place = placeWide({ width, height }, 540, null, false);
    const round = open('2d', '0/0/0/0/');
    round.fit!(place.shape);
    tap(round, place.shape.width - 50, 362);
    expect(round.saves!.value).toBe('0/0/0/1/');
    expect(82 * place.scale).toBeGreaterThanOrEqual(44);
  }
});

it('waits until every curtain is closed before showing the win card', () => {
  const round = open('2d', '0/0/0/0/');
  tap(round, ...middle);
  advance(round, 0.05);
  tap(round, ...middle);
  advance(round, 0.05);
  tap(round, ...middle);
  advance(round, 1.55);
  press(round, 'primary');
  expect(round.chapter!.value.count).toBe('1/90');
  advance(round, 1.5);
  press(round, 'primary');
  expect(round.chapter!.value.count).toBe('2/90');
});

it('keeps a held window press across a harmless key or resize and never counts it twice', () => {
  for (const interrupt of [
    (r: ReturnType<typeof open>) => press(r, 'right'),
    (r: ReturnType<typeof open>) => r.fit!({ width: 360, height: 528, wide: false, over: { left: 0, right: 0 } }),
  ]) {
    const held = open('2d', '0/0/0/0/');
    held.input({ type: 'pointer', finger: 0, phase: 'down', x: corner[0], y: corner[1] });
    interrupt(held);
    held.input({ type: 'pointer', finger: 0, phase: 'up', x: corner[0], y: corner[1] });
    held.input({ type: 'pointer', finger: 0, phase: 'up', x: corner[0], y: corner[1] });
    expect(held.saves!.value).toBe('0/0/0/0/a');
  }
  const changed = open('2d', '0/0/0/0/');
  changed.input({ type: 'pointer', finger: 0, phase: 'down', x: corner[0], y: corner[1] });
  press(changed, 'primary');
  changed.input({ type: 'pointer', finger: 0, phase: 'up', x: corner[0], y: corner[1] });
  expect(changed.saves!.value).toBe('0/0/0/0/e');
  const moved = open('2d', '0/0/0/0/');
  moved.input({ type: 'pointer', finger: 0, phase: 'down', x: corner[0], y: corner[1] });
  moved.fit!(placeWide({ width: 716, height: 336 }, 540, null).shape);
  moved.input({ type: 'pointer', finger: 0, phase: 'up', x: corner[0], y: corner[1] });
  expect(moved.saves!.value).toBe('0/0/0/0/');
});

it('keeps the touch preview unchanged when an arrow key moves focus', () => {
  const round = open('2d', '0/0/0/0/');
  round.input({ type: 'pointer', finger: 0, phase: 'down', x: corner[0], y: corner[1] });
  const mintCircles = (r: ReturnType<typeof createRecordingRenderer>) =>
    r.calls.filter(c => c.method === 'circle' && c.args[3] === C.mint).map(c => c.args.slice(0, 3));
  const before = createRecordingRenderer(game.meta.view);
  round.render(before);
  press(round, 'right');
  const after = createRecordingRenderer(game.meta.view);
  round.render(after);
  expect(mintCircles(after)).toEqual(mintCircles(before));
  expect(after.calls.length).toBe(before.calls.length);
});

it('keeps the moon eyes closed once they finish closing after quick taps', () => {
  const round = open('2d', '0/0/0/0/');
  tap(round, ...middle);
  advance(round, 0.05);
  tap(round, ...middle);
  advance(round, 0.05);
  tap(round, ...middle);
  const eyeWidth = () => {
    const r = createRecordingRenderer(game.meta.view);
    round.render(r);
    return r.calls.find(c => c.method === 'line' && c.args[5] === C.wood)!.args[4] as number;
  };
  let best = Infinity;
  for (let i = 0; i < 120; i++) {
    advance(round, 1 / 60);
    const width = eyeWidth();
    expect(width).toBeLessThanOrEqual(best + 1e-6);
    best = Math.min(best, width);
  }
  expect(best).toBe(2);
});
