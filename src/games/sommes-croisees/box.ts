import type { BoxKit } from '../../core/box';

export function drawBox({ room, block }: BoxKit): void {
  const basalt = '#2c241e';
  const brass = '#c8a256';
  const ivory = '#efe5cf';
  const wood = '#8f7050';
  room({ ground: '#4f4032', far: '#282018', eye: [1.6, 2.35, 3.8], at: [0, 0.25, 0] });
  // Bevelled stone tray frame
  block([0, 0, 0], [2.4, 0.14, 2.4], wood, 0.05);
  block([0, 0.08, 0], [2.16, 0.06, 2.16], basalt, 0.02);
  // Diagonal-split dark basalt keystone stamped with brass bar framing three ivory tiles in an L-corner
  block([-0.5, 0.24, -0.5], [0.92, 0.28, 0.92], basalt, 0.04);
  block([-0.5, 0.39, -0.5], [0.84, 0.04, 0.07], brass, 0.01);
  // Sunken ivory tiles in L-corner (9, 7, 8)
  block([0.5, 0.2, -0.5], [0.88, 0.2, 0.88], ivory, 0.04);
  block([-0.5, 0.2, 0.5], [0.88, 0.2, 0.88], ivory, 0.04);
  block([0.5, 0.2, 0.5], [0.88, 0.2, 0.88], ivory, 0.04);
  // Raised brass trim corners
  block([0, 0.12, -1.04], [2.18, 0.14, 0.08], brass, 0.02);
  block([0, 0.12, 1.04], [2.18, 0.14, 0.08], brass, 0.02);
  block([-1.04, 0.12, 0], [0.08, 0.14, 2.18], brass, 0.02);
  block([1.04, 0.12, 0], [0.08, 0.14, 2.18], brass, 0.02);
}
