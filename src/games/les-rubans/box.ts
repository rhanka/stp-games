import type { BoxKit } from '../../core/box';

export function box({ room, turned, block, ball }: BoxKit) {
  room({ ground: '#177677', far: '#13394c', eye: [1, 3.2, 4.4], at: [0, 0.53, 0] });
  const wood = '#ffdb98', silk = { color: '#c91c53', gloss: 0.6 };
  block([0, 0.035, 0.48], [2, 0.07, 0.46], silk);
  for (const x of [-0.8, 0.8]) {
    turned([x, 0, 0], [[0, 0], [0.66, 0], [0.66, 0.14], [0.3, 0.14], [0.3, 1], [0.66, 1], [0.66, 1.14], [0, 1.14]], wood);
    turned([x, 0.145, 0], [[0, 0], [0.57, 0], [0.57, 0.85], [0, 0.85]], silk);
    ball([x, 1.14, 0], [0.59, 0.09, 0.59], silk);
  }
  for (const x of [-0.35, 0, 0.35]) ball([x, 0.07, 0.48], [0.2, 0.04, 0.2], wood);
}
