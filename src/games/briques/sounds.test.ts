import { expect, it } from 'vitest';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import module from './index';
import type { BrickEvent } from './rules';
import { createSounds } from './sounds';

const at = { x: 0, y: 0, vx: 0, vy: 0 };

it('says the strongest thing of an update, once', () => {
  const ear = createEar();
  const sounds = createSounds(ear.sound);
  const heard = (...events: BrickEvent[]) => ear.of(() => { events.forEach(sounds.hear); sounds.play(); });
  expect(heard({ type: 'noted', what: 'launched' })).toEqual(['flip']);
  expect(heard({ type: 'hit', what: 'paddle', ...at })).toEqual(['flip']);
  expect(heard({ type: 'hit', what: 'rail', ...at }), 'the rails are silent').toEqual([]);
  expect(heard({ type: 'changed', brick: 1, ...at })).toEqual(['bump']);
  expect(heard({ type: 'hit', what: 'rail', ...at }, { type: 'removed', what: 'broken', brick: 1, ...at }, { type: 'removed', what: 'broken', brick: 2, ...at })).toEqual(['bump']);
  expect(heard({ type: 'noted', what: 'ball-lost' })).toEqual(['error']);
  expect(heard({ type: 'removed', what: 'broken', brick: 3, ...at }, { type: 'noted', what: 'cleared' })).toEqual(['step']);
  expect(heard({ type: 'noted', what: 'next-level' }), 'the new garden comes by itself').toEqual([]);
});

it.each(['2d', '3d'])('follows a real round in %s: the launch, the bricks, then the lost ball', (vue) => {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 5, meta: module.meta, options: { vue }, sound: ear.sound }));
  expect(ear.of(() => advance(game, 1)), 'nothing before the launch').toEqual([]);
  expect(ear.of(() => press(game, 'primary'))).toEqual(['flip']);
  expect(ear.of(() => press(game, 'primary')), 'the ball is already gone').toEqual([]);
  // The paddle goes away, so the ball falls.
  game.input({ type: 'action', action: 'left', phase: 'down' });
  const heard = ear.of(() => advance(game, 12));
  expect(heard).toContain('bump');
  expect(heard.filter((effect) => effect === 'error')).toHaveLength(1);
  expect(heard.at(-1)).toBe('error');
});
