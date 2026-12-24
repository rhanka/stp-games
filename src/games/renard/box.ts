/** The box: the fox in the snow in front of the barn, and three geese that walk past in a row. */
import type { BoxKit, Look } from '../../core/box';

const [RUST, CREAM, INK, DOWN, SNOW, BEAK] = ['#e8742a', '#fff3dc', '#2a1c18', '#fafcff', '#eef2fb', '#f59a23'];

export function drawBox({ room, block, ball, turned, cut, rod, group }: BoxKit) {
  room({ ground: '#c4cde6', far: '#5c4f8f', eye: [0.1, 1.75, 5.1], at: [0, 0.82, 0] });
  // The barn.
  group({ at: [0.42, 0, -1.25], turn: [0, -10, 0] }, () => {
    block([0, 0.55, 0], [1.9, 1.1, 0.9], '#a8392f', 0.02);
    cut([0, 1.1, 0], [[-0.95, 0], [0.95, 0], [0, 0.66]], 0.88, '#a8392f');
    for (const side of [-1, 1]) {
      group({ at: [side * 0.53, 1.46, 0], turn: [0, 0, -side * 35] }, () => block([0, 0.05, 0], [1.3, 0.15, 1.12], SNOW, 0.05));
      block([side * 0.62, 0.62, 0.46], [0.27, 0.3, 0.04], { color: '#ffc864', glow: 0.9 }, 0.01);
    }
    block([0, 0.42, 0.46], [0.62, 0.84, 0.05], '#6b2a24', 0.01);
  });
  // Half sizes: `ball` wants whole ones.
  const egg = (x: number, y: number, z: number, wide: number, high: number, deep: number, look: Look) => ball([x, y, z], [2 * wide, 2 * high, 2 * deep], look);
  group({ at: [-0.68, 0, 0.35], turn: [0, 22, 0], scale: 1.55 }, () => {
    egg(0, 0.27, -0.05, 0.21, 0.28, 0.2, RUST);
    egg(0, 0.32, 0.07, 0.13, 0.21, 0.11, CREAM);
    egg(0, 0.68, 0.05, 0.23, 0.185, 0.18, RUST);
    egg(0.27, 0.11, 0, 0.11, 0.11, 0.21, RUST);
    egg(0.25, 0.11, 0.19, 0.08, 0.08, 0.12, CREAM);
    for (const side of [-1, 1]) {
      egg(side * 0.1, 0.62, 0.15, 0.1, 0.08, 0.09, CREAM);
      rod([side * 0.08, 0.02, 0.16], [side * 0.08, 0.24, 0.12], 0.04, INK);
      group({ at: [side * 0.14, 0.8, 0.02], turn: [0, 0, -side * 14] }, () => {
        turned([0, 0, 0], [[0, 0], [0.1, 0], [0.05, 0.14], [0, 0.24]], RUST);
      });
      egg(side * 0.09, 0.73, 0.21, 0.032, 0.04, 0.03, { color: INK, gloss: 0.8 });
    }
    egg(0, 0.61, 0.24, 0.075, 0.06, 0.11, RUST);
    egg(0, 0.625, 0.345, 0.038, 0.034, 0.03, { color: INK, gloss: 0.8 });
  });
  for (const [x, z] of [[0.12, 0.3], [0.62, 0.52], [1.1, 0.78]]) group({ at: [x, 0, z], turn: [0, 68, 0], scale: 0.95 }, () => {
    egg(0, 0.25, -0.04, 0.17, 0.17, 0.28, DOWN);
    rod([0, 0.3, 0.16], [0, 0.66, 0.2], 0.06, DOWN);
    egg(0, 0.69, 0.23, 0.09, 0.085, 0.11, DOWN);
    egg(0, 0.67, 0.36, 0.045, 0.03, 0.08, BEAK);
    egg(0.075, 0.72, 0.26, 0.022, 0.024, 0.02, INK);
    egg(0, 0.46, 0.18, 0.09, 0.045, 0.09, '#d23b35');
    block([0, 0.03, 0.03], [0.2, 0.05, 0.14], BEAK);
  });
}
