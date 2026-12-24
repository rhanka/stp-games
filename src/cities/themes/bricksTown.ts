/** Bricks of a town by day: lanterns, barriers, flags, and the small houses of the pavement. */
import { chance, dim, hex, mix, type Paint, pick, type V } from '../mason';
import { type Barrier, every, type Extra, type Lamp, type Site } from '../street';

const WHITE = hex(0xf4f2ec);
const turnOf = ([x, , z]: V) => Math.atan2(-x, -z);

/** A cast iron post: one lantern (gas), or three. */
export const lantern = (heads: 1 | 3, iron: Paint, glow: number): Lamp => ({ m, detail, glows, at, edge }, s, side) => {
  const foot = side * (edge(s, side) + 0.9);
  const [x, y, z] = at(s, foot, 0.1);
  const tall = heads === 1 ? 3.9 : 6.2;
  m.base = [x, y, z];
  m.use('satin');
  m.turn(iron, [x, y, z], detail > 1 ? [[0.32, 0], [0.24, 0.3], [0.24, 0.8], [0.1, 1.2], [0.06, tall]] : [[0.14, 0], [0.07, tall]], detail > 1 ? 7 : 3);
  for (const u of heads === 1 ? [0] : [-0.75, 0, 0.75]) {
    const [hx, hy, hz] = at(s, foot + u, tall + (u ? -0.3 : 0.2));
    m.use('satin');
    if (u) m.bar(iron, [x, y + tall - 0.7, z], [hx, hy, hz], 0.07);
    m.use('enamel', glow);
    m.turn(hex(0xffeec8), [hx, hy, hz], [[0.12, 0], [0.22, 0.42]], detail > 1 ? 6 : 4);
    m.use('satin');
    m.turn(iron, [hx, hy + 0.42, hz], [[0.27, 0], [0, 0.28]], detail > 1 ? 6 : 4);
  }
  if (glow > 0.8 && detail > 0) glows.push({ at: at(s, foot, tall + 0.4), size: 2.6, paint: hex(0xffc060), strength: 0.4 });
};

/** One flat band along the barrier line, `shift` metres towards the road. */
function band({ m, at, edge }: Site, paint: Paint, from: number, to: number, side: number, low: number, high: number, shift = 0): void {
  const [a, b] = [side * (edge(from, side) - shift), side * (edge(to, side) - shift)];
  const [inside, start] = [at(from, 0, 0.5), at(from, a, 0.5)];
  m.face(paint, [inside[0] - start[0], 0, inside[2] - start[2]], at(from, a, low), at(to, b, low), at(to, b, high), at(from, a, high));
}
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
/** Two rails on posts, with small flags near the eye. */
export const rails = (wood: Paint, flags: readonly Paint[]): Barrier => (site, from, to, side) => {
  const { m, detail, at, edge } = site;
  m.use('wood');
  for (const [low, high] of [[0.42, 0.56], [0.86, 1.02]]) band(site, wood, from, to, side, low, high);
  if (detail < 1) return;
  for (const s of detail > 1 ? [from, (from + to) / 2] : [from]) m.bar(dim(wood, 0.85), at(s, side * (edge(s, side) + 0.06), 0), at(s, side * (edge(s, side) + 0.06), 1.12), 0.13);
  if (detail < 2 || Math.floor(from / 24) % 2) return;
  m.use('cloth');
  for (let i = 0; i < 8; i++) {
    const s = from + ((to - from) * (i + 0.5)) / 8;
    const d = side * (edge(s, side) + 0.05);
    const [inside, spot] = [at(s, 0, 1), at(s, d, 1)];
    m.face(flags[i % flags.length], [inside[0] - spot[0], 0, inside[2] - spot[2]], at(s - 0.22, d, 1.9), at(s + 0.22, d, 1.9), at(s, d, 1.42));
  }
};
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
