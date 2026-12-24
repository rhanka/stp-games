/** The box of the shelf: an apple against a weight, which goes down. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const BRASS = { color: '#d9a53a', gloss: 0.7, metal: true };
const LEAF = '#3f9a45';

export function box({ room, ball, turned, rod, block, group }: BoxKit): void {
  room({ ground: '#b4532f', far: '#7a2f1d' });
  turned([0, 0, -0.1], [[0, 0], [0.5, 0], [0.46, 0.12], [0.08, 0.2], [0.06, 1.75], [0, 1.8]], BRASS);
  rod([-0.78, 1.42, -0.1], [0.78, 1.78, -0.1], 0.06, BRASS);
  ball([0, 1.68, -0.1], 0.15, { color: '#d8333f', gloss: 0.6 });
  for (const side of [-1, 1]) {
    const [x, y] = [side * 0.78, 1.6 + side * 0.18];
    for (const k of [-1, 1]) rod([x, y, -0.1], [x + k * 0.46, y - 0.98, -0.1], 0.02, BRASS);
    turned([x, y - 1.04, -0.1], [[0, 0], [0.34, 0], [0.52, 0.09], [0.48, 0.09], [0, 0.05]], BRASS);
  }
  const apple = { color: '#e02f3a', gloss: 0.65 };
  for (const x of [0.67, 0.89]) ball([x, 1.12, -0.05], [0.34, 0.37, 0.36], apple);
  rod([0.78, 1.38, -0.05], [0.83, 1.58, -0.05], 0.035, '#5a3420');
  ball([0.96, 1.52, 0], [0.17, 0.07, 0.09], LEAF);
  group({ at: [-0.78, 0.44, -0.05], scale: 0.8 }, () => {
    turned([0, 0, 0], [[0, 0], [0.42, 0], [0.42, 0.6], [0.14, 0.68], [0.12, 0.78], [0, 0.78]], { color: '#2f72b8', gloss: 0.6 });
    ball([0, 0.86, 0], 0.17, BRASS);
  });
  block([0, 0.03, 0.9], [3.6, 0.06, 0.12], '#f8ead0', 0.02);
}
