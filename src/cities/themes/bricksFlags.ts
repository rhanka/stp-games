/** Flags and round trees along a street. A file of their own, so that a place without them does not carry them. */
import { chance, hex, type Paint, pick, type V } from '../mason';
import { every, type Extra } from '../street';
import { ball } from './bricksDay';

/** Flags on the walls, over the pavement: upright bands along the pole, the first one beside it, or one colour each. */
export const flags = (paints: readonly Paint[], single = false): Extra => (site) => {
  const { m, detail, at, edge, way } = site;
  if (detail === 0) return;
  every(site, 18, (s, i) => {
    for (const side of [-1, 1]) {
      const wall = edge(s, side) + 4;
      const [wx, , wz] = way(s);
      // `fly`: from the pole to the free end, towards the road. `up`: along the pole, which is nearly upright.
      const spot = (fly: number, up: number): V => at(s + Math.sin(fly * 5 + s) * 0.14 * fly, side * (wall - 0.4 - up * 0.5 - fly * 2.2), 8.4 + up * 1.9 - fly * 0.35);
      m.base = spot(0, 0);
      m.use('wood');
      m.bar(hex(0x5a3a22), spot(0, -0.35), spot(0, 1.1), 0.08);
      m.use('cloth');
      const bands = single ? [paints[(i + (side > 0 ? 1 : 0)) % paints.length]] : paints;
      const parts = detail > 1 ? Math.ceil(4 / bands.length) : 1;
      bands.forEach((paint, k) => {
        for (let j = 0; j < parts; j++) {
          const [from, to] = [(k + j / parts) / bands.length, (k + (j + 1) / parts) / bands.length];
          m.face(paint, [-wx, 0, -wz], spot(from, 0), spot(to, 0), spot(to, 1), spot(from, 1));
        }
      });
    }
  }, 7);
};

/** A round tree, in some lumps. */
export const trees = (greens: readonly Paint[], gap: number): Extra => (site) => {
  const { m, detail, at, edge } = site;
  every(site, gap, (s, i) => {
    for (const side of [-1, 1]) {
      const [x, y, z] = at(s, side * (edge(s, side) + 2.3), 0);
      m.base = [x, y, z];
      m.use('wood');
      m.turn(hex(0x9a5a34), [x, y, z], [[0.28, 0], [0.2, 3.4]], detail > 1 ? 6 : 3);
      m.use('leaf');
      for (let k = 0; k < (detail > 0 ? 4 : 2); k++) {
        const angle = k * 2.4 + i;
        ball(m, pick(greens, chance(i, k, side)), [x + Math.sin(angle) * 0.8, y + 4 + k * 0.85, z + Math.cos(angle) * 0.8], 1.5 - k * 0.14, detail > 1 ? 8 : 5, 0.88);
      }
    }
  }, 9);
};
