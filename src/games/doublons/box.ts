import type { BoxKit } from '../../core/box';
import type { Point2 } from '../../gl3d/shapes';

const gem = (sides: number, radius: number, phase = 0): Point2[] => Array.from(
  { length: sides },
  (_, i) => [Math.cos(phase + (i * Math.PI * 2) / sides) * radius, Math.sin(phase + (i * Math.PI * 2) / sides) * radius] as const,
);

export function drawBox({ room, block, cut, group }: BoxKit) {
  room({ ground: '#25394a', far: '#14202c', eye: [0.3, 2.5, 4.9], at: [0, 0.45, 0] });
  block([0, 0.14, 0], [2.2, 0.28, 1.9], '#8c5a32', 0.06);
  group({ at: [-0.48, 0.56, 0.08], turn: [-22, 18, 0] }, () => cut([0, 0, 0], gem(6, 0.52), 0.34, { color: '#cf2b5c', gloss: 0.7 }, 0.1));
  group({ at: [0.48, 0.62, -0.06], turn: [-18, -22, 0] }, () => cut([0, 0, 0], gem(8, 0.58, Math.PI / 8), 0.38, { color: '#2b70cf', gloss: 0.7 }, 0.12));
}
