/** The box of the shelf: a lit lantern on a red blanket, two cards, and the fox asleep in the snow. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [FUR, WHITE, IRON, PAPER, RED] = ['#d9702c', '#faf0e0', '#3a3440', '#fbf3e0', [0.68, 0.13, 0.09, 1]] as const;
export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#a9bfe0', far: '#1b2447', eye: [0.3, 1.9, 5.7], at: [0, 0.85, 0], night: true });
  block([0, 0.05, 0.1], [2.3, 0.1, 1.9], '#8f2333', 0.04);
  for (const side of [-1, 1]) block([side * 1.04, 0.055, 0.1], [0.1, 0.11, 1.92], '#f1dcbc', 0.02);
  // Two firs behind.
  for (const [x, z, k] of [[-1.05, -1.3, 1], [1.2, -1.5, 0.85]]) group({ at: [x, 0, z], scale: k }, () => {
    for (let i = 0; i < 3; i++) {
      turned([0, 0.25 + i * 0.5, 0], [[0, 0.1], [0.72 - i * 0.18, 0], [0.2, 0.62], [0, 0.72]], i % 2 ? '#3a6d59' : '#2c5a4c');
      turned([0, 0.27 + i * 0.5, 0], [[0.42 - i * 0.1, 0.34], [0.2, 0.66], [0, 0.76]], '#e6eefa');
    }
  });
  // The lantern.
  group({ at: [-0.28, 0.1, -0.15] }, () => {
    block([0, 0.06, 0], [0.86, 0.12, 0.7], { color: IRON, metal: true }, 0.03);
    block([0, 0.66, 0], [0.62, 1.08, 0.48], { color: '#ffc24d', glow: 0.95 }, 0.05);
    for (const x of [-1, 1]) for (const z of [-1, 1]) rod([x * 0.36, 0.1, z * 0.28], [x * 0.36, 1.22, z * 0.28], 0.035, { color: IRON, metal: true });
    block([0, 1.25, 0], [0.9, 0.1, 0.74], { color: IRON, metal: true }, 0.03);
    turned([0, 1.3, 0], [[0, 0], [0.36, 0], [0.12, 0.26], [0, 0.28]], { color: IRON, metal: true });
  });
  const card = (x: number, z: number, turn: number, rank: string) => group({ at: [x, 0.52, z], turn: [-14, turn, turn * -0.4] }, () => block([0, 0, 0], [0.62, 0.86, 0.05], {
    color: PAPER, on: 'front', print(r, width, height) {
      r.text(rank, width / 2, height * 0.36, 66, RED, { weight: 'bold' });
      r.poly([width / 2, height * 0.62, width * 0.68, height * 0.76, width / 2, height * 0.9, width * 0.32, height * 0.76], RED);
    },
  }, 0.02));
  card(-0.72, 0.6, 14, 'A');
  card(-0.12, 0.74, 2, '2');
  // The fox, curled up.
  group({ at: [0.68, 0.1, 0.55], turn: [0, -14, 0], scale: 0.86 }, () => {
    ball([0, 0.2, 0], [1.02, 0.5, 0.78], FUR);
    for (let i = 0; i < 8; i++) ball([0.5 * Math.cos(2.5 - i * 0.26), 0.14, 0.42 * Math.sin(2.5 - i * 0.26)], 0.27 - Math.abs(i - 4) * 0.02, i < 3 ? WHITE : '#a94d1c');
    group({ at: [-0.2, 0.34, 0.3] }, () => {
      ball([0, 0, 0], [0.44, 0.36, 0.36], FUR);
      ball([0, -0.05, 0.18], [0.2, 0.16, 0.24], WHITE);
      ball([0, -0.01, 0.31], 0.07, '#2a1c1c');
      for (const side of [-1, 1]) {
        cut([side * 0.14, 0.12, 0], [[-0.08, 0], [0.08, 0], [side * 0.02, 0.2]], 0.06, '#a94d1c');
        block([side * 0.1, 0.05, 0.165], [0.09, 0.02, 0.03], '#2a1c1c');
      }
    });
  });
}
