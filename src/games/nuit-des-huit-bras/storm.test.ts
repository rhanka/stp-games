import { expect, it } from 'vitest';
import type { Color } from '../../gl/types';
import { STORM } from './storm';
import { DEEP } from './view3d';

const channel = (hex: string, from: number) => {
  const value = parseInt(hex.slice(from, from + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const light = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

/** The sea of the 3D view is darker than the flat one. Its plaster is seen in the light of the night, which no colour here gives: it is measured on pictures. */
const hexOf = ([r, g, b]: Color) => `#${[r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
const { skyHigh, skyLow, wall, wallShade, sea, storeyLit } = STORM;
it.each(['ledge', 'ledgeEdge', 'ladder', 'rope', 'oilskin', 'boots', 'skin', 'arm', 'armPale', 'sign', 'float', 'foam', 'flame', 'ink'] as const)('%s stands out on every ground, 3:1 at least', (name) => {
  for (const ground of [skyHigh, skyLow, wall, wallShade, sea, storeyLit, hexOf(DEEP)]) expect(contrast(STORM[name], ground)).toBeGreaterThanOrEqual(3);
});
