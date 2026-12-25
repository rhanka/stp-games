import { expect, it } from 'vitest';
import { contrast as between } from '../../gl/color';
import type { Material } from '../../gl3d/materials';
import { shade } from '../../gl3d/moods';
import { LIFT, WORN } from './diver3d';
import { INK, RUIN, type Tone, tone, VAULT } from './theme';

const light = (color: number) => [16, 8, 0].map((shift) => ((color >> shift) & 255) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Tone, b: Tone) => { const [low, high] = [light(RUIN.colors[a]), light(RUIN.colors[b])].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

it.each(['deep', 'wall', 'wallShade', 'waterDeep', 'lit'] as const)('all that counts is at 3:1 at least on %s', (ground) => {
  for (const ink of ['stone', 'stoneEdge', 'ledgeWet', 'bronze', 'patina', 'crack', 'coat', 'scarf', 'skin', 'urchin', 'jet', 'waterLine', 'foam', 'lantern', 'ink'] as const) expect(contrast(ink, ground), ink).toBeGreaterThanOrEqual(3);
});
it('the diver and the urchins keep a dark outline that is seen on the stone too', () => {
  for (const tone of ['coat', 'urchin', 'stone'] as const) expect(contrast('outline', tone), tone).toBeGreaterThanOrEqual(7);
});

/** The light of her lantern on herself comes from everywhere. */
const add = ([x, y, z]: readonly [number, number, number]) => [x + LIFT, y + LIFT, z + LIFT] as const;
const NEAR = { ...VAULT, sky: add(VAULT.sky), bounce: add(VAULT.bounce) };
it.each(Object.entries(WORN))('after the lights, her %s stands out from the brightest wall and the water, in the light and in the shade', (name, color) => {
  const material: Material = name === 'cap' ? 'felt' : name === 'skin' ? 'skin' : name === 'boots' ? 'ceramic' : 'enamel';
  for (const lit of [0, 1]) for (const [ground, behind] of [[tone(INK.wall, 1.85), 'stone'], [tone(INK.waterDeep, 1.5), 'water']] as const) {
    const [her, wall] = [shade(NEAR, [0, 0, 1], color, { lit, air: 1, material }), shade(VAULT, [0, 0, 1], ground, { lit, air: 0.8, material: behind })];
    expect(between(her, wall), `${behind} ${lit}`).toBeGreaterThanOrEqual(2.5);
  }
});
