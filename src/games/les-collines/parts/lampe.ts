/** The look for grown-ups: src/patience/lampe.ts, from the places of this game, with a board of walnut at the foot of the table where pegs count the row. */
import { lampeOf } from '../../../patience/lampe';
import { SALON } from '../../../patience/salon';
import type { Skin } from '../../../patience/view3d';

const { card: { paper }, mark, table: { edge, night } } = SALON;
/** Its holes, in units of the plan: seven, then seven under them, as the path of the meadow. */
const HOLES = Array.from({ length: 14 }, (_, i) => ({ x: 48 + (i % 7) * 44, y: i < 7 ? 352 : 380 }));

const look: Skin = {
  ...lampeOf('les-collines'),
  moving(r3, place, { row: { now, best } }) {
    // `place` takes the corner of a card.
    const at = (x: number, y: number) => place(x - 24, y - 33);
    const [x, z] = at(180, 366);
    r3.shadow(x + 0.05, 0.004, z + 0.08, 6.9, 1.75);
    r3.material('varnish', 3);
    r3.box(x, 0.06, z, 6.35, 0.12, 1.3, edge, 0.04);
    HOLES.forEach((hole, i) => {
      const [px, pz] = at(hole.x, hole.y);
      r3.material('matte');
      r3.cylinder(px, 0.121, pz, 0.09, 0.004, night);
      // Tall and of brass for this row, low and of bone for the best one.
      if (i < now) {
        r3.material('brass');
        r3.cylinder(px, 0.27, pz, 0.12, 0.3, mark);
      } else if (i < best) {
        r3.material('satin');
        r3.cylinder(px, 0.15, pz, 0.1, 0.06, paper);
      }
    });
  },
};
export default look;
