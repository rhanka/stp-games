import { expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { upright, type Box } from '../../tiles/layout';
import game from './index';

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

it('ignores a truncated save and rejects any switch outside the house', () => {
  expect(open('2d', '0/0/0/0').saves!.value).toBe('');
  expect(open('2d', '0/0/0/0/ay').saves!.value).toBe('0/0/0/0/');
});
