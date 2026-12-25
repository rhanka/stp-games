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

it('keeps every help within a line that can be read at a glance', () => {
  for (const { lesson } of [fr, en]) for (const line of Object.values(lesson).flat()) expect(line.length, line).toBeLessThanOrEqual(60);
});
