/** The box: a grey cloud with its drops over a teddy bear and a ball. */
import type { BoxKit } from '../../core/box';

export function drawBox({ room, ball, rod, group }: BoxKit) {
  room({ ground: '#8fc25a', far: '#4d86b5', eye: [0, 1.9, 5.2], at: [0, 1.05, 0] });
  for (const [x, y, z, size] of [[-0.75, 2, 0, 0.95], [0.75, 2, 0, 0.95], [-0.25, 2.3, 0, 1.2], [0.35, 2.2, 0.05, 1.1], [0, 1.95, 0.2, 1]]) ball([x, y, z], size, '#64769a');
  for (const [x, y] of [[-0.8, 1.25], [-0.3, 1.45], [0.25, 1.2], [0.8, 1.4]]) {
    ball([x, y, 0.4], [0.13, 0.2, 0.13], '#cfeaff');
    rod([x, y + 0.04, 0.4], [x, y + 0.19, 0.4], 0.025, '#cfeaff');
  }
  group({ at: [-0.42, 0, 0.7], turn: [0, 14, 0], scale: 1.25 }, () => {
    ball([0, 0.26, 0], [0.5, 0.52, 0.44], '#9a6440');
    ball([0, 0.25, 0.14], [0.3, 0.34, 0.24], '#fff3d6');
    ball([0, 0.66, 0.03], [0.48, 0.44, 0.44], '#9a6440');
    ball([0, 0.6, 0.23], [0.22, 0.17, 0.14], '#fff3d6');
    ball([0, 0.64, 0.3], 0.07, '#2a211c');
    for (const side of [-1, 1]) {
      ball([side * 0.19, 0.86, 0], 0.18, '#9a6440');
      ball([side * 0.1, 0.72, 0.235], 0.06, '#2a211c');
      ball([side * 0.27, 0.34, 0.08], [0.16, 0.3, 0.18], '#9a6440');
      ball([side * 0.17, 0.08, 0.24], [0.2, 0.18, 0.28], '#9a6440');
    }
  });
  ball([0.72, 0.36, 0.75], 0.72, { color: '#e0463c', gloss: 0.6 });
  ball([0.8, 0.52, 1.06], 0.2, '#ffc93c');
}
