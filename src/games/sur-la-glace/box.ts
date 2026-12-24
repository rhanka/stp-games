/** The box: a penguin on its belly rushes past a fir, after a fish. */
import type { BoxKit } from '../../core/box';

const back = { color: '#35414f', gloss: 0.5 };
const beak = '#f2a32c';
const green = '#2e7a55';

export function drawBox({ room, block, ball, turned, group, rod }: BoxKit) {
  room({ ground: '#a9d8ea', far: '#dff1f8', eye: [0.6, 2.2, 5.3], at: [0, 0.75, 0] });
  group({ at: [-0.2, 0.02, 0.5], turn: [0, 62, 0], scale: 1.15 }, () => {
    ball([0, 0.29, -0.15], [0.6, 0.54, 0.98], back);
    ball([0, 0.24, -0.08], [0.53, 0.48, 0.94], '#fbf6ea');
    turned([0, 0.42, 0.3], [[0, 0], [0.24, 0], [0.26, 0.05], [0.24, 0.1], [0, 0.1]], '#4fae5a');
    ball([0, 0.64, 0.4], 0.46, back);
    for (const x of [-0.08, 0.08]) {
      ball([x, 0.64, 0.49], 0.29, '#fbf6ea');
      ball([x * 1.2, 0.7, 0.615], 0.055, { color: '#14181e', gloss: 0.9 });
      group({ at: [x * 3.4, 0.33, -0.1], turn: [0, 0, x * 700] }, () => ball([0, 0, 0], [0.5, 0.09, 0.26], back));
      ball([x * 1.7, 0.12, -0.68], [0.17, 0.08, 0.3], beak);
    }
    group({ at: [0, 0.61, 0.6], turn: [90, 0, 0] }, () => turned([0, 0, 0], [[0, 0], [0.075, 0], [0, 0.2]], beak));
  });
  group({ at: [0.98, 0.42, 0.75], turn: [0, 12, 14] }, () => {
    ball([0, 0, 0], [0.46, 0.3, 0.16], { color: '#ff8b3d', gloss: 0.6 });
    ball([-0.27, 0, 0], [0.14, 0.28, 0.06], '#ffc65c');
    ball([0.13, 0.04, 0.07], 0.04, '#14181e');
  });
  rod([0.75, 0, -1], [0.75, 0.3, -1], 0.1, '#6d4630');
  for (const [y, radius] of [[0.25, 0.62], [0.7, 0.49], [1.12, 0.35]]) turned([0.75, y, -1], [[0, 0], [radius, 0], [0.04, 0.72], [0, 0.73]], green);
  ball([0.75, 1.84, -1], [0.16, 0.16, 0.16], '#ffffff');
  block([0, -0.02, -2.4], [9, 0.3, 1.4], '#f4f9fc', 0.14);
}
