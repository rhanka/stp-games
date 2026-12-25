import { expect, it } from 'vitest';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, checkTutorial, createTestContext, press, tap } from '../../core/testing';
import { toldBy, TWO_LINES } from '../../shell/message';
import { type Box, upright } from '../../tiles/layout';
import module from './index';
import { plan } from './layout';
import beach from './parts/plage';
import { texts } from './texts';

const open = (vue = '3d', extra: Partial<GameContext> = {}) =>
  module.create({ ...createTestContext({ meta: module.meta, options: { vue } }), part: beach, ...extra });
const board = plan(upright, 5);
const middle = (b: Box) => [b.x + b.width / 2, b.y + b.height / 2] as const;
const jar = (round: GameInstance, i: number) => tap(round, ...middle(board.spots[i].area));

it('teaches a pour even when earlier steps were skipped', () => {
  expect(checkTutorial(module)).toEqual([]);
});

it.each(['2d', '3d'])('takes the next pour immediately and resumes with undo in %s', vue => {
  const round = open(vue);
  jar(round, 0);
  jar(round, 3);
  jar(round, 2);
  jar(round, 3);
  expect(round.saves?.value).toBe('0/0/0/0323');
  const next = open(vue, { prepared: round.saves?.value });
  press(next, 'secondary');
  expect(next.saves?.value).toBe('0/0/0/03');
  tap(next, ...middle(upright.buttons.again));
  expect(next.saves?.value).toBe('0/0/0/');
});

it('gives the same pour to a drag and the arrow keys, and forgets a cancelled drag', () => {
  const round = open();
  const point = (i: number, phase: 'down' | 'move' | 'up' | 'cancel') => {
    const [x, y] = middle(board.spots[i].area);
    round.input({ type: 'pointer', x, y, phase });
  };
  point(0, 'down');
  point(3, 'move');
  point(3, 'cancel');
  expect(round.saves?.value).toBe('');
  point(0, 'down');
  point(3, 'move');
  point(3, 'up');
  const keys = open();
  press(keys, 'primary');
  press(keys, 'down');
  press(keys, 'primary');
  expect(keys.saves?.value).toBe('0/0/0/03');
  expect(round.saves?.value).toBe(keys.saves?.value);
});

it('warns at the last available pour and takes it back', () => {
  const round = open('2d', { prepared: '0/10/0/1516' });
  const spots = plan(upright, 7).spots;
  for (const i of [1, 5]) tap(round, ...middle(spots[i].area));
  expect(round.status.value).toBe(texts.stuck);
  tap(round, ...middle(upright.buttons.undo));
  expect(round.saves?.value).toBe('0/10/0/1516');
});

it.each(['2d', '3d'])('finishes three levels by hints in %s', vue => {
  const round = open(vue);
  for (let i = 0; i < 50 && !round.outcome.value; i++) {
    tap(round, ...middle(upright.buttons.hint));
    advance(round, 0.6);
  }
  expect(round.outcome.value?.result).toBe('won');
  expect(round.progress?.value.slice(0, 4)).toBe('1110');
});

it('holds the hiss for longer when more sand falls', () => {
  const heard = (prepared?: string) => {
    let frames = 0;
    const round = open('3d', { prepared, hold: () => { frames++; } });
    jar(round, 0);
    jar(round, 3);
    advance(round, 2);
    return frames;
  };
  expect(heard()).toBeGreaterThan(0);
  expect(heard('teach')).toBeGreaterThan(heard());
});

it('only searches on request and proves a dead end even with moves left', () => {
  const round = open('3d', { part: ['dde/ffe/ghhh/h/aaab'], prepared: '0/0/0/23' });
  const initial = round.status.value;
  advance(round, 3);
  expect(round.status.value).toBe(initial);
  tap(round, ...middle(upright.buttons.hint));
  advance(round, 1);
  expect(round.status.value).toBe(texts.lost);
  press(round, 'secondary');
  expect(round.saves?.value).toBe('0/0/0/');
});

it('shows keyboard focus on jars, controls and the map in the page message', () => {
  const round = open('3d', { part: ['ab/+Aeeee/ba//', ...beach.slice(1)] });
  press(round, 'right');
  const message = toldBy(round).status;
  expect(message).toContain(texts.patterns[9]);
  expect(message.length).toBeLessThanOrEqual(TWO_LINES);
  press(round, 'left');
  press(round, 'left');
  expect(toldBy(round).status).toBeTruthy();
  tap(round, ...middle(upright.buttons.map));
  expect(toldBy(round).status).toBe(texts.mapLevel(1, false));
  press(round, 'right');
  expect(toldBy(round).status).toBe(texts.mapLevel(2, false));
});

it('explains a slide between a jar and a button without acting on it', () => {
  const a = board.spots[1].area, b = upright.buttons.undo;
  for (const [start, end] of [[a, b], [b, a]]) {
    const round = open('3d', { prepared: '0/0/0/03' });
    for (const phase of ['down', 'move', 'up'] as const) {
      const [x, y] = middle(phase === 'down' ? start : end);
      round.input({ type: 'pointer', phase, x, y });
    }
    expect(toldBy(round).status).toBe(texts.slide);
    expect(round.saves!.value).toBe('0/0/0/03');
  }
});

it('keeps the legal prefix of a damaged round and its undo history', () => {
  for (const tail of ['2', '?3', '00', 'aa']) {
    const round = open('2d', { prepared: '0/0/1/03' + tail });
    expect(round.saves!.value).toBe('0/0/1/03');
    expect(round.status.value).toBe(texts.damaged);
    press(round, 'secondary');
    expect(round.saves!.value).toBe('0/0/1/');
  }
});

it('keeps every intact completion in its slot when a new puzzle is solved', () => {
  const progress = '1?1' + '0'.repeat(71) + '1';
  expect(module.kept!(progress)).toBe(texts.kept(3, 75));
  expect(module.kept!(progress + '111')).toBe(texts.kept(3, 75));
  expect(module.kept!('1?1')).toBe(texts.kept(2, 75));
  const round = open('3d', { prepared: 'broken', progress, part: [beach[0], 'ab/a/b//', ...beach.slice(2)] });
  expect(round.chapter!.value.count).toBe('2/15');
  expect(round.status.value).toBe(texts.damaged);
  jar(round, 0);
  jar(round, 2);
  advance(round, 2);
  expect(round.progress!.value).toBe('111' + '0'.repeat(71) + '1');
  expect(module.kept!(round.progress!.value)).toBe(texts.kept(4, 75));
});
