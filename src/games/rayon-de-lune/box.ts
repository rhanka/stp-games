import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, rod, group }: BoxKit) {
  room({ ground: '#1a243b', far: '#0f1628', eye: [0.3, 2.2, 4.9], at: [0, 0.45, 0], night: true });
  rod([-1.5, 0.72, 0.25], [0, 0.72, 0.05], 0.075, { color: '#fff2cc', glow: 0.95 });
  rod([0, 0.72, 0.05], [0.85, 0.45, 0.65], 0.075, { color: '#7ae7ff', glow: 0.95 });
  block([0, 0.08, 0.05], [0.76, 0.14, 0.76], { color: '#c89c46', metal: true }, 0.04);
  group({ at: [0, 0.7, 0.05], turn: [0, -34, 0] }, () => {
    block([0, 0, 0], [0.14, 1.05, 0.88], { color: '#c89c46', metal: true }, 0.04);
    block([0.02, 0, 0], [0.06, 0.88, 0.72], { color: '#ccefff', gloss: 0.9 }, 0.02);
  });
  ball([0.85, 0.22, 0.65], [0.38, 0.16, 0.38], { color: '#7ae7ff', glow: 0.85 });
  ball([0.85, 0.26, 0.65], 0.14, { color: '#fff3c4', glow: 0.95 });
}
