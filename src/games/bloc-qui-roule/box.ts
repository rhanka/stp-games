/** The box: the block leans over the edge of a slab, above the flowers. */
import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, group, rod }: BoxKit) {
  room({ ground: '#4f8a3c', far: '#8cc0a0', eye: [1.3, 2.7, 5.2], at: [0, 0.75, 0] });
  for (const [x, z, color] of [[-0.95, 0.42, '#ded5c2'], [0.1, 0.42, '#e9e1d0'], [0.1, -0.64, '#d5ccb8'], [1.15, 0.42, '#c9713f']] as const) block([x, 0.1, z], [0.98, 0.2, 0.98], color, 0.05);
  group({ at: [-0.02, 0.2, 0.42], turn: [0, 0, -17], scale: 0.86 }, () => {
    block([-0.4, 0.85, 0], [0.8, 1.1, 0.8], { color: '#dfa458', gloss: 0.5 }, 0.03);
    for (const y of [0.17, 1.53]) block([-0.4, y, 0], [0.84, 0.32, 0.84], { color: '#2c6fb3', gloss: 0.6 }, 0.08);
    ball([-0.4, 1.69, 0], [0.36, 0.05, 0.36], '#fff3d6');
  });
  const flower = (x: number, z: number, high: number, color: string) => {
    rod([x, 0, z], [x, high, z], 0.03, '#3f8f3f');
    // 1.257: a fifth of a turn.
    for (let i = 0; i < 5; i++) ball([x + Math.sin(i * 1.257) * 0.13, high + Math.cos(i * 1.257) * 0.13, z], [0.17, 0.17, 0.1], color);
    ball([x, high, z + 0.04], 0.14, '#8a4b17');
  };
  flower(1.05, 1.15, 0.42, '#f6d04d');
  flower(-1.05, -0.45, 0.75, '#f08bb0');
  flower(1.0, -0.6, 0.95, '#ffffff');
}
