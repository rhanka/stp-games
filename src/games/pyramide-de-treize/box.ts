/** The box of the shelf: a pyramid of stone steps on the sand, two cards that make thirteen, and the cat of the camp. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [FUR, PAPER, RED] = ['#3a332f', '#fbf3e0', [0.68, 0.13, 0.09, 1]] as const;
export function box({ room, block, ball, turned, cut, group }: BoxKit): void {
  room({ ground: '#dcb271', far: '#f3dcae', eye: [0.3, 1.9, 5.7], at: [0, 0.85, 0] });
  for (let i = 0; i < 7; i++) block([-0.1, 0.12 + i * 0.24, -1.3], [2.9 - i * 0.4, 0.24, 2.4 - i * 0.33], i % 2 ? '#c99c5b' : '#dfb677', 0.03);
  cut([-0.1, 1.68, -1.3], [[-0.25, 0], [0.25, 0], [0, 0.42]], 0.3, { color: '#f2b632', gloss: 0.6 }, 0.02);
  const card = (x: number, turn: number, rank: string) => group({ at: [x, 0.58, 0.62], turn: [-12, turn, turn * -0.5] }, () => block([0, 0, 0], [0.76, 1.06, 0.05], {
    color: PAPER, on: 'front', print(r, width, height) {
      r.text(rank, width / 2, height * 0.36, 66, RED, { weight: 'bold' });
      r.poly([width / 2, height * 0.62, width * 0.68, height * 0.76, width / 2, height * 0.9, width * 0.32, height * 0.76], RED);
    },
  }, 0.02));
  card(-0.68, 12, '8');
  card(0.12, -8, '5');
  // The cat, at the right of the cards.
  group({ at: [0.83, 0, 0.8], turn: [0, -18, 0] }, () => {
    turned([0, 0, 0], [[0, 0], [0.25, 0.03], [0.27, 0.2], [0.17, 0.48], [0, 0.55]], FUR);
    ball([0, 0.62, 0.05], [0.42, 0.37, 0.38], FUR);
    for (const side of [-1, 1]) {
      cut([side * 0.13, 0.74, 0.04], [[-0.08, 0], [0.08, 0], [side * 0.03, 0.2]], 0.06, FUR);
      ball([side * 0.09, 0.65, 0.225], [0.09, 0.1, 0.05], { color: '#f4d35e', gloss: 0.7 });
      ball([side * 0.09, 0.65, 0.25], [0.03, 0.08, 0.02], '#1d1714');
    }
    turned([0, 0.42, 0.02], [[0.17, 0], [0.2, 0.03], [0.17, 0.06]], { color: '#2fb0a5', gloss: 0.6 });
  });
}
