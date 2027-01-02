import type { BoxKit } from '../../core/box';

const [SNOW, ROCK, LIT, PLUM, RED, GOLD, NIGHT, SKIN] = ['#f4f1ff', '#8a5a94', '#f0a07c', '#6c2a86', '#e62e62', '#ffc53d', '#322a5e', '#a9694c'];
/** The box of the shelf: Sacha over the snow, between two peaks that bend like horns. Runs when the site is built. */
export function box({ room, block, ball, rod, cut, group, behind }: BoxKit): void {
  room({ ground: '#e7c3e6', far: '#5a3aa8', eye: [0.1, 1.35, 5.3], at: [0, 0.94, 0] });
  behind(() => {
    for (const side of [-1, 1]) {
      const horn = (z: number, depth: number, color: string, points: readonly (readonly [number, number])[]) => cut([0, 0, z], points.map(([x, y]) => [side * x, y] as const), depth, color, 0.04);
      horn(-1.1, 0.5, side < 0 ? ROCK : LIT, [[0.72, 0], [1.9, 0], [1.72, 0.8], [1.5, 1.35], [1.1, 1.3], [1.08, 0.9], [0.98, 0.5]]);
      horn(-1.1, 0.56, SNOW, [[1.02, 1.05], [1.28, 1.2], [1.4, 1.02], [1.64, 1.1], [1.45, 1.6], [1.15, 1.92], [0.62, 2.1], [0.92, 1.7], [1.06, 1.35]]);
    }
  });
  group({ at: [0, 0.5, 0.4], turn: [8, 24, -17] }, () => {
    block([0, 0, 0], [1.7, 0.05, 0.3], { color: GOLD, gloss: 0.7 }, 0.02);
    for (const side of [-1, 1]) {
      ball([side * 0.36, 0.12, 0], [0.25, 0.2, 0.3], RED);
      rod([side * 0.36, 0.16, 0], [side * 0.33, 0.46, 0.12], 0.1, NIGHT);
      rod([side * 0.33, 0.46, 0.12], [side * 0.1, 0.64, -0.06], 0.11, NIGHT);
      // Arms wide, and a glove at the end.
      rod([side * 0.2, 1.04, 0], [side * 0.64, side > 0 ? 1.3 : 0.9, 0.06], 0.08, RED);
      ball([side * 0.68, side > 0 ? 1.33 : 0.88, 0.06], 0.2, GOLD);
    }
    ball([0, 0.72, -0.02], [0.44, 0.34, 0.36], PLUM);
    ball([0, 0.95, 0], [0.5, 0.42, 0.38], RED);
    ball([0, 1.15, 0], [0.36, 0.14, 0.34], GOLD);
    ball([0, 1.35, 0.02], [0.36, 0.38, 0.36], SKIN);
    ball([0, 1.44, -0.02], [0.43, 0.34, 0.43], PLUM);
    block([0, 1.37, 0.17], [0.27, 0.11, 0.06], { color: '#ff7a3c', gloss: 0.9 }, 0.03);
    // The scarf behind.
    for (const i of [0, 1, 2, 3, 4]) group({ at: [-0.22 - i * 0.15, 1.17 + 0.05 * Math.sin(i * 1.4), -0.16], turn: [0, 0, 12 * Math.cos(i * 1.4)] }, () => block([0, 0, 0], [0.16, 0.15, 0.03], i % 2 ? GOLD : RED));
  });
}
