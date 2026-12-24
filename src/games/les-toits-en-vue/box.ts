/** The box of the shelf: a robin on its post in front of four houses, each taller than the one before: it sees four roofs. Runs when the site is built. */
import type { BoxKit } from '../../core/box';
import type { Color } from '../../gl/types';

const [ROOF, DOOR, BACK, CHEST, BEAK, POST, INK] = ['#8a4a3c', '#6b3f3a', '#8b6a4c', '#e8643c', '#f2b13c', '#7a5236', '#2b2740'];
const WALLS = ['#f08a6c', '#f4c04e', '#55b3b4', '#a57ad0'];
const LINE: Color = [0.17, 0.15, 0.25, 1];

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#86b25a', far: '#a9d6ea', eye: [-0.35, 1.9, 5.3], at: [0.08, 0.86, 0] });
  block([0.34, 0.02, -0.1], [2.3, 0.08, 0.9], '#e6d5b4');
  WALLS.forEach((wall, i) => {
    const x = -0.36 + i * 0.48;
    const tall = 0.46 + i * 0.36;
    block([x, tall / 2, -0.15], [0.46, tall, 0.5], wall, 0.02);
    cut([x, tall, -0.15], [[-0.28, -0.02], [0.28, -0.02], [0, 0.28]], 0.58, ROOF, 0.02);
    block([x, 0.17, 0.1], [0.13, 0.24, 0.04], DOOR, 0.01);
    for (let floor = 1; floor <= i; floor++) {
      for (const side of [-0.11, 0.11]) block([x + side, 0.19 + floor * 0.36, 0.1], [0.12, 0.16, 0.03], { color: '#ffe08a', glow: 0.7 }, 0.01);
    }
  });
  // The robin, and on its sign what it sees.
  rod([-0.98, 0, 0.55], [-0.98, 0.95, 0.55], 0.05, POST);
  block([-0.98, 0.48, 0.63], [0.46, 0.46, 0.06], {
    color: '#fffaf0', on: 'front',
    print: (r) => r.text('4', 50, 52, 84, LINE, { weight: 'label' }),
  }, 0.05);
  group({ at: [-0.98, 0.95, 0.55], turn: [0, -25, 0] }, () => {
    ball([0, 0.27, 0], [0.5, 0.48, 0.44], BACK);
    ball([0.09, 0.24, 0.03], [0.38, 0.42, 0.42], CHEST);
    ball([0.08, 0.54, 0], [0.38, 0.36, 0.36], BACK);
    ball([0.15, 0.5, 0.02], [0.28, 0.26, 0.34], CHEST);
    ball([0.17, 0.58, 0.155], 0.065, { color: INK, gloss: 0.9 });
    group({ at: [0.25, 0.53, 0], turn: [0, 0, -90] }, () => turned([0, 0, 0], [[0, 0], [0.06, 0], [0, 0.17]], BEAK));
    group({ at: [-0.3, 0.3, 0], turn: [0, 0, 30] }, () => ball([0, 0, 0], [0.42, 0.1, 0.16], BACK));
  });
}
