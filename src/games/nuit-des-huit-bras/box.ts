/** The box of the shelf: a lit lighthouse that an arm holds, and the keeper on its ledge. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [STONE, BAND, ARM, PALE, GOLD, NIGHT, WARM] = ['#c9d6df', '#9c4a48', '#ef6f8e', '#ffc2c9', '#ffd23f', '#16334d', '#ffb02e'];

export function box({ room, block, ball, turned, rod }: BoxKit): void {
  room({ ground: '#123a4c', far: '#0d1b2e', eye: [0.4, 1.6, 5.4], at: [0, 1.05, 0], night: true });
  turned([0.1, 0, -0.2], [[0, 0], [0.78, 0], [0.56, 1.5], [0.72, 1.55], [0.72, 1.62], [0, 1.62]], STONE);
  turned([0.1, 0.5, -0.2], [[0, 0], [0.715, 0], [0.655, 0.42], [0, 0.42]], BAND);
  turned([0.1, 1.62, -0.2], [[0, 0], [0.36, 0], [0.36, 0.5], [0, 0.5]], { color: WARM, glow: 1 });
  turned([0.1, 2.12, -0.2], [[0, 0], [0.5, 0], [0, 0.4]], NIGHT);
  let last: [number, number, number] | null = null;
  for (let i = 0; i <= 10; i++) {
    const [turn, size] = [-2.4 + i * 0.66, 0.27 - i * 0.019];
    const at: [number, number, number] = [0.1 + Math.sin(turn) * 0.98, 0.12 + i * 0.16, -0.2 + Math.cos(turn) * 0.98];
    if (last) rod(last, at, size, ARM);
    ball(at, size * 2, ARM);
    if (i > 4 && i % 2) ball([at[0], at[1] - size * 0.5, at[2] + size * 0.75], size * 0.8, PALE);
    last = at;
  }
  // The keeper and its lantern.
  ball([-0.75, 0.42, 0.75], [0.44, 0.56, 0.4], GOLD);
  ball([-0.75, 0.82, 0.77], 0.32, '#f3c39b');
  turned([-0.75, 0.9, 0.75], [[0, 0], [0.3, 0], [0.2, 0.08], [0.14, 0.24], [0, 0.28]], GOLD);
  block([-0.36, 0.5, 0.95], [0.18, 0.26, 0.18], { color: WARM, glow: 1 }, 0.03);
}
