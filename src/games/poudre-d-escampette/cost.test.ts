// What a picture costs, in pixels: the snow, the peaks, the skier. docs/design/SKI.md has the numbers.
import { expect, it } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { fillOf } from '../../gl3d/testFill';
import { placeWide } from '../../shell/placeBoard';
import { VIEW } from './controls';
import module from './index';
import './later';
import combe from './parts/combe';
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

it.each([
  ['upright phone', { width: 390, height: 844 }],
  ['flat phone', { width: 844, height: 390 }],
] as const)('paints few pixels twice in the Bowl on %s', (_, box) => {
  const game = module.create({ ...createTestContext({ meta: module.meta, options: { mode: 'combe', materiel: 'skis', vue: '3d' } }), part: combe });
  game.fit!({ ...box, wide: box.width > box.height, upright: box.height > box.width, over: { left: 0, right: 0 } });
  for (let i = 0; i < 16; i++) {
    advance(game, 1.5);
    const { solid, glass, discs } = fillOf(createRecordingRenderer3D({ ...box, level: 'medium' }).record(game), {
      ...box, left: 0, top: 0, scale: 1, free: { x: 0, y: 0, width: 1, height: 1 },
    });
    expect(solid).toBeLessThan(1.8);
    expect(glass).toBe(0);
    expect(discs).toBeLessThan(0.6);
  }
  game.dispose();
});
