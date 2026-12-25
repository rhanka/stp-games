import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { testTheme } from '../../core/testing';
import { lightsIn } from './eyes';
import { createPainter, WIDTH } from './fakeBrowser';
import { createWorld, type World } from './rules';
import { drawScene } from './view';

/** The lights that the reader does not find in the flat view, at this moment. */
function missed(world: World, asked: readonly boolean[]): number[] {
  const painter = createPainter(WIDTH);
  drawScene(painter, world, null);
  const drawn = lightsIn(testTheme, painter.picture, '2D', world.maze);
  return asked.flatMap((on, cell) => (on && !drawn[cell] ? [cell] : []));
}

it('finds every light at any moment of its turn and of its beat, and misses those that are taken out', () => {
  for (const seed of [1001541430, 7]) {
    const world = createWorld(createRandom(seed), 'facile');
    const { cols } = world.maze;
    const asked = [...world.lights];
    // Under a moth or the firefly, a light can be hidden: they are away for this test.
    world.moths.length = 0;
    // The heart of a flower has the colour of a light.
    world.bonuses.fill(false);
    const taken = asked.flatMap((on, cell) => (on ? [cell] : [])).filter((cell, i) => i % 9 === 4 && Math.hypot((cell % cols) - world.player.x, Math.floor(cell / cols) - world.player.y) > 1.5);
    expect(taken.length).toBeGreaterThan(1);
    for (let moment = 0; moment < 24; moment++) {
      world.time = moment * 0.67;
      expect(missed(world, asked), `${seed}, all of them, at ${world.time} s`).toEqual([]);
      for (const cell of taken) world.lights[cell] = false;
      expect(missed(world, asked), `${seed}, some taken out, at ${world.time} s`).toEqual(taken);
      for (const cell of taken) world.lights[cell] = true;
    }
  }
}, 30_000);
