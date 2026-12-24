/** Bricks of a town of today: the boards of a race, and the small houses of the pavement. */
import { chance, hex, mix, type Paint, pick, type V } from '../mason';
import { type Barrier, every, type Extra } from '../street';
import { band } from './bricksTown';

const WHITE = hex(0xf4f2ec);
const turnOf = ([x, , z]: V) => Math.atan2(-x, -z);

/** Boards of a race today: white, a coloured line, and a red one now and then. */
export const boards = (paint: Paint, line: Paint, other: Paint): Barrier => (site, from, to, side) => {
  const { m, at, edge } = site;
  const red = Math.round(from / 6) % 5 === 0;
  const [a, b] = [side * edge(from, side), side * edge(to, side)];
  m.use('satin');
  band(site, red ? other : paint, from, to, side, 0, 0.95);
  band(site, red ? paint : line, from, to, side, 0.36, 0.64, 0.01);
  m.face(hex(0x9a9ea2), [0, 1, 0], at(from, a, 0.95), at(to, b, 0.95), at(to, b + side * 0.2, 0.95), at(from, a + side * 0.2, 0.95));
};

/** Newspapers, then posters: the two small green houses of the pavement. */
export const kiosks = (green: Paint): Extra => (site) => {
  const { m, theme, detail, at, edge, way } = site;
  if (detail === 0) return;
  every(site, 47, (s, i) => {
    const side = i % 2 ? 1 : -1;
    const [x, y, z] = at(s, side * (edge(s, side) + 2.4), 0.1);
    m.base = [x, y, z];
    m.use('satin');
    const posters = i % 4 < 2;
    m.turn((ring, k) => (ring === 1 ? (posters ? pick(theme.shops.stripes, chance(i, k)) : mix(green, WHITE, 0.6)) : green), [x, y, z], posters ? [[0.78, 0], [0.68, 0.5], [0.68, 3], [0.92, 3.1], [0.8, 3.4], [0.2, 4.2], [0, 4.8]] : [[1.15, 0], [1.1, 1], [1.1, 2.3], [1.55, 2.4], [1.3, 2.75], [0.3, 3.5], [0, 4.2]], detail > 1 ? 10 : 6);
    if (detail < 2) return;
    const turn = turnOf(way(s));
    for (let k = 0; k < 6; k++) {
      const angle = turn - 1.2 + k * 0.48;
      const r = posters ? 0.7 : 1.13;
      m.box(pick(theme.crowd.paints, chance(k, i)), [x + Math.sin(angle) * r, y + 1.3 + (k % 2) * 0.8, z + Math.cos(angle) * r], [0.36, 0.6, 0.04], angle, 'f');
    }
  }, 20);
};
