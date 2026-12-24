/** The box of the shelf: two green hills, three cards that follow each other, flowers, and the marmot. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [FUR, DARK, BELLY, PAPER, RED] = ['#a9743f', '#7c5029', '#e3bd84', '#fbf3e0', [0.68, 0.13, 0.09, 1]] as const;
export function box({ room, block, ball, turned, group }: BoxKit): void {
  room({ ground: '#79ad4c', far: '#bfe0f0', eye: [0.3, 1.9, 5.7], at: [0, 0.85, 0] });
  turned([-0.75, 0, -1.7], [[1.35, 0], [1.2, 0.5], [0.75, 1.15], [0.28, 1.46], [0, 1.5]], '#5f9a45');
  turned([1, 0, -2], [[1.4, 0], [1.2, 0.6], [0.7, 1.4], [0.24, 1.72], [0, 1.76]], '#74ae4f');
  for (const [x, y, z, k] of [[-1.25, 0.86, -1.05, 1], [1.45, 1, -1.2, 0.8]]) group({ at: [x, y, z], scale: k }, () => {
    block([0, 0.1, 0], [0.1, 0.4, 0.1], '#7d5836', 0.02);
    ball([0, 0.48, 0], [0.56, 0.6, 0.56], '#3f7d3a');
  });
  const card = (x: number, y: number, z: number, turn: number, rank: string) => group({ at: [x, y, z], turn: [-12, turn, turn * -0.6] }, () => block([0, 0, 0], [0.68, 0.95, 0.05], {
    color: PAPER, on: 'front', print(r, width, height) {
      r.text(rank, width / 2, height * 0.36, 66, RED, { weight: 'bold' });
      r.poly([width / 2, height * 0.62, width * 0.68, height * 0.76, width / 2, height * 0.9, width * 0.32, height * 0.76], RED);
    },
  }, 0.02));
  card(-0.88, 0.5, 0.35, 12, '6');
  card(-0.3, 0.62, 0.5, 2, '7');
  card(0.28, 0.74, 0.35, -8, '8');
  [['#f26d6d', -1], ['#f7a13d', -0.45], ['#c583e6', 0.1]].forEach(([color, x]) => group({ at: [x as number, 0.12, 1.2], turn: [50, 0, 0] }, () => {
    for (let i = 0; i < 6; i++) ball([0.12 * Math.cos(i * 1.047), 0.05, 0.12 * Math.sin(i * 1.047)], [0.15, 0.06, 0.15], color as string);
    ball([0, 0.08, 0], [0.13, 0.09, 0.13], '#f3b62e');
  }));
  // The marmot stands on its burrow.
  group({ at: [0.92, 0, 0.75], turn: [0, -14, 0] }, () => {
    ball([0, 0.02, 0], [0.86, 0.22, 0.7], '#8c6238');
    ball([0, 0.42, 0], [0.5, 0.84, 0.44], FUR);
    ball([0, 0.4, 0.1], [0.34, 0.6, 0.32], BELLY);
    for (const side of [-1, 1]) {
      ball([side * 0.22, 0.48, 0.14], [0.13, 0.34, 0.16], DARK);
      ball([side * 0.17, 1.13, 0], [0.14, 0.15, 0.1], DARK);
      ball([side * 0.1, 0.99, 0.2], 0.06, '#2b1a12');
    }
    ball([0, 0.93, 0.02], [0.46, 0.44, 0.42], FUR);
    ball([0, 0.85, 0.16], [0.28, 0.2, 0.2], BELLY);
    ball([0, 0.9, 0.26], [0.09, 0.06, 0.05], '#2b1a12');
    block([0, 0.82, 0.27], [0.06, 0.05, 0.02], '#fff8e8', 0.01);
  });
}
