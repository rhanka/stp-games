/** The box of the shelf: a rabbit in the air over its rope, in the evening. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

export function box({ room, block, ball, rod, group }: BoxKit): void {
  room({ ground: '#6fa04e', far: '#e8975f', eye: [0.3, 1.9, 6.4], at: [0.1, 1.25, 0] });
  block([0, 0.03, 0.1], [2.5, 0.06, 1], '#ffd65a', 0.03);
  // The rope, under the feet and up to both hands beyond the picture.
  const points = Array.from({ length: 9 }, (_, i) => [(i / 4 - 1) * 1.7, 0.12 + (i / 4 - 1) ** 2 * 1.15, 0.25] as const);
  for (let i = 0; i < 8; i++) rod(points[i], points[i + 1], 0.045, '#d8432f');
  group({ at: [0, 0.62, 0], turn: [0, -8, 5], scale: 0.86 }, () => {
    ball([0, 0.33, 0], [0.64, 0.66, 0.56], '#fbf6ea');
    ball([0, 0.9, 0.02], [0.9, 0.76, 0.74], '#fbf6ea');
    block([0, 0.56, 0.02], [0.58, 0.14, 0.52], '#cf3b3b', 0.06);
    for (const side of [-1, 1]) {
      ball([side * 0.2, 1.42, -0.04], [0.2, 0.62, 0.15], '#fbf6ea');
      ball([side * 0.2, 1.42, 0.03], [0.1, 0.44, 0.06], '#f0a0b0');
      ball([side * 0.46, 0.62, 0.06], [0.36, 0.17, 0.17], '#fbf6ea');
      ball([side * 0.17, 0.04, 0.1], [0.22, 0.16, 0.3], '#fbf6ea');
      ball([side * 0.19, 0.95, 0.36], [0.12, 0.15, 0.08], '#2b2119');
      ball([side * 0.3, 0.8, 0.3], [0.14, 0.09, 0.05], '#f0a0b0');
    }
    ball([0, 0.83, 0.4], [0.12, 0.08, 0.07], '#f0a0b0');
  });
}
