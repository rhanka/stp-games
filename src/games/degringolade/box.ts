/** The box of the shelf: the white racer in full slide on a wet street, its tyres throwing sparks. Runs when the site is built. */
import type { BoxKit, Look } from '../../core/box';

const [SHELL, NAVY] = ['#eef1fa', '#1b2140'];
const TYRE: Look = { color: '#14111f', gloss: 0.3 };
const NEON: Look = { color: '#37e0ff', glow: 1 };
const FIRE: Look = { color: '#ff7a2a', glow: 1 };

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#b01d78', far: '#3b1270', eye: [0.2, 1.9, 5.4], at: [0, 0.68, 0], night: true });
  group({ at: [0.06, 0.05, 0], turn: [0, -34, -6], scale: 0.84 }, () => {
    // Low nose, wide pods, high wing.
    cut([0, 0.36, 0], [[-0.36, -0.2], [0.36, -0.2], [0.3, 0.16], [-0.3, 0.16]], 1.5, { color: SHELL, gloss: 0.7 }, 0.05);
    block([0, 0.27, 1.02], [0.36, 0.22, 0.8], { color: SHELL, gloss: 0.7 }, 0.08);
    block([0, 0.41, 0.9], [0.13, 0.05, 1], NEON, 0.02);
    block([0, 0.14, 1.42], [1.24, 0.07, 0.3], NAVY, 0.03);
    for (const x of [-0.5, 0.5]) block([x, 0.32, -0.25], [0.36, 0.32, 0.8], { color: SHELL, gloss: 0.7 }, 0.08);
    block([0, 0.98, -0.95], [1.4, 0.07, 0.36], { color: SHELL, gloss: 0.7 }, 0.03);
    for (const x of [-0.68, 0.68]) block([x, 0.94, -0.95], [0.06, 0.32, 0.46], NAVY, 0.02);
    for (const x of [-0.3, 0.3]) rod([x, 0.45, -0.75], [x, 0.96, -0.95], 0.035, NAVY);
    for (const z of [0.95, -0.75]) block([0, 0.32, z], [1.5, 0.07, 0.1], NAVY);
    for (const x of [-0.8, 0.8]) for (const [z, size, turn] of [[0.95, 0.31, -24], [-0.75, 0.38, 0]] as const) {
      group({ at: [x, size, z], turn: [0, turn, 90] }, () => {
        const w = size * 0.42;
        turned([0, 0, 0], [[0, -w], [size * 0.8, -w], [size, -w * 0.6], [size, w * 0.6], [size * 0.8, w], [0, w]], TYRE);
        turned([0, x < 0 ? w : -w, 0], [[0, -0.02], [size * 0.62, -0.02], [size * 0.62, 0.02], [0, 0.02]], NEON);
        turned([0, x < 0 ? w : -w, 0], [[0, -0.04], [size * 0.52, -0.04], [size * 0.52, 0.04], [0, 0.04]], NAVY);
      });
    }
    // The driver: a helmet with two ears and a band of light.
    turned([0, 0.42, -0.2], [[0, 0], [0.3, 0], [0.22, 0.34], [0, 0.4]], NAVY);
    ball([0, 1.04, -0.18], [0.64, 0.58, 0.64], { color: SHELL, gloss: 0.8 });
    block([0, 1.04, 0.09], [0.5, 0.15, 0.14], NEON, 0.06);
    for (const side of [-1, 1]) cut([side * 0.19, 1.36, -0.2], [[-0.12, -0.14], [0.12, -0.14], [side * 0.06, 0.24]], 0.1, NAVY, 0.02);
  });
  // What a slide throws.
  for (const [x, y, z, long] of [[0.5, 0.1, 1, 0.3], [0.85, 0.1, 0.75, 0.4], [1.05, 0.2, 0.4, 0.3], [0.7, 0.3, 1, 0.25]] as const) rod([x, y, z], [x + long, y + long * 0.45, z], 0.028, FIRE);
}
