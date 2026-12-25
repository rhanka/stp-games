/** The look for grown-ups: discs of ebony and ivory on green felt, in a frame of walnut, on the desk of the salon. */
import { drawDesk, inSalon } from '../../../boards/salon/desk';
import { STUFFS, made, toneOf } from '../../../gl3d/stuffs';
import type { Skin } from '../view3d';

const { brass, ebony, felt, ivory, maple, walnut } = STUFFS;
/** Of the squares: no two are quite alike, and none is made again in a picture. */
const FELTS = Array.from({ length: 7 }, (_, i) => toneOf({ ...felt, vary: 0.03 }, i));
/** The spare discs, behind the board. */
const PILES = [{ x: -1.5, z: 0.1, high: 4 }, { x: -0.45, z: -0.25, high: 2 }, { x: 0.75, z: 0.05, high: 3 }] as const;

const salon: Skin = {
  discs: { ebony: ebony.color, ivory: ivory.color, line: brass.color },
  clothOf: (square) => FELTS[(square * 3) % 7],
  border: walnut.color,
  material: walnut.material,
  /** Thin lines of maple: the squares are of one felt. */
  under(r3) {
    r3.push();
    const wood = made(r3, maple, 1);
    for (let i = 0; i <= 8; i++) {
      r3.box(i - 4, 0, 0, 0.035, 0.012, 8.035, wood, 0);
      r3.box(0, 0, i - 4, 8.035, 0.012, 0.035, wood, 0);
    }
    r3.pop();
  },
  things(r3, back, disc) {
    drawDesk(r3, back);
    r3.translate(1.9, 0.01, -back - 1.6);
    PILES.forEach(({ x, z, high }, pile) => {
      r3.shadow(x + 0.06, 0.002, z + 0.06, 1.05, 1.05);
      for (let i = 0; i < high; i++) {
        r3.push();
        r3.translate(x + 0.02 * (((i * 7 + pile) % 3) - 1), i * 0.24, z + 0.02 * (((i * 5 + pile) % 3) - 1));
        r3.rotateY(i * 2.4 + pile);
        disc(1 + ((i + pile) % 2));
        r3.pop();
      }
    });
  },
  lookOf: inSalon,
};

export default salon;
