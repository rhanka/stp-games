/** The box of the shelf: the scales level, an apple on one side and two weights on the other. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const BRASS = { color: '#d9a53a', gloss: 0.7, metal: true };
const LEAF = '#3f9a45';

export function box({ room, ball, turned, rod, block, group }: BoxKit): void {
  room({ ground: '#b4532f', far: '#7a2f1d' });
  turned([0, 0, -0.1], [[0, 0], [0.5, 0], [0.46, 0.12], [0.08, 0.2], [0.06, 1.75], [0, 1.8]], BRASS);
  rod([-0.78, 1.6, -0.1], [0.78, 1.6, -0.1], 0.06, BRASS);
  ball([0, 1.68, -0.1], 0.15, { color: '#d8333f', gloss: 0.6 });
  for (const side of [-1, 1]) {
    const x = side * 0.78;
    for (const k of [-1, 1]) rod([x, 1.6, -0.1], [x + k * 0.46, 0.62, -0.1], 0.02, BRASS);
    turned([x, 0.56, -0.1], [[0, 0], [0.34, 0], [0.52, 0.09], [0.48, 0.09], [0, 0.05]], BRASS);
  }
  const apple = { color: '#e02f3a', gloss: 0.65 };
  ball([-0.88, 0.93, -0.08], [0.3, 0.33, 0.32], apple);
  ball([-0.68, 0.93, -0.08], [0.3, 0.33, 0.32], apple);
  rod([-0.78, 1.18, -0.08], [-0.74, 1.36, -0.08], 0.03, '#5a3420');
  ball([-0.62, 1.31, -0.05], [0.15, 0.06, 0.08], LEAF);
  const weight = (x: number, size: number, z: number) => group({ at: [x, 0.64, z], scale: size }, () => {
    turned([0, 0, 0], [[0, 0], [0.42, 0], [0.42, 0.6], [0.14, 0.68], [0.12, 0.78], [0, 0.78]], { color: '#2f72b8', gloss: 0.6 });
    ball([0, 0.86, 0], 0.17, BRASS);
  });
  weight(0.62, 0.62, -0.15);
  weight(1, 0.46, 0.05);
  block([0, 0.03, 0.9], [3.6, 0.06, 0.12], '#f8ead0', 0.02);
}
