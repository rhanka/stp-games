import type { BoxKit } from '../../core/box';

export function box({ room, ball, block, rod }: BoxKit) {
  room({ ground: '#209da9', far: '#125776', eye: [1.9, 3.9, 4], at: [0, 0.23, 0] });
  for (const x of [-1, 1]) {
    ball([x, 0, 0], [0.66, 0.31, 0.72], '#ffda89');
    ball([x, 0.19, 0], [0.5, 0.17, 0.54], '#83b747');
    for (const z of [-0.4, 0.4]) {
      block([x * 0.66, 0.36, z], [0.09, 0.44, 0.09], '#693a24');
      ball([x * 0.66, 0.6, z], 0.074, '#ffda89');
    }
  }
  for (const side of [-1, 1]) {
    rod([-0.66, 0.48, side * 0.4], [0.66, 0.48, side * 0.4], 0.032, '#693a24');
    for (let i = -4; i <= 4; i++)
      block([i * 0.17, 0.29, side * 0.26], [0.153, 0.1, 0.34], '#c97a36', 0.014);
  }
}
