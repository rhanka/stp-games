import type { BoxKit } from '../../core/box';
import type { Point2 } from '../../gl3d/shapes';

const DROP: readonly Point2[] = [[0, 0.42], [0.24, 0.08], [0.3, -0.14], [0.18, -0.34], [0, -0.4], [-0.18, -0.34], [-0.3, -0.14], [-0.24, 0.08]];
const SHIELD: readonly Point2[] = [[-0.28, 0.34], [0.28, 0.34], [0.28, -0.02], [0.18, -0.24], [0, -0.4], [-0.18, -0.24], [-0.28, -0.02]];

export function drawBox({ room, block, turned, cut, group }: BoxKit) {
  const brass = { color: '#e6b84c', metal: true, gloss: 0.9 };
  const silver = { color: '#e4e9ef', metal: true, gloss: 0.95 };
  const steel = { color: '#5682b6', metal: true, gloss: 0.85 };
  room({ ground: '#3c1824', far: '#1c0b11', eye: [0.18, 2.35, 4.7], at: [0, 0.2, 0] });
  block([0, 0.06, 0], [2.25, 0.14, 1.55], { color: '#54321c', gloss: 0.45 }, 0.06);
  block([0, 0.11, 0], [1.96, 0.08, 1.28], { color: '#381622', gloss: 0.05 }, 0.02);
  group({ at: [-0.66, 0.2, 0.18], turn: [-75, 0, -14] }, () => cut([0, 0, 0], DROP, 0.09, brass, 0.025));
  group({ at: [0, 0.24, -0.05], turn: [-75, 0, 0] }, () => turned([0, 0, 0], [[0.34, 0], [0.36, 0.06], [0.24, 0.1], [0, 0.1]], silver));
  group({ at: [0.66, 0.2, 0.16], turn: [-75, 0, 14] }, () => cut([0, 0, 0], SHIELD, 0.09, steel, 0.025));
}
