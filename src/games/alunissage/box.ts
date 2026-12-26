import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, turned, rod, group }: BoxKit) {
  room({ ground: '#2a3342', far: '#0c1320', eye: [0.3, 1.7, 4.9], at: [0, 0.72, 0], night: true });
  block([0, 0.06, 0], [1.9, 0.12, 1.2], { color: '#9ba8b6', metal: true }, 0.02);
  block([0, 0.13, 0.56], [1.9, 0.04, 0.08], { color: '#d8ab4e', metal: true });
  turned([0, 0.24, 0], [[0.01, 0], [0.26, 0.58], [0.01, 0.58]], { color: '#ffb347', glow: 0.95 });
  group({ at: [0, 0.96, 0] }, () => {
    turned([0, -0.18, 0], [[0.42, 0], [0.54, 0.12], [0.54, 0.42], [0.42, 0.52], [0.01, 0.52]], { color: '#d6a338', metal: true, gloss: 0.7 });
    block([0, 0.54, 0], [0.56, 0.42, 0.5], { color: '#cfd6de', gloss: 0.45 }, 0.06);
    ball([0, 0.86, 0.1], 0.09, { color: '#e6c56e', metal: true });
    rod([-0.42, -0.1, 0.26], [-0.72, -0.58, 0.42], 0.035, { color: '#9eaab8', metal: true });
    rod([0.42, -0.1, 0.26], [0.72, -0.58, 0.42], 0.035, { color: '#9eaab8', metal: true });
    rod([-0.42, -0.1, -0.26], [-0.72, -0.58, -0.42], 0.035, { color: '#9eaab8', metal: true });
    rod([0.42, -0.1, -0.26], [0.72, -0.58, -0.42], 0.035, { color: '#9eaab8', metal: true });
  });
}
