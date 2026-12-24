/** The box of the shelf: a teapot on a stool and a lamp on a small stage, and the elephant that their shadow makes on the cloth. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [CLOTH, SHADOW, RED, WOOD, BRASS, POT] = ['#ffe3a8', '#2a2036', '#a5283a', '#8a5a34', '#e0ab4c', '#6fa6bd'];

export function box({ room, block, ball, turned, cut, rod, group, behind }: BoxKit): void {
  room({ ground: '#4a1f33', far: '#1c1024', eye: [0.1, 1.6, 5.1], at: [0, 0.94, 0] });
  // The curtains, open. The stage alone, narrower, is what stands on the start page.
  behind(() => {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) turned([side * (1.18 + i * 0.16), 0, -0.6 + (i % 2) * 0.08], [[0, 0], [0.1, 0], [0.08, 2.3], [0, 2.3]], i % 2 ? RED : '#7d1d2e');
  });
  // The stage, the cloth and its light.
  block([0, 0.07, 0.05], [2.16, 0.14, 1.5], WOOD);
  block([0, 1.02, -0.62], [1.96, 1.72, 0.05], { color: CLOTH, glow: 0.7 });
  cut([0, 1.92, -0.44], [[-1.08, 0.16], [1.08, 0.16], [1.08, 0], [0.72, -0.16], [0.36, 0], [0, -0.16], [-0.36, 0], [-0.72, -0.16], [-1.08, 0]], 0.08, RED, 0.02);
  rod([-1.12, 2.1, -0.44], [1.12, 2.1, -0.44], 0.035, { color: BRASS, metal: true });
  // The shadow: body, head, legs, a tail and a trunk held high.
  group({ at: [0.1, 1.08, -0.56], scale: 0.86 }, () => {
    ball([0.2, 0.18, 0], [1.02, 0.72, 0.06], SHADOW);
    ball([-0.36, 0.38, 0], [0.56, 0.54, 0.06], SHADOW);
    for (const x of [-0.12, 0.08, 0.38, 0.56]) block([x, -0.24, 0], [0.15, 0.5, 0.05], SHADOW, 0.02);
    const trunk = [[-0.52, 0.32], [-0.74, 0.2], [-0.9, 0.3], [-0.94, 0.48], [-0.88, 0.66]] as const;
    trunk.slice(1).forEach(([x, y], i) => {
      rod([...trunk[i], 0], [x, y, 0], 0.075 - i * 0.01, SHADOW);
      ball([x, y, 0], 0.15 - i * 0.02, SHADOW);
    });
    rod([0.68, 0.28, 0], [0.8, 0.02, 0], 0.025, SHADOW);
  });
  // The stool, and the teapot on it.
  group({ at: [0.44, 0.14, 0.34] }, () => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) rod([x * 0.24, 0, z * 0.16], [x * 0.19, 0.3, z * 0.12], 0.035, '#6d4326');
    block([0, 0.33, 0], [0.62, 0.08, 0.42], '#b57a45');
    turned([0, 0.37, 0], [[0, 0], [0.13, 0], [0.22, 0.12], [0.12, 0.32], [0, 0.32]], { color: POT, gloss: 0.7 });
    ball([0, 0.73, 0], 0.08, POT);
    rod([-0.18, 0.5, 0], [-0.4, 0.68, 0], 0.045, POT);
    const handle = [[0.18, 0.62], [0.36, 0.58], [0.2, 0.46]] as const;
    handle.slice(1).forEach(([x, y], i) => rod([...handle[i], 0], [x, y, 0], 0.028, POT));
  });
  // The lamp, turned towards them.
  group({ at: [-0.7, 0.14, 0.5], turn: [0, 24, 0] }, () => {
    turned([0, 0, 0], [[0, 0], [0.2, 0], [0.04, 0.1], [0.04, 0.36], [0, 0.36]], { color: BRASS, metal: true });
    group({ at: [-0.06, 0.46, 0], turn: [0, 0, -78] }, () => {
      turned([0, -0.1, 0], [[0, 0], [0.1, 0], [0.2, 0.28], [0.16, 0.28], [0, 0.1]], { color: BRASS, metal: true });
      ball([0, 0.13, 0], 0.24, { color: '#fff0c0', glow: 1 });
    });
  });
}
