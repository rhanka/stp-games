// A wide screen shows more of the scene: on a slow device it may not shade more pixels than the upright box did there before. docs/WIDE_SCREENS.md.
import { expect, it } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import type { Level } from '../../gl3d/quality';
import { SCALED_STEPS } from '../../gl3d/scaled';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { fillOf } from '../../gl3d/testFill';
import { placeWide } from '../../shell/placeBoard';
import { progress } from './progress';
import { module } from './testing';
import { WORLDS } from './worlds';

/** The page leaves 12 px around the stage. */
const [WIDTH, HEIGHT, SIDE] = [1280, 800, 12];
/**
 * Shaded for each pixel of the canvas at 1280 x 800 by the version before the wide box, in the world where it was the least: 0.90 of opaque shapes and
 * 0.05 of translucent ones in the upright box and its passage, then the backdrop on the whole canvas.
 */
const BEFORE = 1.95;

it.each(WORLDS.map(({ id }) => id))('paints few pixels twice in %s, and no more than before once the scene is smaller', (monde) => {
  progress.introduced = true;
  const { shape, scale, left, top } = placeWide({ width: WIDTH - 2 * SIDE, height: HEIGHT - 2 * SIDE }, module.meta.wide!.height);
  const shaded = (level: Level) => {
    const game = module.create(createTestContext({ meta: module.meta, options: { monde, vue: '3d' }, seed: 3 }));
    game.fit!(shape);
    for (let hop = 0; hop < 6; hop++) {
      press(game, 'up');
      advance(game, 0.5);
    }
    const { solid, glass, discs } = fillOf(createRecordingRenderer3D({ ...shape, level }).record(game), { width: WIDTH, height: HEIGHT, left: SIDE + left, top: SIDE + top, scale, free: { x: 0, y: 0, width: 1, height: 1 } });
    return { solid, all: solid + glass + discs + 1 };
  };
  for (const { level, ratio } of SCALED_STEPS.slice(1)) {
    const { solid, all } = shaded(level);
    expect(solid, level).toBeLessThan(1.7);
    expect(all * ratio ** 2, `${level}, ${ratio}`).toBeLessThan(BEFORE);
  }
});
