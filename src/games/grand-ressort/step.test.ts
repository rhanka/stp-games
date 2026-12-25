import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import { placeHero, readLevel, TILE, tileAt } from '../../platform';
import module from './index';
import { readRound } from './kept';
import { LEVELS } from './levels';
import { reaches, STRETCHES } from './testWays';
import { en, fr, texts } from './texts';
import { createToy, feelOf, stepToy } from './toy';

const PACES = ['calme', 'normal', 'vif'] as const;
const clock = readLevel(LEVELS[1]);
const start = (prepared?: string, allure = 'normal') => module.create({ ...createTestContext({ meta: module.meta, options: { niveau: 'horloge', allure, vue: '2d' } }), prepared });

// The first one alone: every other piece is in whole-empty.test.ts.
it.each(PACES)('the first step of the clock is passed with an empty spring at the pace %s', (pace) => {
  expect(reaches(STRETCHES.find(({ id, part }) => id === 'horloge' && part === 1)!, 0, pace)).toBe(true);
}, 30_000);

/** Written by the game of 0.2.102: at the start before the step, then with the gear on it, then at the first lamp after it and at a later one. */
const OLD = [
  '1 horloge calme -1 96 115 0 0 0100000000000000000000000000000',
  '1 horloge normal -1 98 64 0 0 1000000000000000000000000000000',
  '1 horloge normal -1 97 100 0 0 1100000000000000000000000000000',
  '1 horloge vif -1 96 56 0 0 1000000000000000000000000000000',
  '1 horloge vif -1 94 89 0 0 1100000000000000000000000000000',
  '1 horloge calme 2 94 145 0 0 0110000000000000000000000000000',
  '1 horloge calme 8 87 385 0 0 0110011010000000000000000000000',
  '1 horloge calme 15 100 616 0 0 0110011010011101000000000000000',
  '1 horloge calme 22 94 836 0 0 0110011010011101101000100000000',
  '1 horloge calme 26 87 1068 0 0 0110011010011101101000110110000',
  '1 horloge normal 2 95 125 0 0 1110000000000000000000000000000',
  '1 horloge vif 2 93 112 0 0 1110000000000000000000000000000',
];
it.each(OLD)('takes a round of 0.2.102 up again at its lamp, on a free floor: %s', (text) => {
  const round = readRound(text, LEVELS, readLevel)!;
  expect(round).toMatchObject({ place: 1 });
  const { x, y } = clock.marks[round.lamp] ?? clock.start;
  for (const up of [0, 1]) expect(tileAt(clock, Math.floor(x), Math.round(y) + up) & TILE.solid).toBe(0);
  const game = start(text);
  expect(game.written!.value).toBe(true);
  expect(game.saves!.value).toBe(text);
  for (let i = 0; i < 60; i++) game.update(1 / 60);
  // It stands where it was left, falls nowhere, and loses nothing of what it had.
  expect(game.status.value).not.toBe(texts.back);
  expect(game.saves!.value).toBe(text);
  const state = createToy(clock, round.pace, 1, round.wound);
  placeHero(state, x, y);
  for (let i = 0; i < 60; i++) stepToy(clock, state, { x: 0 }, round.pace, feelOf(round.pace));
  expect(state).toMatchObject({ falls: 0, down: 0, hero: { ground: true } });
  expect(state.hero.x).toBeCloseTo(x, 1);
});

/** A round kept in the clock, and what is said in it: how many times the line came, then whether it is there. */
function play(lamp: number, wound = 0) {
  const game = start(`1 horloge calme ${lamp} ${wound} 60 0 0 ${clock.marks.map((_, i) => (i === lamp ? 1 : 0)).join('')}`, 'calme');
  const shown: boolean[] = [false];
  const wait = (steps: number) => { for (let i = 0; i < steps; i++) { game.update(1 / 60); shown.push(game.hint!.value === texts.lesson.flat[0]); } };
  const press = (action: 'right' | 'left' | 'up', phase: 'down' | 'up') => game.input({ type: 'action', action, phase });
  const hold = (action: 'right' | 'left' | 'up', steps: number) => { press(action, 'down'); wait(steps); press(action, 'up'); };
  return { game, wait, press, hold, times: () => shown.filter((is, i) => is && !shown[i - 1]).length, now: () => shown.at(-1) };
}
const FIRST = clock.marks.findIndex(({ name }) => name === 'lamp');

it('says once in a round how the spring is wound, when it is empty in front of a wall that is too tall for it', () => {
  // At the first lamp, the wall of the first step is behind: three tiles tall on this side.
  const { wait, hold, times, now } = play(FIRST);
  hold('right', 12); hold('up', 5); wait(300);
  expect(times()).toBe(0);
  hold('left', 12); wait(30);
  expect([times(), now()]).toEqual([1, true]);
  wait(6000);
  expect([times(), now()]).toEqual([1, false]);
});

it('takes the line away for good once the spring is wound again', () => {
  const { wait, hold, times, now } = play(FIRST);
  hold('up', 5); wait(60); hold('left', 12); wait(120);
  expect(now()).toBe(true);
  // Into the hole: back at the lamp, the spring is full.
  hold('left', 60); wait(100);
  expect(now()).toBe(false);
  hold('left', 5); wait(6000);
  expect(times()).toBe(1);
});

it('does not say it at the side of the level, nor in front of a step that an empty spring climbs', () => {
  const side = play(-1);
  side.hold('left', 40); side.hold('up', 5); side.wait(3000);
  expect(side.times()).toBe(0);
  const step = play(-1);
  // To the first block, over it, and to the new one at the foot of the wall, where the spring runs down.
  step.press('right', 'down'); step.wait(150); step.hold('up', 26); step.wait(100); step.press('right', 'up'); step.wait(3000);
  expect(step.times()).toBe(0);
  // It was there: with that empty spring, two jumps lead to the lamp.
  step.press('right', 'down');
  for (let i = 0; i < 2; i++) { step.hold('up', 26); step.wait(50); }
  step.wait(60);
  expect(step.game.status.value).toBe(texts.lamp);
});

it('keeps every help within a line that can be read at a glance', () => {
  for (const { lesson } of [fr, en]) for (const line of Object.values(lesson).flat()) expect(line.length, line).toBeLessThanOrEqual(60);
});
