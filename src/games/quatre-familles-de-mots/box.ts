import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, group }: BoxKit) {
  room({ ground: '#4b304d', far: '#2a182c', eye: [0.25, 2.2, 4.6], at: [0, 0.35, 0], night: true });
  group({ at: [0, 0.12, 0], turn: [-10, -14, 0] }, () => {
    block([0, -0.06, 0], [2.1, 0.14, 1.45], '#3d2417', 0.04);
    block([-0.48, 0.08, -0.34], [0.84, 0.12, 0.5], '#efe1c4', 0.03);
    block([0.48, 0.08, -0.34], [0.84, 0.12, 0.5], '#efe1c4', 0.03);
    block([0, 0.1, -0.34], [1.9, 0.16, 0.18], { color: '#c8a048', metal: true }, 0.02);
    block([-0.48, 0.06, 0.32], [0.84, 0.12, 0.5], '#f5ead3', 0.03);
    block([0.48, 0.06, 0.32], [0.84, 0.12, 0.5], '#f5ead3', 0.03);
  });
}
