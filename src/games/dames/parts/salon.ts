/** The look for grown-ups: draughts of ivory and ebony on a board of maple and walnut, on the desk of the salon. */
import { drawDesk, inSalon } from '../../../boards/salon/desk';
import { STUFFS, toneOf } from '../../../gl3d/stuffs';
import type { Skin } from '../view3d';

const { brass, ebony, ivory, mahogany, maple, walnut } = STUFFS;
/** No two squares are quite alike, and none is made again in a picture. */
const TONES = [maple, walnut].map(({ color, material }) => Array.from({ length: 11 }, (_, i) => toneOf({ color, material, vary: 0.09 }, i)));
/** The pieces that wait behind the board: from 1, the ivory ones, and from -1 the ebony ones. */
const PILES = [{ x: -0.95, z: 0.1, high: 3, piece: 1 }, { x: 0, z: -0.3, high: 2, piece: -1 }, { x: 0.95, z: 0.1, high: 3, piece: -1 }] as const;

const salon: Skin = {
  white: { body: ivory.color, trim: ebony.color },
  // Ebony on walnut: a line of brass draws the edge.
  black: { body: ebony.color, trim: brass.color, line: brass.color },
  light: maple.color,
  dark: walnut.color,
  toneOf: (cell, isDark) => TONES[isDark ? 1 : 0][(cell * 7) % 11],
  border: mahogany.color,
  material: maple.material,
  things(r3, back, draw) {
    drawDesk(r3, back);
    r3.translate(2.6, 0.01, -back - 1.7);
    PILES.forEach(({ x, z, high, piece }, pile) => {
      r3.shadow(x + 0.06, 0.002, z + 0.06, 1, 1);
      for (let i = 0; i < high; i++) {
        r3.push();
        r3.translate(x + 0.02 * (((i * 7 + pile) % 3) - 1), i * 0.345, z + 0.02 * (((i * 5 + pile) % 3) - 1));
        r3.rotateY(i * 2.4 + pile);
        draw(piece);
        r3.pop();
      }
    });
  },
  lookOf: inSalon,
};

export default salon;
