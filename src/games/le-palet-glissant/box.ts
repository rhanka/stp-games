import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, turned }: BoxKit) {
  const ice = '#cde6f2', wood = '#7a4e2d', red = '#992224', puck = '#1b2630';
  room({ ground: '#344c63', far: '#1c2c3c', eye: [0.35, 2.35, 4.4], at: [0, 0.2, 0] });
  block([0, 0.08, 0], [2.1, 0.16, 1.55], wood, 0.05);
  block([0, 0.17, 0], [1.86, 0.06, 1.32], ice, 0.02);
  turned([-0.46, 0.2, 0.22], [[0.29, 0], [0.29, 0.07], [0.16, 0.2], [0.1, 0.3], [0.15, 0.44], [0, 0.48]], red);
  turned([0.42, 0.2, -0.14], [[0.2, 0], [0.21, 0.08], [0.17, 0.11], [0, 0.11]], puck);
}
