import type { BoxKit } from '../../core/box';

export function box({ room, block, turned, cut }: BoxKit) {
  room({ ground: '#6f8e48', eye: [1.5, 2.4, 5.6], at: [0, 0.82, 0] });
  const wood = '#ae6033';
  const bark = '#64351e';
  block([-0.7, 0.35, -0.25], [0.21, 0.7, 0.21], bark);
  for (let k = 0; k < 3; k++)
    turned([-0.7, 0.38 + k * 0.41, -0.25], [[0, 0], [0.64 - k * 0.1, 0], [0, 0.88]], k ? '#22704c' : '#165038');
  block([0.44, 0.48, 0.12], [1.2, 0.96, 1], wood, 0.04);
  cut([0.44, 0.91, 0.12], [[-0.79, 0], [0.79, 0], [0, 0.68]], 1.3, bark);
  block([0.09, 0.36, 0.63], [0.31, 0.72, 0.06], bark);
  block([0.69, 0.52, 0.64], [0.41, 0.41, 0.06], { color: '#ffda6a', glow: 0.9 });
  block([0.69, 0.52, 0.68], [0.05, 0.43, 0.03], bark);
}
