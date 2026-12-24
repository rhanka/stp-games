/** The box of the shelf: a watering can and a lamp on a small stage, and the elephant that their shadow makes on the cloth. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [CLOTH, SHADOW, RED, WOOD, BRASS, TIN] = ['#ffe3a8', '#2a2036', '#a5283a', '#8a5a34', '#e0ab4c', '#7fa7b8'];

export function box({ room, block, ball, turned, cut, rod, group, behind }: BoxKit): void {
  room({ ground: '#4a1f33', far: '#1c1024', eye: [0.1, 1.75, 5.1], at: [0, 0.98, 0] });
  // The stage, the cloth and its light.
  block([0, 0.07, 0.1], [2.9, 0.14, 1.9], WOOD);
  block([0, 1.12, -0.72], [2.3, 1.9, 0.05], { color: CLOTH, glow: 0.7 });
  // The shadow: body, head, ear, legs and a trunk held high.
  group({ at: [0.14, 0.94, -0.66] }, () => {
    ball([0.2, 0.18, 0], [1.02, 0.72, 0.06], SHADOW);
    ball([-0.36, 0.38, 0], [0.56, 0.54, 0.06], SHADOW);
    for (const x of [-0.12, 0.08, 0.38, 0.56]) block([x, -0.24, 0], [0.15, 0.5, 0.05], SHADOW, 0.02);
    const trunk = [[-0.58, 0.32], [-0.76, 0.22], [-0.88, 0.32], [-0.92, 0.5], [-0.86, 0.68]] as const;
    trunk.slice(1).forEach(([x, y], i) => rod([...trunk[i], 0], [x, y, 0], 0.085 - i * 0.013, SHADOW));
    rod([0.7, 0.28, 0], [0.82, 0.02, 0], 0.025, SHADOW);
  });
  // The curtains, open.
  behind(() => {
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) turned([side * (1.2 + i * 0.13), 0.14, -0.5 + (i % 2) * 0.08], [[0, 0], [0.1, 0], [0.08, 2.1], [0, 2.1]], i % 2 ? RED : '#7d1d2e');
  });
  cut([0, 2.12, -0.42], [[-1.62, 0.2], [1.62, 0.2], [1.62, -0.04], [1.2, -0.2], [0.8, -0.04], [0.4, -0.2], [0, -0.04], [-0.4, -0.2], [-0.8, -0.04], [-1.2, -0.2], [-1.62, -0.04]], 0.1, RED, 0.02);
  rod([-1.66, 2.34, -0.4], [1.66, 2.34, -0.4], 0.04, { color: BRASS, metal: true });
  // The watering can that makes it.
  group({ at: [0.52, 0.14, 0.42], turn: [0, 20, 0], scale: 0.85 }, () => {
    turned([0, 0, 0], [[0, 0], [0.32, 0], [0.28, 0.5], [0.22, 0.52], [0, 0.52]], { color: TIN, gloss: 0.6 });
    rod([-0.24, 0.16, 0], [-0.72, 0.6, 0], 0.05, TIN);
    group({ at: [-0.74, 0.62, 0], turn: [0, 0, 48] }, () => turned([0, 0, 0], [[0.05, 0], [0.14, 0.1], [0, 0.1]], TIN));
    const handle = [[0.24, 0.44], [0.46, 0.52], [0.52, 0.3], [0.28, 0.12]] as const;
    handle.slice(1).forEach(([x, y], i) => rod([...handle[i], 0], [x, y, 0], 0.035, TIN));
  });
  // The lamp in front.
  group({ at: [-0.92, 0.14, 0.72], turn: [0, 24, 0] }, () => {
    turned([0, 0, 0], [[0, 0], [0.24, 0], [0.2, 0.07], [0.04, 0.1], [0.04, 0.4], [0, 0.4]], { color: BRASS, metal: true });
    group({ at: [0, 0.52, 0], turn: [-72, 0, 0] }, () => {
      turned([0, -0.18, 0], [[0, 0], [0.12, 0], [0.24, 0.32], [0.2, 0.32], [0, 0.1]], { color: BRASS, metal: true });
      ball([0, 0.1, 0], 0.26, { color: '#fff0c0', glow: 1 });
    });
  });
}
