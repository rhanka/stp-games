/** The box of the shelf: a cloud in a bad mood, far too big for its jar, with a small umbrella against its own rain. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [CLOUD, SHADE, GLASS, BRASS, RED, INK] = ['#dfe8ee', '#a9bccb', '#5fa3b8', '#d79a48', '#d8402f', '#16202e'];

export function box({ room, ball, turned, rod, cut, group }: BoxKit): void {
  room({ ground: '#2b4468', far: '#10203a', eye: [0.1, 1.9, 5.2], at: [0, 0.96, 0] });
  // The jar, its brass ring and its lid, which has jumped off.
  turned([0, 0, 0], [[0, 0], [0.62, 0], [0.7, 0.08], [0.7, 0.62], [0.55, 0.78], [0.55, 0.86], [0, 0.86]], { color: GLASS, gloss: 0.6 });
  turned([0, 0.76, 0], [[0.56, 0], [0.61, 0.02], [0.61, 0.12], [0.56, 0.14]], { color: BRASS, metal: true });
  group({ at: [0.98, 0.42, 0.3], turn: [0, 0, 62] }, () => turned([0, 0, 0], [[0, 0], [0.5, 0], [0.5, 0.12], [0, 0.14]], { color: BRASS, metal: true }));
  // Its label: a sun, which is not what is inside.
  group({ at: [0, 0.36, 0.66], turn: [-3, 0, 0] }, () => {
    cut([0, 0, 0], [[-0.34, -0.2], [0.34, -0.2], [0.34, 0.2], [-0.34, 0.2]], 0.08, '#f1e6cc', 0.01);
    ball([0, 0, 0.06], [0.2, 0.2, 0.05], '#f4b52c');
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      rod([x * 0.12, y * 0.12, 0.06], [x * 0.165, y * 0.165, 0.06], 0.014, '#f4b52c');
    }
  });
  // The cloud.
  for (const [x, y, z, size] of [[0, 1.3, 0, 1.05], [-0.55, 1.2, 0.02, 0.72], [0.55, 1.22, 0, 0.74], [-0.24, 1.6, -0.08, 0.72], [0.26, 1.62, -0.06, 0.66], [0, 1.02, 0.1, 0.86]] as const) ball([x, y, z], size, CLOUD);
  for (const side of [-1, 1]) {
    ball([side * 0.21, 1.4, 0.49], [0.24, 0.26, 0.12], '#ffffff');
    ball([side * 0.18, 1.37, 0.56], [0.11, 0.13, 0.05], { color: INK, gloss: 0.6 });
    rod([side * 0.1, 1.53, 0.56], [side * 0.36, 1.62, 0.5], 0.03, INK);
    ball([side * 0.4, 1.2, 0.47], [0.17, 0.1, 0.06], '#e79a94');
  }
  for (const [a, b] of [[-0.11, -0.04], [-0.04, 0.04], [0.04, 0.11]] as const) rod([a, a < -0.1 ? 1.13 : 1.17, 0.55], [b, b > 0.1 ? 1.13 : 1.17, 0.55], 0.024, INK);
  // The umbrella, and three drops.
  rod([-0.6, 1.02, 0.5], [-0.72, 1.7, 0.45], 0.025, '#5d3a22');
  group({ at: [-0.72, 1.64, 0.45], turn: [0, 0, 11], scale: 0.85 }, () => turned([0, 0, 0], [[0.42, 0], [0.38, 0.1], [0.24, 0.2], [0, 0.26]], RED));
  for (const [x, y] of [[0.78, 0.98], [0.9, 0.78], [-0.78, 0.72]] as const) ball([x, y, 0.28], [0.08, 0.13, 0.08], { color: SHADE, gloss: 0.6 });
}
