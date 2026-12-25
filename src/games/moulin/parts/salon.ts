/** The look for grown-ups: pieces of ivory and ebony on a slab of slate, its lines of brass, on the desk of the salon. */
import { drawDesk, inSalon } from '../../../boards/salon/desk';
import type { Skin } from '../../../boards/types';
import { STUFFS } from '../../../gl3d/stuffs';

const { baize, brass, ebony, ivory, slate } = STUFFS;
/** The spare pieces, beside and behind the board. */
const PILES = [{ x: -0.6, z: 0.1, high: 3, piece: 1 }, { x: 0.4, z: -0.2, high: 2, piece: 2 }] as const;

const salon: Skin = {
  discs: { dark: ebony.color, light: ivory.color, line: brass.color },
  board: { slab: slate, line: brass },
  cloth: baize.color,
  things(r3, back, disc) {
    drawDesk(r3, back);
    r3.translate(1.9, 0.01, -back - 1.5);
    PILES.forEach(({ x, z, high, piece }, pile) => {
      r3.shadow(x + 0.05, 0.002, z + 0.05, 0.9, 0.9);
      for (let i = 0; i < high; i++) {
        r3.push();
        r3.translate(x + 0.02 * (((i * 7 + pile) % 3) - 1), i * 0.265, z + 0.02 * (((i * 5 + pile) % 3) - 1));
        r3.rotateY(i * 2.4 + pile);
        disc(piece);
        r3.pop();
      }
    });
  },
  lookOf: inSalon,
};

export default salon;
