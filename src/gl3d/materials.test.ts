import { expect, it } from 'vitest';
import { buildNoise, GRAINS, MATERIAL_SLOTS, materialIndex, MATERIALS, NOISE_SIZE, SURFACES, surfaceTable } from './materials';
import { QUALITIES } from './quality';
import { LIT_VERTEX, litFragment } from './shaders';

it('gives every material to the shader', () => {
  expect(MATERIALS.length).toBeLessThanOrEqual(MATERIAL_SLOTS);
  expect(LIT_VERTEX).toContain(`uniform vec4 materials[${MATERIAL_SLOTS * 2}];`);
  const table = surfaceTable();
  for (const material of MATERIALS) {
    const at = materialIndex(material) * 8;
    const { gloss, sharpness, grain } = SURFACES[material];
    expect([table[at], table[at + 1]]).toEqual([Math.fround(gloss), sharpness]);
    expect(GRAINS[table[at + 5] - 1]).toBe(grain);
  }
  // Straw is what is left at the end of the function. The shader name of each grain, by its name:
  const KINDS: Partial<Record<(typeof GRAINS)[number], string>> = { wood: 'WD', turned: 'TN', felt: 'FT', blotch: 'BL', stone: 'ST', fine: 'FN', grass: 'GR', water: 'WA' };
  for (const [grain, kind] of Object.entries(KINDS)) expect(litFragment(QUALITIES.high)).toContain(`const int ${kind} = ${GRAINS.indexOf(grain as (typeof GRAINS)[number]) + 1};`);
});

it('makes a grain that is always the same, grey on average, and without a seam', () => {
  const noise = buildNoise();
  expect(buildNoise()).toEqual(noise);
  const at = (x: number, y: number, channel: number) => noise[((y % NOISE_SIZE) * NOISE_SIZE + (x % NOISE_SIZE)) * 3 + channel];
  for (const channel of [0, 1, 2]) {
    let sum = 0;
    let inner = 0;
    let seam = 0;
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++) sum += at(x, y, channel);
      inner += Math.abs(at(100, y, channel) - at(101, y, channel)) + Math.abs(at(y, 100, channel) - at(y, 101, channel));
      seam += Math.abs(at(NOISE_SIZE - 1, y, channel) - at(NOISE_SIZE, y, channel)) + Math.abs(at(y, NOISE_SIZE - 1, channel) - at(y, NOISE_SIZE, channel));
    }
    expect(Math.abs(sum / NOISE_SIZE ** 2 - 127.5)).toBeLessThan(2);
    expect(seam).toBeLessThan(inner * 1.6);
    expect(inner / NOISE_SIZE).toBeGreaterThan(0.5);
  }
});
