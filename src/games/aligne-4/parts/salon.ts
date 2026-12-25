/** The look for grown-ups: discs of ebony and ivory in a grid of walnut, on the desk of the salon. */
import { drawDesk, inSalon } from '../../../boards/salon/desk';
import { STUFFS } from '../../../gl3d/stuffs';
import type { Skin } from '../view3d';

const { brass, ebony, ivory, maple, walnut } = STUFFS;
/** Spare discs that lie on the desk, one on the other. */
const PILES = [{ x: -0.5, z: 0.1, high: 3, player: 1 }, { x: 0.6, z: -0.2, high: 2, player: 2 }] as const;

const salon: Skin = {
  // Ebony in walnut: a line of brass draws the edge.
  discs: { 1: { body: ebony.color, mark: ivory.color, line: brass.color }, 2: { body: ivory.color, mark: ebony.color } },
  material: 'turned',
  grid: walnut,
  hollow: maple.color,
  things(r3, back, disc) {
    drawDesk(r3, back);
    r3.translate(3.2, 0.16, -back - 1.4);
    PILES.forEach(({ x, z, high, player }, pile) => {
      r3.shadow(x + 0.05, -0.148, z + 0.05, 1.05, 1.05);
      for (let i = 0; i < high; i++) {
        r3.push();
        r3.translate(x + 0.02 * (((i * 7 + pile) % 3) - 1), i * 0.305, z + 0.02 * (((i * 5 + pile) % 3) - 1));
        r3.rotateY(i * 2.4 + pile);
        r3.rotateX(-Math.PI / 2);
        disc(player);
        r3.pop();
      }
    });
  },
  lookOf: inSalon,
};

export default salon;
