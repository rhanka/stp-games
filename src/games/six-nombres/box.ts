import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, turned, ball }: BoxKit) {
  const brass = { color: '#dfb152', gloss: 0.7, metal: true };
  const wood = '#e6cda0', slate = '#232c33';
  room({ ground: '#4a3121', far: '#281911', eye: [0.3, 2.3, 4.9], at: [0, 0.35, 0] });
  block([0, 0.9, -0.75], [1.95, 1.05, 0.14], slate, 0.04);
  turned([-0.68, 0, 0.35], [[0.42, 0], [0.4, 0.36], [0.22, 0.42], [0.18, 0.56], [0, 0.58]], brass);
  block([0.55, 0.18, 0.45], [0.85, 0.32, 0.85], wood, 0.08);
  ball([0.1, 0.2, 0.12], [0.24, 0.18, 0.24], brass);
}
