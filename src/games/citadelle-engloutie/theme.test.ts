import { expect, it } from 'vitest';
import { contrast as between, mix } from '../../gl/color';
import type { Material } from '../../gl3d/materials';
import { develop, shade, toLinear } from '../../gl3d/moods';
import { LIFT, WORN } from './diver3d';
import { PLATE } from './over';
import { LIGHT } from './spray';
import { SPINE, TABLET } from './waterworks3d';
import { BRASS, INK, RUIN, type Tone, tone, VAULT, VEIL } from './theme';

const light = (color: number) => [16, 8, 0].map((shift) => ((color >> shift) & 255) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Tone, b: Tone) => { const [low, high] = [light(RUIN.colors[a]), light(RUIN.colors[b])].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

it.each(['deep', 'wall', 'wallShade', 'waterDeep', 'lit'] as const)('all that counts is at 3:1 at least on %s', (ground) => {
  for (const ink of ['stone', 'stoneEdge', 'ledgeWet', 'bronze', 'patina', 'crack', 'coat', 'boots', 'scarf', 'skin', 'urchin', 'jet', 'waterLine', 'foam', 'lantern', 'ink'] as const) expect(contrast(ink, ground), ink).toBeGreaterThanOrEqual(3);
});
it('the diver and the urchins keep a dark outline that is seen on the stone too', () => {
  for (const tone of ['coat', 'urchin', 'stone'] as const) expect(contrast('outline', tone), tone).toBeGreaterThanOrEqual(7);
});

/** The light of her lantern on herself comes from everywhere. */
const own = (by: number) => { const add = ([x, y, z]: readonly [number, number, number]) => [x + by, y + by, z + by] as const; return { ...VAULT, sky: add(VAULT.sky), bounce: add(VAULT.bounce) }; };
const NEAR = own(LIFT);
it.each(Object.entries(WORN))('after the lights, her %s stands out from the brightest wall and the water, in the light and in the shade', (name, color) => {
  const material: Material = name === 'cap' ? 'felt' : name === 'skin' ? 'skin' : name === 'boots' ? 'ceramic' : 'enamel';
  for (const lit of [0, 1]) for (const [ground, behind] of [[tone(INK.wall, 1.85), 'stone'], [tone(INK.waterDeep, 1.5), 'water']] as const) {
    const [her, wall] = [shade(NEAR, [0, 0, 1], color, { lit, air: 1, material }), shade(VAULT, [0, 0, 1], ground, { lit, air: 0.8, material: behind })];
    expect(between(her, wall), `${behind} ${lit}`).toBeGreaterThanOrEqual(2.5);
  }
});
it('the dark line around her is at 3:1 at least from the pale nose of the stone and from her jacket', () => {
  for (const lit of [0, 1]) {
    const line = shade(VAULT, [0, 0, 1], INK.outline, { lit, air: 1, material: 'cloth' });
    for (const normal of [[0, 0, 1], [0, 1, 0]] as const) expect(between(line, shade(own(0.1), normal, tone(INK.stoneEdge, 0.86), { lit, air: 1, material: 'stone' })), `nose ${normal.join()} ${lit}`).toBeGreaterThanOrEqual(3);
    expect(between(line, shade(NEAR, [0, 0, 1], INK.coat, { lit, air: 1, material: 'enamel' })), `jacket ${lit}`).toBeGreaterThanOrEqual(3);
  }
});
it('the spines of the urchins stand out from the brightest wall, in the light and in the shade', () => {
  for (const lit of [0, 1]) for (const dark of [0.9, 1]) expect(between(shade(own(SPINE), [0, 0, 1], tone(INK.urchin, dark), { lit, air: 1 }), shade(VAULT, [0, 0, 1], tone(INK.wall, 1.85), { lit, air: 0.8, material: 'stone' })), `${dark} ${lit}`).toBeGreaterThanOrEqual(3);
});
it('the spines are dark on the stone, their line and the tablet are bright before the water, each at 3:1 at least, in the air and under the water', () => {
  const alone = (color: readonly number[], by: number) => develop(VAULT, [toLinear(color[0]) * by, toLinear(color[1]) * by, toLinear(color[2]) * by]);
  for (const lit of [0, 1]) {
    const water = shade(VAULT, [0, 0, 1], tone(INK.waterDeep, 1.5), { lit, air: 0.8, material: 'water' });
    const wall = shade(VAULT, [0, 0, 1], tone(INK.wall, 1.85), { lit, air: 0.8, material: 'stone' });
    const core = shade(VAULT, [0, 0, 1], INK.spine, { lit, air: 1 });
    // The top of a floor, where they stand.
    const floor = shade(VAULT, [0, 1, 0], tone(INK.stoneEdge, 0.86), { lit: 1, air: 1, material: 'stone' });
    for (const veil of [0, VEIL]) {
      const seen = (color: typeof water) => mix(color, water, veil);
      expect(between(seen(core), seen(floor)), `spine on the floor ${lit} ${veil}`).toBeGreaterThanOrEqual(3);
      expect(between(seen(shade(own(SPINE), [0, 0, 1], INK.urchin, { lit, air: 1 })), seen(wall)), `line ${lit} ${veil}`).toBeGreaterThanOrEqual(3);
      expect(between(seen(alone(INK.ledgeWet, TABLET)), seen(wall)), `tablet ${lit} ${veil}`).toBeGreaterThanOrEqual(3);
      expect(between(seen(alone(INK.ledgeWet, TABLET)), seen(INK.outline)), `lines of the tablet ${lit} ${veil}`).toBeGreaterThanOrEqual(3);
    }
  }
});
it('the brass of the wheel and of the door is at 3:1 at least on the brightest wall, by its own light alone, out of the water and under it', () => {
  const alone = (by: number) => develop(VAULT, [toLinear(INK.bronze[0]) * by, toLinear(INK.bronze[1]) * by, toLinear(INK.bronze[2]) * by]);
  for (const lit of [0, 1]) {
    const wall = shade(VAULT, [0, 0, 1], tone(INK.wall, 1.85), { lit, air: 0.8, material: 'stone' });
    const water = shade(VAULT, [0, 0, 1], tone(INK.waterDeep, 1.5), { lit, air: 0.8, material: 'water' });
    expect(between(alone(BRASS.air), wall), `low sea ${lit}`).toBeGreaterThanOrEqual(3);
    expect(between(mix(alone(BRASS.water), water, VEIL), mix(wall, water, VEIL)), `high sea ${lit}`).toBeGreaterThanOrEqual(3);
  }
});
it('the gauge is read over the palest stone: the sea on its plate, and its plate on the stone', () => {
  const plate = mix(INK.stoneEdge, INK.outline, PLATE);
  expect(between(INK.waterLine, plate)).toBeGreaterThanOrEqual(3.2);
  expect(between(plate, INK.stoneEdge)).toBeGreaterThanOrEqual(3.9);
  expect(between(INK.foam, plate)).toBeGreaterThanOrEqual(3);
});

it('keeps bubbles and spray distinct from their contour on pale stone', () => {
  expect(contrast('jet', 'outline')).toBeGreaterThanOrEqual(3);
  for (const stone of ['stone', 'stoneEdge'] as const) expect(contrast('outline', stone)).toBeGreaterThanOrEqual(3);
  for (const lit of [0, 1]) {
    const edge = shade(VAULT, [0, 0, 1], INK.outline, { lit, air: 1, material: 'cloth' });
    const core = shade(own(LIGHT), [0, 0, 1], INK.jet, { lit, air: 1 });
    expect(between(core, edge)).toBeGreaterThanOrEqual(3);
    const nose = shade(own(0.1), [0, 0, 1], tone(INK.stoneEdge, 0.86), { lit, air: 1, material: 'stone' });
    expect(between(edge, nose)).toBeGreaterThanOrEqual(3);
  }
});
