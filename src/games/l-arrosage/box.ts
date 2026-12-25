import type { BoxKit } from '../../core/box';

export function box({ room, rod, ball }: BoxKit) {
  room({ ground: '#543325', eye: [1.3, 2.6, 5] });
  const clay = '#e27640';
  const water = { color: '#40d4f5', gloss: 0.9 };
  rod([-0.76, 0, -0.3], [-0.76, 1.42, -0.3], 0.32, clay);
  ball([-0.76, 1.42, -0.3], 0.32, clay);
  rod([-0.76, 1.42, -0.3], [0.27, 1.42, -0.3], 0.32, clay);
  rod([0.1, 1.42, -0.3], [0.32, 1.42, -0.3], 0.4, clay);
  rod([0.3, 1.42, -0.3], [0.6, 1.32, -0.3], 0.21, water);
  ball([0.62, 1.08, -0.3], [0.19, 0.38, 0.19], water);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    ball([0.53 + 0.4 * Math.cos(a), 0.41 + 0.23 * Math.sin(a), 0.25 - 0.32 * Math.sin(a)], 0.27, '#ffacc5');
  }
  ball([0.53, 0.5, 0.34], 0.24, clay);
}
