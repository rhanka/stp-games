/** The box of the shelf: the ferry asleep at dusk, its bell, its lantern and its flags. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [HULL, DECK, WOOD, BRASS] = ['#7a4326', '#d9a25f', '#9a6238', '#e9b64c'];

export function box({ room, block, ball, turned, cut, rod, group, behind }: BoxKit): void {
  room({ ground: '#33507a', far: '#e2854f', eye: [0.5, 1.75, 5.1], at: [0, 0.78, 0] });
  // The sun, half in the water, and its light on it.
  behind(() => {
    ball([-0.75, 0.62, -3.4], 1.35, { color: '#ffd27a', glow: 1 });
    for (const [x, z, long] of [[-0.95, 1.05, 0.7], [0.5, 1.25, 0.5], [-0.35, 1.5, 0.36]] as const) block([x, 0.01, z], [long, 0.02, 0.04], { color: '#ffc27a', glow: 0.7 });
  });
  group({ at: [0, 0.02, 0], turn: [0, 14, 2], scale: 0.9 }, () => {
    cut([0, 0.22, 0], [[-0.98, -0.2], [0.98, -0.2], [1.24, 0.2], [-1.24, 0.2]], 0.92, HULL, 0.05);
    block([0, 0.45, 0], [2.56, 0.08, 1.02], DECK);
    for (const x of [-0.7, 0.66]) {
      block([x, 0.72, -0.18], [0.56, 0.07, 0.24], WOOD);
      for (const side of [-0.2, 0.2]) block([x + side, 0.6, -0.18], [0.06, 0.22, 0.2], WOOD);
    }
    // The post, its bell, and a flag for each quay.
    rod([0, 0.45, 0], [0, 1.86, 0], 0.055, WOOD);
    rod([-0.04, 1.72, 0], [0.42, 1.72, 0], 0.04, WOOD);
    turned([0.36, 1.3, 0], [[0, 0.05], [0.2, 0], [0.13, 0.12], [0.1, 0.3], [0, 0.38]], { color: BRASS, metal: true });
    ball([0.36, 1.3, 0], 0.09, HULL);
    rod([0, 1.84, 0], [-1.16, 0.95, 0], 0.012, DECK);
    rod([-1.16, 0.46, 0], [-1.16, 1, 0], 0.035, WOOD);
    ['#d8503c', '#f2e3c0', '#3f9a72', '#3a78c0'].forEach((color, i) => cut([-0.2 - i * 0.25, 1.66 - i * 0.192, 0], [[-0.1, 0.08], [0.1, 0.1], [0, -0.22]], 0.02, color, 0.004));
    // The lantern that somebody has left.
    block([0.98, 0.52, 0.22], [0.24, 0.05, 0.24], '#262a3c');
    block([0.98, 0.68, 0.22], [0.18, 0.28, 0.18], { color: '#ffd984', glow: 1 });
    turned([0.98, 0.82, 0.22], [[0, 0], [0.17, 0], [0.04, 0.13], [0, 0.13]], '#262a3c');
  });
}
