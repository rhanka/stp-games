import { expect, it } from 'vitest';
import { advance, createTestContext } from '../../core/testing';
import { readLevel } from '../../platform';
import { explore } from '../../platform/robot';
import module from './index';
import { readBest, readRound, writeBest, writeRound } from './kept';
import { LEVELS } from './levels';
import { createToy, feelOf, stepToy } from './toy';

const context = (more: object = {}, options: Record<string, string> = { niveau: 'etabli', vue: '2d' }) => ({ ...createTestContext({ meta: module.meta, options }), ...more });
const start = (more: object = {}, options?: Record<string, string>) => module.create(context(more, options));
type Game = ReturnType<typeof start>;
const press = (game: Game, action: 'right' | 'up', phase: 'down' | 'up') => game.input({ type: 'action', action, phase });

it('takes a round up again at its last lamp, with its gears, its spring and its time', () => {
  const game = start();
  expect(game.saves!.value).toBe('');
  press(game, 'right', 'down');
  for (let i = 0; i < 900 && !/^1 etabli \d/.test(game.saves!.value); i++) { if (i % 70 === 30) press(game, 'up', 'down'); if (i % 70 === 55) press(game, 'up', 'up'); game.update(1 / 60); }
  const text = game.saves!.value;
  const kept = readRound(text, LEVELS, readLevel)!;
  expect(kept.lamp).toBeGreaterThanOrEqual(0);
  const again = start({ prepared: text });
  expect(again.saves!.value).toBe(text);
  expect(again.written!.value).toBe(true);
  expect(again.chapter!.value.count).toBe(`${kept.taken.filter((is, i) => is && readLevel(LEVELS[0]).marks[i].name === 'piece').length}/30`);
  advance(again, 0.5);
  expect(again.outcome.value).toBeNull();
});

it('starts a new round, and says so, when the kept one is damaged', () => {
  const level = readLevel(LEVELS[0]);
  const lamp = level.marks.findIndex(({ name }) => name === 'lamp');
  const taken = level.marks.map((_, i) => i === lamp);
  const good = writeRound('etabli', { lamp, wound: 0.5, steps: 600, before: 0, got: 0, all: 0, taken });
  expect(readRound(good, LEVELS, readLevel)).toMatchObject({ place: 0, lamp, wound: 0.5, steps: 600 });
  const bad = [good.slice(0, 30), good + '1', good.replace('etabli', 'ailleurs'), good.replace(' 50 ', ' 500 '), good.replace(` ${lamp} `, ' 900 '), good.replace(` ${lamp} `, ` ${lamp + 1} `), '{"a":1}', '[]', good.replace(/^1/, '2'), good.replace(' 0 0 ', ' 9 1 ')];
  for (const prepared of bad) {
    expect(readRound(prepared, LEVELS, readLevel), prepared).toBeNull();
    const game = start({ prepared });
    expect(game.written!.value, prepared).toBe(false);
    expect(game.status.value).toMatch(/illisible|cannot be read/);
    expect(game.saves!.value).toBe('');
    advance(game, 4);
    expect(game.written!.value).toBe(true);
  }
});

it('keeps the best time and the most gears of each level at each pace, and forgets what cannot be read', () => {
  expect(readBest(writeBest({ 'etabli/normal': [1500, 12] }))).toEqual({ 'etabli/normal': [1500, 12] });
  for (const text of ['', undefined, '{', '[1]', 'null', '{"version":2,"best":{"etabli/normal":[1,1]}}', '{"version":1,"best":{"etabli/normal":[0,1],"x":[1,1],"horloge/vif":["a",1],"horloge/calme":[1]}}']) expect(readBest(text)).toEqual({});
  const pace = 'normal';
  const [level, feel] = [readLevel(LEVELS[0]), feelOf(pace)];
  const { run } = explore(level, { feel, from: createToy(level, pace), step: (state, input) => stepToy(level, state, input, pace, feel), key: ({ own }) => Math.floor(own[0] * 2.99), first: true });
  const play = (progress: string) => {
    const game = start({ progress });
    let [right, up] = [false, false];
    const set = (was: boolean, is: boolean, action: 'right' | 'up') => { if (was !== is) press(game, action, is ? 'down' : 'up'); return is; };
    for (const [input, count] of run) { right = set(right, (input.x ?? 0) > 0, 'right'); up = set(up, !!input.jump, 'up'); for (let i = 0; i < count; i++) game.update(1 / 60); }
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
    return game;
  };
  const first = play('');
  const [steps, gears] = readBest(first.progress!.value)['etabli/normal'];
  expect(steps).toBeGreaterThan(600);
  expect(first.outcome.value!.message).not.toMatch(/meilleur|best/i);
  const second = play(first.progress!.value);
  expect(second.progress!.value).toBe(first.progress!.value);
  expect(second.outcome.value!.message).toMatch(/meilleur|best/i);
  expect(readBest(play(writeBest({ 'etabli/normal': [steps + 60, gears + 3] })).progress!.value)).toEqual({ 'etabli/normal': [steps, gears + 3] });
}, 60_000);
