import { expect, it } from 'vitest';
import type { GameShape } from '../../core/contract';
import { createTestContext } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeHero, readLevel } from '../../platform';
import module from './index';
import './later';
import { isDamper, isLid, music } from './music';
import { createToy, feelOf, songOf, stepToy } from './toy';

const level = readLevel(music);
const lamps = [-1, ...level.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []))];

it('has a lamp every 32 tiles at most', () => {
  const places = [level.start.x, ...level.marks.filter(({ name }) => name === 'lamp' || name === 'exit').map(({ x }) => x)];
  for (let i = 1; i < places.length; i++) expect(places[i] - places[i - 1], `lamp ${i}`).toBeLessThanOrEqual(32);
});

it('stops the music at the end of each bar, with every damper up', () => {
  const { every, music: on, runs } = music.hush!;
  const state = createToy(level, 'normal', 1);
  for (let i = 0; i < every * 60; i++) stepToy(level, state, { x: 0 }, 'normal', feelOf('normal'));
  expect(state.own[runs]).toBe(on * 60);
  expect(songOf(music.hush!, every * 60 * 3 + 5)).toBe(on * 60 * 3 + 5);
  for (const one of level.movers!.filter(isDamper)) expect(((on + one.ahead!) / one.every) % 1).toBeLessThan(one.strike![0]);
});

it('closes the lid behind the last lamps, and opens it again after a fall', () => {
  const { x, runs, steps } = music.closing!;
  const state = createToy(level, 'normal', 1);
  const lamp = lamps.at(-1)!;
  placeHero(state, level.marks[lamp].x, level.marks[lamp].y);
  state.lamp = lamp;
  expect(level.marks[lamp].x).toBeGreaterThan(x);
  expect(level.movers!.some(isLid)).toBe(true);
  const [shut, open] = [[] as number[], [] as number[]];
  for (let i = 0; i < steps + 600; i++) { stepToy(level, state, { x: 0 }, 'normal', feelOf('normal')); (state.falls ? open : shut).push(state.own[runs]); }
  expect(Math.max(...shut)).toBeGreaterThan(steps / 2);
  expect(state.falls).toBeGreaterThan(0);
  expect(open).toContain(0);
});

it.each(lamps.flatMap((lamp, i) => [{ lamp, part: i + 1, shape: 'upright' }, { lamp, part: i + 1, shape: 'wide' }]))('is drawn within the budget of a scene at lamp $part, $shape', ({ lamp, shape }) => {
  const view = shape === 'wide' ? { width: 960, height: 600 } : module.meta.view;
  const prepared = `1 boite normal ${lamp} 50 600 0 0 ${level.marks.map((_, i) => (i === lamp ? 1 : 0)).join('')}`;
  const game = module.create({ ...createTestContext({ meta: module.meta, options: { niveau: 'boite', allure: 'normal', vue: '3d' } }), prepared });
  if (shape === 'wide') game.fit?.({ ...view, wide: true, over: { left: 0, right: 0 } } as GameShape);
  game.update(1 / 60);
  const r = createRecordingRenderer3D({ ...view });
  r.record(game);
  const { drawCalls, triangles, still } = r.stats();
  expect(drawCalls).toBeLessThanOrEqual(40);
  expect(triangles - still).toBeLessThanOrEqual(60_000);
  expect(triangles).toBeLessThanOrEqual(80_000);
});
