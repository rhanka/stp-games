/** The box of the shelf: a scallop that opens on its pearl, and the answer of the sea at its feet. Runs when the site is built. */
import type { BoxKit } from '../../core/box';
import type { Color, Renderer } from '../../gl/types';

const [PINK, STAR, HORN, FOAM] = ['#f486b4', '#e64a1c', '#f6c022', '#f7fbf8'];
const LIGHT: Color = [1, 0.86, 0.92, 1];
/** From the hinge at the foot, a wavy edge: 13 points on a bit more than half a round. */
const FAN = [[-0.3, -0.12], [0.3, -0.12], ...Array.from({ length: 13 }, (_, i) => {
  const angle = -0.1 + (i * (Math.PI + 0.2)) / 12;
  const far = i % 2 ? 1 : 0.9;
  return [Math.round(Math.cos(angle) * far * 100) / 100, Math.round((Math.sin(angle) * far + 0.12) * 100) / 100] as const;
})] as (readonly [number, number])[];
const BRANCHES = Array.from({ length: 10 }, (_, i) => {
  const angle = Math.PI / 2 + (i * Math.PI) / 5;
  const far = i % 2 ? 0.19 : 0.44;
  return [Math.round(Math.cos(angle) * far * 100) / 100, Math.round(Math.sin(angle) * far * 100) / 100] as const;
});

export function box({ room, block, ball, turned, cut, group }: BoxKit): void {
  room({ ground: '#e2b570', far: '#8fd3dc', eye: [0.3, 2.35, 5.1], at: [0, 0.68, 0] });
  // The sea behind, and its foam.
  block([0, 0, -2.5], [9, 0.24, 2.2], { color: '#2a93a8', gloss: 0.7 }, 0.1);
  block([0, 0, -1.4], [9, 0.16, 0.16], FOAM, 0.07);
  const ribs = (r: Renderer, width: number, height: number) => {
    for (const x of [2, 15, 32, 50, 68, 85, 98]) r.line(width / 2, height, x, height * (0.12 + Math.abs(x - 50) ** 2 / 4200), 5, LIGHT);
  };
  const shell = { color: PINK, gloss: 0.6, print: ribs, on: 'front' } as const;
  group({ at: [0, 0.28, -0.3], turn: [-16, 0, 0], scale: 1.2 }, () => cut([0, 0, 0], FAN, 0.14, shell, 0.05));
  group({ at: [0, 0.14, -0.2], turn: [-82, 180, 0] }, () => cut([0, 0, 0], FAN, 0.14, shell, 0.05));
  ball([0, 0.47, 0.18], 0.5, { color: '#fdfbff', gloss: 0.95, glow: 0.25 });
  group({ at: [0.98, 0.2, 0.62], turn: [-62, 0, 14] }, () => cut([0, 0, 0], BRANCHES, 0.16, STAR, 0.06));
  group({ at: [-0.86, 0.17, 0.72], turn: [0, 25, 68] }, () => {
    turned([0, 0, 0], [[0, 0], [0.17, 0.02], [0.2, 0.12], [0.15, 0.2], [0.17, 0.28], [0.12, 0.36], [0.13, 0.43], [0.08, 0.51], [0.09, 0.57], [0, 0.78]], HORN);
  });
  // Two pearls and a pebble: two shells of the row are at their place.
  for (const [x, color] of [[-0.24, '#fdfbff'], [0.02, '#fdfbff'], [0.28, '#5c6470']] as const) ball([x, 0.08, 1.2], [0.17, 0.15, 0.17], { color, gloss: 0.8 });
}
