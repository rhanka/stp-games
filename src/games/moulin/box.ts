/** The box: a windmill, and three pieces in a row in front of it. */
import type { BoxKit } from '../../core/box';

const [WOOD, SAIL] = ['#6d4a32', '#fdf4e0'];

export function drawBox({ room, block, ball, turned, rod, group }: BoxKit) {
  room({ ground: '#8fae57', far: '#7fc0dc', eye: [0.3, 1.7, 5], at: [0, 0.82, 0.1] });
  group({ at: [0, 0, -0.35], scale: 0.88 }, () => {
    turned([0, 0, 0], [[0, 0], [0.62, 0], [0.4, 1.32], [0.47, 1.34], [0.47, 1.4], [0, 1.4]], '#f4ead6');
    turned([0, 1.4, 0], [[0, 0], [0.52, 0], [0.34, 0.27], [0, 0.48]], '#a5432f');
    block([0, 0.26, 0.52], [0.3, 0.52, 0.12], WOOD, 0.03);
    block([0.02, 0.82, 0.46], [0.16, 0.19, 0.08], '#3d5a6b', 0.02);
    for (const turn of [20, 110, 200, 290]) {
      group({ at: [0, 1.36, 0.62], turn: [0, 0, turn] }, () => {
        rod([0, 0, 0], [0, 1.02, 0], 0.028, WOOD);
        block([0.13, 0.63, 0], [0.22, 0.7, 0.03], SAIL, 0.01);
        for (const y of [0.32, 0.53, 0.74, 0.95]) block([0.12, y, 0.02], [0.25, 0.025, 0.02], WOOD);
      });
    }
    ball([0, 1.36, 0.66], 0.16, '#a5432f');
  });
  // The line that is closed.
  block([0, 0.05, 0.78], [2.3, 0.1, 0.62], '#bdb4a2', 0.03);
  block([0, 0.1, 0.78], [1.9, 0.012, 0.05], '#4d4036');
  for (const x of [-0.76, 0, 0.76]) {
    turned([x, 0.1, 0.78], [[0, 0], [0.23, 0], [0.25, 0.03], [0.25, 0.14], [0.21, 0.18], [0, 0.18]], { color: '#3a2219', gloss: 0.5 });
    ball([x, 0.28, 0.78], [0.1, 0.03, 0.1], '#f6e7c8');
  }
}
