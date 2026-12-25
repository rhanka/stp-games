import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import { placeHero, readLevel, TILE, tileAt } from '../../platform';
import module from './index';
import { readRound } from './kept';
import { LEVELS } from './levels';
import { reaches, STRETCHES } from './testWays';
import { texts } from './texts';
import { createToy, feelOf, stepToy } from './toy';

const PACES = ['calme', 'normal', 'vif'] as const;
const clock = readLevel(LEVELS[1]);
const start = (prepared?: string, allure = 'normal') => module.create({ ...createTestContext({ meta: module.meta, options: { niveau: 'horloge', allure, vue: '2d' } }), prepared });

// The train is searched at the normal pace in levels.test.ts: it takes much longer.
const PIECES = STRETCHES.filter(({ id }) => id !== 'train').flatMap((piece) => PACES.map((pace) => ({ ...piece, pace })));
it.each(PIECES)('$id, piece $part, leads to the next lamp with an empty spring at the pace $pace', (piece) => {
  expect(reaches(piece, 0, piece.pace)).toBe(true);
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

it('says once in a round how the spring is wound, when it is empty in front of a wall', () => {
  const words = texts.lesson.flat[0];
  const marks = clock.marks.map(() => 0).join('');
  const game = start(`1 horloge calme -1 0 60 0 0 ${marks}`, 'calme');
  const press = (action: 'right' | 'up', phase: 'down' | 'up') => game.input({ type: 'action', action, phase });
  const shown: boolean[] = [];
  const play = (steps: number) => { for (let i = 0; i < steps; i++) { game.update(1 / 60); shown.push(game.hint!.value === words); } };
  press('right', 'down'); play(20); press('up', 'down'); play(20); press('up', 'up');
  play(160);
  // On an open floor, nothing is said, even with an empty spring.
  expect(shown).not.toContain(true);
  press('up', 'down'); play(26); press('up', 'up'); play(200);
  // Now it stands at the wall. The spring runs down there.
  press('right', 'up'); play(3000);
  expect(shown.filter((is, i) => is && !shown[i - 1])).toHaveLength(1);
  expect(shown.at(-1)).toBe(false);
});
