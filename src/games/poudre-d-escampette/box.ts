/** The box of the shelf: the marmot leans in a bend on its red skis, in front of a pine. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [SNOW, FUR, CREAM, COAT, WOOL, SKI, INK] = ['#f4f8ff', '#8a5530', '#e8c39a', '#f2a51f', '#17a090', '#e23a55', '#1c2238'];

export function box({ room, block, ball, turned, rod, group }: BoxKit): void {
  room({ ground: '#b9d4f2', far: '#2f6fc0', eye: [0.3, 1.7, 5.2], at: [0, 0.84, 0] });
  ball([0.1, -0.62, -0.2], [4.6, 1.3, 3], SNOW);
  // The pine, loaded with snow.
  rod([0.86, 0, -1], [0.86, 0.4, -1], 0.07, FUR);
  for (const [y, wide] of [[0.3, 0.55], [0.72, 0.44], [1.1, 0.32]] as const) {
    turned([0.86, y, -1], [[0, 0], [wide, 0], [0, 0.72]], '#1f6b55');
    turned([0.86, y + 0.33, -1], [[0, 0], [wide * 0.56, 0], [0, 0.42]], SNOW);
  }
  group({ at: [-0.12, 0.1, 0.35], turn: [0, 24, 17] }, () => {
    for (const side of [-1, 1]) {
      block([side * 0.2, 0.03, 0.12], [0.17, 0.05, 1.5], { color: SKI, gloss: 0.7 }, 0.02);
      ball([side * 0.2, 0.15, 0.08], [0.24, 0.2, 0.36], INK);
      rod([side * 0.2, 0.2, 0.04], [side * 0.16, 0.5, 0], 0.12, INK);
      // The arm, the glove, the pole.
      rod([side * 0.3, 0.92, 0.04], [side * 0.58, 0.7, 0.3], 0.1, COAT);
      ball([side * 0.6, 0.68, 0.32], 0.23, WOOL);
      rod([side * 0.6, 0.76, 0.34], [side * 0.76, 0.06, -0.1], 0.02, SNOW);
    }
    ball([0, 0.76, 0], [0.76, 0.74, 0.62], COAT);
    ball([0, 1.06, 0], [0.62, 0.16, 0.58], WOOL);
    ball([0, 1.34, 0.05], [0.72, 0.66, 0.66], FUR);
    for (const side of [-1, 1]) {
      ball([side * 0.34, 1.46, 0], 0.17, FUR);
      ball([side * 0.12, 1.24, 0.34], [0.27, 0.22, 0.2], CREAM);
      ball([side * 0.16, 1.42, 0.35], [0.09, 0.12, 0.06], { color: INK, gloss: 0.9 });
    }
    ball([0, 1.33, 0.42], [0.13, 0.1, 0.1], INK);
    // The two teeth of a marmot.
    block([0, 1.13, 0.4], [0.13, 0.13, 0.04], SNOW);
    turned([0, 1.5, 0.02], [[0, 0], [0.38, 0], [0.38, 0.1], [0.32, 0.12], [0.25, 0.28], [0, 0.36]], WOOL);
    turned([0, 1.49, 0.02], [[0, 0], [0.4, 0], [0.4, 0.1], [0, 0.1]], SNOW);
    ball([0, 1.94, 0.02], 0.24, SNOW);
  });
  // What the edge throws up.
  for (const [x, y, z, size] of [[-0.72, 0.16, 0.6, 0.3], [-0.98, 0.4, 0.5, 0.2]] as const) ball([x, y, z], size, SNOW);
}
