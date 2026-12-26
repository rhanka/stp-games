import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, turned, rod, group }: BoxKit) {
  const brass = '#d9a441';
  const steel = '#b8c4d4';
  const cyan = '#32d2e8';
  const gold = '#f5cb5c';
  const wood = '#3f281b';
  room({ ground: '#282d47', far: '#161a2e', eye: [0.3, 2.55, 4.7], at: [0, 0.35, 0] });
  block([0, 0.08, 0], [2.4, 0.16, 1.5], wood, 0.05);
  turned([-0.68, 0.16, 0.05], [[0, 0], [0.46, 0], [0.5, 0.12], [0.44, 0.24], [0, 0.24]], { color: brass, metal: true, gloss: 0.78 });
  turned([0.68, 0.16, 0.05], [[0, 0], [0.46, 0], [0.5, 0.12], [0.44, 0.24], [0, 0.24]], { color: steel, metal: true, gloss: 0.8 });
  group({ at: [-0.68, 0.42, 0.05] }, () => {
    turned([0, 0, 0], [[0.42, 0], [0.52, 0], [0.52, 0.04], [0.42, 0.04]], { color: cyan, glow: 0.65 });
  });
  group({ at: [0.68, 0.42, 0.05] }, () => {
    turned([0, 0, 0], [[0.42, 0], [0.52, 0], [0.52, 0.04], [0.42, 0.04]], { color: gold, glow: 0.65 });
  });
  rod([-0.15, 0.72, -0.52], [-0.52, 0.44, -0.02], 0.05, brass);
  rod([0.15, 0.72, -0.52], [0.52, 0.44, -0.02], 0.05, steel);
}
