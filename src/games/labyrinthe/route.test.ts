import { describe, expect, it } from 'vitest';
import { Follower } from './follow';
import { placeOn, planRoute } from './route';
import { ask, createWorld, playerSpeed, queueDirection, walk } from './rules';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/loop';

const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

describe('the way through a garden', () => {
  // The rules themselves say whether each press does its work, at the moment planned and around it.
  it.each([[0.2, 0.2], [0.9, 0.3], [1.5, 0.4]])('takes every light when presses are %f cells apart and stray by %f', (between, stray) => {
    for (const seed of SEEDS) {
      const world = createWorld(createRandom(seed), 'facile');
      const { maze, lights } = world;
      const route = planRoute({ maze, lights, firefly: world.player, waits: 'press', danger: null }, { soon: 0.3, between, stray })!;
      expect(new Set(route.cells).size).toBe(maze.cols * maze.rows);
      // 34 lights: a few steps more, never a second round of the garden.
      expect(route.cells.length - 1).toBeLessThan(48);
      for (const late of [0, -0.6 * stray, 0.6 * stray]) {
        const firefly = { ...world.player };
        let walked = 0;
        const go = (to: number) => {
          for (let left = to - walked; left > 1e-9; left -= 0.1) walk(maze, firefly, Math.min(0.1, left));
          walked = to;
          expect(placeOn(route, maze, firefly, Math.max(0, walked - 0.5)), `seed ${seed}, ${late} late, after ${walked}`).not.toBeNull();
        };
        for (const [i, { way, at }] of route.presses.entries()) {
          if (i > 0) go(Math.max(walked, at + late));
          ask(maze, firefly, way);
        }
        go(route.cells.length - 1);
      }
    }
  });
});

describe('the round followed from outside', () => {
  it('stays the one of the page, wherever its loop is in a step, and refuses another score', () => {
    const world = createWorld(createRandom(7), 'facile');
    const follower = new Follower(7);
    queueDirection(world, world.player.heading);
    follower.hear([world.player.heading], 0);
    for (let step = 0; step < 90; step++) {
      // The same rules, without the loop.
      walk(world.maze, world.player, playerSpeed(world) * STEP);
      follower.hear([STEP], null);
    }
    expect(Math.hypot(follower.world.player.x - world.player.x, follower.world.player.y - world.player.y)).toBeLessThan(0.11);
    const { score } = follower.world;
    expect(score).toBeGreaterThan(0);
    expect(() => follower.hear([], score)).not.toThrow();
    expect(() => follower.hear([], score + 1)).toThrow(/The page shows a score/);
  });
});
