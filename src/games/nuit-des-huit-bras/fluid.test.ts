// What keeps the climb fluid on a slow device: docs/3D_GAMES.md, « The still picture ».
import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { testTheme } from '../../core/testing';
import { FluidScene, slide } from '../../gl3d/fluid';
import { FLAT, frameOf, VIEW } from './frame';
import { createRobot, GOOD } from './robot';
import { stepWorld } from './rules';
import { createScene } from './view3d';
import { createWorld } from './world';

it.each([['a phone upright', { ...VIEW, wide: false }], ['a tablet held flat', { width: FLAT * 1.6, height: FLAT, wide: true }]])('paints the tower, the ledges and the sea once on %s, then only what moves', (_, shape) => {
  const world = createWorld(0, 'grand-vent', 0, 3, 0, 4);
  const [robot, random] = [createRobot(GOOD), createRandom(4)];
  const frame = frameOf(shape, world.keeper.y);
  const view = createScene();
  view.fit(frame);
  const scene = new FluidScene({ view: shape, theme: testTheme, reducedMotion: false, level: 'low' });
  scene.allowed = true;
  const draw = () => {
    scene.reset();
    view.draw(scene, world, frame);
    return { still: scene.batches.filter(({ fixed, count }) => fixed && count > 0), lamps: JSON.stringify(scene.look!.lamps), asked: scene.asked[0].state };
  };
  draw();
  const first = draw();
  expect(scene.keeps).toBe(true);
  expect(first.still.length).toBeGreaterThan(1);
  const { projection } = scene.camera!.views[0];
  expect(slide(new Float32Array(4), projection, projection), 'the picture can be laid down').toBe(true);
  const from = world.keeper.x;
  for (let i = 0; i < 60; i++) stepWorld(world, robot.ask(world), random);
  expect(world.keeper.x).not.toBe(from);
  const next = draw();
  expect(next.still.every((batch, i) => batch === first.still[i])).toBe(true);
  expect([next.lamps, next.asked], 'a keeper that walks does not have it painted again').toEqual([first.lamps, first.asked]);
  world.lit[0] = true;
  expect(draw().asked).not.toBe(first.asked);
  // Another screen: nothing of this one stays, neither its models nor what was painted with them.
  const other = createWorld(1, 'grand-vent', 0, 3, 0, 4);
  scene.reset();
  view.draw(scene, other, frameOf(shape, other.keeper.y));
  const after = scene.batches.filter(({ fixed, count }) => fixed && count > 0);
  expect(after.length).toBeGreaterThan(1);
  expect(after.some((batch) => next.still.includes(batch)), 'a model of the screen before').toBe(false);
  expect(scene.asked[0].state).not.toBe(first.asked);
});
