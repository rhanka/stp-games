/** The box of the shelf: a ginger cat on the wall of its garden, at nightfall, beside its lantern. Runs when the site is built. */
import type { BoxKit, Place } from '../../core/box';

const [FUR, STRIPE, CREAM, NOSE, INK] = ['#e8873a', '#b4561f', '#fbe6c4', '#e2707a', '#2a1a2c'];
const [STONE, CAP, IRON, IVY] = ['#8f7f94', '#b7a6b4', '#2c2438', '#4f8a4a'];

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#5b3c80', far: '#2e2358', eye: [0.25, 1.75, 5.2], at: [0.05, 0.86, 0], night: true });
  // The wall, and the ivy that climbs on it.
  block([0, 0.18, 0], [3.4, 0.5, 0.8], STONE, 0.05);
  block([0, 0.47, 0], [3.5, 0.12, 0.96], CAP, 0.04);
  for (const [x, y, size] of [[-1.12, 0.3, 0.3], [-0.9, 0.12, 0.26]] as const) ball([x, y, 0.44], [size, size, 0.12], IVY);
  // Sitting, its tail down the wall.
  group({ at: [-0.22, 0.53, 0.05] }, () => {
    turned([0, 0, 0], [[0, 0], [0.42, 0], [0.47, 0.1], [0.44, 0.34], [0.32, 0.66], [0.2, 0.86], [0, 0.9]], FUR);
    ball([0, 0.4, 0.3], [0.46, 0.66, 0.34], CREAM);
    for (const side of [-1, 1]) {
      ball([side * 0.17, 0.07, 0.42], [0.21, 0.16, 0.3], CREAM);
      cut([side * 0.24, 1.42, 0], [[-0.17, -0.12], [0.17, -0.12], [side * 0.08, 0.27]], 0.12, FUR, 0.03);
      cut([side * 0.245, 1.41, 0.055], [[-0.1, -0.08], [0.1, -0.08], [side * 0.05, 0.16]], 0.05, NOSE, 0.01);
    }
    ball([0, 1.08, 0.06], [0.88, 0.76, 0.74], FUR);
    for (const x of [-0.13, 0, 0.13]) ball([x, 1.35, 0.26], [0.07, 0.2, 0.16], STRIPE);
    for (const side of [-1, 1]) {
      ball([side * 0.1, 0.94, 0.385], [0.24, 0.19, 0.17], CREAM);
      ball([side * 0.185, 1.12, 0.36], [0.19, 0.22, 0.13], { color: '#c9ea62', gloss: 0.9, glow: 0.35 });
      ball([side * 0.18, 1.12, 0.42], [0.07, 0.17, 0.05], { color: INK, gloss: 0.9 });
      for (const lift of [-0.03, 0.05]) rod([side * 0.16, 0.95, 0.44], [side * 0.56, 0.93 + lift * 2.4, 0.4], 0.007, CREAM);
    }
    ball([0, 1.01, 0.46], [0.1, 0.07, 0.07], NOSE);
  });
  const tail: readonly Place[] = [[0.12, 0.6, 0.12], [0.34, 0.58, 0.36], [0.43, 0.34, 0.54], [0.5, 0.08, 0.55], [0.68, 0.06, 0.55]];
  tail.slice(1).forEach((to, i) => {
    rod(tail[i], to, 0.075, i % 2 ? STRIPE : FUR);
    ball(to, 0.15, i > 2 ? CREAM : FUR);
  });
  // The lantern of its garden.
  group({ at: [0.86, 0.53, 0] }, () => {
    block([0, 0.04, 0], [0.42, 0.08, 0.42], IRON, 0.02);
    block([0, 0.34, 0], [0.3, 0.5, 0.3], { color: '#ffc85a', glow: 1 }, 0.03);
    for (const x of [-0.16, 0.16]) for (const z of [-0.16, 0.16]) rod([x, 0.06, z], [x, 0.62, z], 0.02, IRON);
    turned([0, 0.6, 0], [[0, 0], [0.29, 0], [0.05, 0.24], [0, 0.24]], IRON);
  });
  // The moon.
  ball([0.86, 2.02, -1.6], 0.52, { color: '#fff0c0', glow: 0.9 });
}
