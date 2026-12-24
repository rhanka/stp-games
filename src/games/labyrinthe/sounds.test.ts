import { expect, it, vi } from 'vitest';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import type { World } from './rules';

/** The world of the last game, to place things in it. */
const last = vi.hoisted(() => ({ world: null as unknown }));
vi.mock('./rules', async (original) => {
  const rules = await original<typeof import('./rules')>();
  return { ...rules, createWorld: (...args: Parameters<typeof rules.createWorld>) => (last.world = rules.createWorld(...args)) };
});

function start() {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 3, meta: module.meta, options: { niveau: 'moyen' }, sound: ear.sound }));
  const world = last.world as World;
  // The first picture, on a device that is known: nobody has to wait.
  createRecordingRenderer3D(module.meta.view).record(game);
  expect(ear.of(() => { press(game, 'primary'); advance(game, 0.1); }), 'a start and the lights are silent').toEqual([]);
  return { ear, game, world };
}

it('is heard at a flower, then when the moths stir, once', () => {
  const { ear, game, world } = start();
  world.bonuses.fill(true);
  expect(ear.of(() => { while (world.bonusTimeLeft === 0) advance(game, 1 / 60); })).toEqual(['pickup']);
  world.bonuses.fill(false);
  expect(ear.of(() => advance(game, 3))).toEqual([]);
  expect(ear.of(() => advance(game, 2))).toEqual(['warn']);
});

it('is heard when a moth catches the firefly', () => {
  const { ear, game, world } = start();
  const heard = ear.of(() => {
    for (let i = 0; i < 60 && world.phase === 'playing'; i++) {
      for (const moth of world.moths) Object.assign(moth, { x: world.player.x, y: world.player.y, state: 'active' });
      advance(game, 1 / 60);
    }
    advance(game, 0.5);
  });
  expect(world.lives).toBe(2);
  expect(heard).toEqual(['error']);
});

it('is heard when a garden is finished', () => {
  const { ear, game, world } = start();
  world.lights.fill(true);
  world.lightsLeft = 1;
  expect(ear.of(() => { while (world.wave === 1) advance(game, 1 / 60); advance(game, 0.3); })).toEqual(['step']);
});
