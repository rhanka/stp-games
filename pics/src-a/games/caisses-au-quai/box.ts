/** The box: an otter in a yellow oilskin, a paw on its crate. */
import type { BoxKit } from '../../core/box';

const fur = { color: '#6b4630', gloss: 0.15 };
const coat = { color: '#f2bf2b', gloss: 0.6 };
const black = { color: '#231815', gloss: 0.8 };
const pale = '#ecd9ba';

export function drawBox({ room, block, ball, group, rod, turned }: BoxKit) {
  room({ ground: '#c9923f', far: '#4f9fb4', eye: [0.2, 1.9, 5], at: [0, 0.82, 0] });
  const [wood, slat] = ['#d08a45', '#f0bd74'];
  group({ at: [0.62, 0, -0.05], turn: [0, 16, 0], scale: 0.95 }, () => {
    block([0, 0.5, 0], [0.92, 0.92, 0.92], wood, 0.02);
    for (const a of [-0.43, 0.43]) {
      for (const b of [-0.43, 0.43]) block([a, 0.5, b], [0.14, 1, 0.14], slat, 0.03);
      block([0, 0.5 + a, 0.43], [0.8, 0.14, 0.13], slat, 0.03);
      block([a, 0.93, 0], [0.13, 0.14, 0.8], slat, 0.03);
    }
    block([0, 0.93, -0.43], [0.8, 0.14, 0.13], slat, 0.03);
    group({ at: [0, 0.5, 0.465], turn: [0, 0, 45] }, () => block([0, 0, 0], [1, 0.13, 0.05], slat, 0.02));
  });
  group({ at: [-0.42, 0, 0.1], turn: [0, 6, 0], scale: 1.38 }, () => {
    // A long tail, thick where it begins.
    rod([-0.1, 0.12, -0.05], [-0.42, 0.1, 0.12], 0.1, fur);
    ball([-0.42, 0.1, 0.12], 0.19, fur);
    rod([-0.42, 0.09, 0.12], [-0.4, 0.07, 0.42], 0.075, fur);
    ball([-0.4, 0.07, 0.42], [0.14, 0.13, 0.26], fur);
    for (const x of [-0.13, 0.13]) ball([x, 0.05, 0.2], [0.18, 0.1, 0.3], fur);
    turned([0, 0.06, 0], [[0, 0], [0.29, 0], [0.29, 0.16], [0.23, 0.46], [0.15, 0.58], [0, 0.58]], coat);
    turned([0, 0.61, 0], [[0, 0], [0.18, 0], [0.18, 0.06], [0, 0.06]], '#2f6b62');
    // A wide flat head, pale below, with small ears at its sides.
    ball([0, 0.86, 0], [0.58, 0.42, 0.46], fur);
    ball([0, 0.8, 0.05], [0.52, 0.29, 0.42], pale);
    ball([0, 0.89, 0.25], [0.13, 0.08, 0.07], black);
    for (const x of [-1, 1]) {
      ball([x * 0.26, 0.96, -0.02], 0.1, fur);
      ball([x * 0.07, 0.82, 0.23], [0.18, 0.13, 0.12], '#fbf3e4');
      ball([x * 0.13, 0.94, 0.18], 0.06, black);
      for (const y of [0.76, 0.83]) rod([x * 0.12, 0.81, 0.27], [x * 0.36, y, 0.24], 0.006, black);
    }
    rod([0.17, 0.52, 0.04], [0.4, 0.72, 0.18], 0.08, coat);
    ball([0.42, 0.74, 0.2], 0.17, fur);
    rod([-0.19, 0.52, 0.04], [-0.17, 0.38, 0.3], 0.08, coat);
    ball([-0.15, 0.37, 0.33], 0.16, fur);
  });
}
