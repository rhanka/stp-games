// What a picture costs, in pixels: the snow, the peaks, the skier. docs/design/SKI.md has the numbers.
import { expect, it } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { fillOf } from '../../gl3d/testFill';
import { placeWide } from '../../shell/placeBoard';
import { VIEW } from './controls';
import module from './index';
import descente from './parts/descente';

const { shape, scale, left, top } = placeWide({ width: 1256, height: 776 }, module.meta.wide!.height);

it.each([
  ['a phone', VIEW, { width: 412, height: 915, left: 0, top: 182, scale: 412 / VIEW.width }],
  ['a tablet held flat', shape, { width: 1280, height: 800, left: 12 + left, top: 12 + top, scale }],
] as const)('paints few pixels twice on %s', (_, box, screen) => {
  const game = module.create({ ...createTestContext({ meta: module.meta }), part: descente });
  if (box === shape) game.fit!(shape);
  press(game, 'primary');
  for (let i = 0; i < 24; i++) {
    advance(game, 1.5);
    const { solid, glass, discs } = fillOf(createRecordingRenderer3D({ ...box, level: 'medium' }).record(game), { ...screen, free: { x: 0, y: 0, width: 1, height: 1 } });
    expect(solid).toBeLessThan(1.8);
    expect(glass).toBe(0);
    expect(discs).toBeLessThan(0.6);
  }
});
