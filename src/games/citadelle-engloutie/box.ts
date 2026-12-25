/** The box of the shelf: a lit lantern on wet steps that go down into the sea, before the bronze wheel of a sluice in its arch of stone. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [STONE, EDGE, BRONZE, SEA] = ['#4b6266', '#7f9a98', '#b39a63', '#1d6f7c'];

export function box({ room, block, turned, ball, rod, group }: BoxKit): void {
  room({ ground: '#16333a', far: '#081519', eye: [0.4, 1.7, 5.1], at: [0, 0.92, 0], night: true });
  // The arch.
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) block([side * 0.98, 0.24 + i * 0.46, -0.5], [0.4, 0.44, 0.5], i % 2 ? STONE : EDGE, 0.05);
  for (let i = 0; i < 5; i++) { const angle = ((i + 0.5) / 5) * 180; group({ at: [0, 1.38, -0.5], turn: [0, 0, angle - 90] }, () => block([0, 0.98, 0], [0.58, 0.38, 0.5], i % 2 ? STONE : EDGE, 0.05)); }
  // The wheel, before the dark.
  block([0, 1, -0.72], [1.6, 2, 0.06], '#0b2026');
  group({ at: [0, 1.3, -0.42], turn: [90, 12, 0] }, () => turned([0, 0, 0], [[0.5, -0.06], [0.62, -0.06], [0.62, 0.06], [0.5, 0.06], [0.5, -0.06]], { color: BRONZE, metal: true }));
  for (const [x, y] of [[0.52, 0.16], [0.12, 0.53], [0.4, -0.37]]) rod([-x, 1.3 - y, -0.42], [x, 1.3 + y, -0.42], 0.045, { color: BRONZE, metal: true });
  ball([0, 1.3, -0.4], 0.24, { color: BRONZE, metal: true });
  // The steps, and the sea on the lowest one.
  for (let i = 0; i < 3; i++) block([-0.3 + i * 0.16, 0.36 - i * 0.12, 0.1 + i * 0.34], [1.7, 0.14, 0.36], i ? STONE : EDGE, 0.03);
  block([0, 0.04, 0.9], [2.5, 0.08, 1], { color: SEA, gloss: 0.9 });
  // The lantern.
  group({ at: [-0.42, 0.43, 0.16] }, () => {
    turned([0, 0, 0], [[0, 0], [0.2, 0], [0.2, 0.07], [0, 0.07]], { color: BRONZE, metal: true });
    ball([0, 0.27, 0], [0.26, 0.34, 0.26], { color: '#ffd27a', glow: 1 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) rod([x * 0.13, 0.05, z * 0.13], [x * 0.13, 0.48, z * 0.13], 0.018, BRONZE);
    turned([0, 0.47, 0], [[0, 0], [0.21, 0], [0.06, 0.13], [0, 0.13]], { color: BRONZE, metal: true });
  });
}
