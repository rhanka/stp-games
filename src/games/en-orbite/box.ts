import type { BoxKit } from '../../core/box';

export function drawBox({ room, ball, turned, rod, group }: BoxKit) {
  room({ ground: '#14202b', far: '#0b1219', eye: [0.25, 2.0, 4.9], at: [0, 0.55, 0], night: true });
  // Copper planet on a thin brass arm with an ivory ring.
  rod([-0.55, 0, -0.15], [-0.55, 0.72, -0.15], 0.045, { color: '#c89b4a', metal: true });
  ball([-0.55, 0.78, -0.15], 0.42, { color: '#b56c44', gloss: 0.55 });
  group({ at: [-0.55, 0.78, -0.15], turn: [16, 0, -24] }, () => {
    turned([0, -0.02, 0], [[0.58, 0], [0.76, 0], [0.76, 0.04], [0.58, 0.04], [0.58, 0]], { color: '#e6d8bc', gloss: 0.5 });
  });
  // Thick blue enamel arrival ring standing upright.
  group({ at: [0.68, 0.78, 0.15], turn: [90, 0, -18] }, () => {
    turned([0, -0.08, 0], [[0.42, 0], [0.58, 0], [0.58, 0.16], [0.42, 0.16], [0.42, 0]], { color: '#2b7bb8', gloss: 0.75 });
  });
  // Small polished brass dart curving toward the ring.
  group({ at: [0.08, 0.96, 0.55], turn: [-14, -52, 8] }, () => {
    rod([0, 0, 0.24], [0, 0, -0.24], 0.075, { color: '#e6c677', metal: true });
  });
}
