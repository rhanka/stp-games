import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, rod, group }: BoxKit) {
  room({ ground: '#5c8a3b', far: '#315423', eye: [0.3, 2.1, 4.6], at: [0, 0.4, 0] });
  // Chestnut fence corner with two rails
  for (const [x, z] of [[-0.9, -0.5], [0.4, -0.5], [0.4, 0.7]]) {
    rod([x, 0, z], [x, 0.92, z], 0.09, '#5e422e');
  }
  rod([-0.9, 0.34, -0.5], [0.4, 0.34, -0.5], 0.055, '#8a6142');
  rod([-0.9, 0.68, -0.5], [0.4, 0.68, -0.5], 0.055, '#8a6142');
  rod([0.4, 0.34, -0.5], [0.4, 0.34, 0.7], 0.055, '#8a6142');
  rod([0.4, 0.68, -0.5], [0.4, 0.68, 0.7], 0.055, '#8a6142');
  // Small ivory plaque inside the fence
  block([-0.35, 0.06, 0.25], [0.68, 0.1, 0.68], '#f7f0df', 0.05);
  // Grazing sheep inside
  group({ at: [-0.25, 0.28, -0.05], turn: [0, 28, 0] }, () => {
    ball([0, 0, 0], [0.28, 0.2, 0.2], '#f4efe4');
    ball([0.28, -0.02, 0], 0.11, '#3a322b');
  });
}
