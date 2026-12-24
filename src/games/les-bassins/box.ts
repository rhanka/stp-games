/** The box of the shelf: two basins of stone, one above the other, the water that falls between them, and a lily. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [STONE, WATER, LIGHT, LEAF] = ['#a59d90', '#2f97b8', '#9fe0e8', '#5d8f45'];
export function box({ room, block, ball, turned, group }: BoxKit): void {
  room({ ground: '#7fa04f', far: '#cfe6da', eye: [0.4, 2.6, 5], at: [0, 0.62, 0] });
  // The upper basin, then the lower one.
  block([0, 0, -0.75], [2.5, 1.02, 1.2], STONE, 0.05);
  block([0, 1.02, -0.75], [2.2, 0.05, 0.92], { color: WATER, gloss: 0.8 }, 0.02);
  for (const x of [-1.2, 1.2]) block([x, 0.96, -0.75], [0.18, 0.26, 1.24], '#c4bcae', 0.04);
  block([0, 0.96, -1.3], [2.5, 0.26, 0.16], '#c4bcae', 0.04);
  for (const x of [-0.86, 0.86]) block([x, 0.96, -0.2], [0.8, 0.26, 0.16], '#c4bcae', 0.04);
  block([0, 0, 0.75], [2.9, 0.34, 1.7], STONE, 0.05);
  block([0, 0.34, 0.75], [2.6, 0.05, 1.4], { color: WATER, gloss: 0.8 }, 0.02);
  block([0, 0.3, 1.56], [2.94, 0.2, 0.16], '#c4bcae', 0.04);
  for (const x of [-1.4, 1.4]) block([x, 0.3, 0.75], [0.16, 0.2, 1.74], '#c4bcae', 0.04);
  // The fall.
  block([0, 0.36, -0.11], [0.86, 0.72, 0.07], { color: LIGHT, gloss: 0.7 }, 0.03);
  for (const x of [-0.32, -0.08, 0.2, 0.38]) ball([x, 0.42, 0], [0.12, 0.08, 0.1], '#f4fcfb');
  group({ at: [0.72, 0.4, 0.95] }, () => {
    turned([0, 0, 0], [[0, 0], [0.38, 0], [0.36, 0.03], [0, 0.03]], LEAF);
    turned([0.03, 0.03, 0], [[0, 0], [0.1, 0.02], [0.24, 0.16], [0.28, 0.3], [0.18, 0.18], [0, 0.1]], '#f39ab5');
    ball([0.03, 0.17, 0], 0.08, '#f6c445');
  });
  group({ at: [-0.72, 0.4, 1.05] }, () => turned([0, 0, 0], [[0, 0], [0.3, 0], [0.28, 0.03], [0, 0.03]], LEAF));
}
