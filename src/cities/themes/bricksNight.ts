/** Bricks of a town at night: they give light. */
import { chance, dim, hex, type Paint, pick, type V } from '../mason';
import { type Barrier, every, type Extra, type Lamp, type Person } from '../street';

const [IRON, BOARD] = [hex(0x15172a), hex(0x0d0e1a)];

export const mast: Lamp = ({ m, theme, detail, glows, at, edge, way }, s, side) => {
  const foot = side * (edge(s, side) + 0.7);
  const paint = pick(theme.signs.paints, chance(s, side));
  const [x, , z] = way(s);
  const turn = Math.atan2(-x, -z);
  m.base = at(s, foot, 0);
  m.use('satin');
  m.box(IRON, at(s, foot, 4), [0.16, 8, 0.22], turn, 'lrf');
  m.box(IRON, at(s, foot - side * 1.3, 8), [2.8, 0.12, 0.26], turn, 'lrf');
  m.use('enamel', 2.4);
  m.box(paint, at(s, foot - side * 1.4, 7.92), [2.3, 0.06, 0.16], turn, 'df');
  m.box(paint, at(s - 0.14, foot, 4.4), [0.06, 5.6, 0.04], turn, 'f');
  if (detail > 0) glows.push({ at: at(s, foot - side * 1.4, 7.8), size: 5, paint, strength: 0.35 }, { at: at(s, foot - side * 3.6, 0.06), size: 13, paint, strength: 0.34, flat: true });
};

export const lightRail: Barrier = ({ m, theme, detail, at, edge }, from, to, side) => {
  const [a, b] = [edge(from, side) * side, edge(to, side) * side];
  const [inside, start] = [at(from, 0, 0.5), at(from, a, 0.5)];
  const out: V = [inside[0] - start[0], 0, inside[2] - start[2]];
  const band = (paint: Paint, low: number, high: number, shift: number) =>
    m.face(paint, out, at(from, a - side * shift, low), at(to, b - side * shift, low), at(to, b - side * shift, high), at(from, a - side * shift, high));
  const paint = theme.signs.paints[side > 0 ? 0 : 1];
  m.use('satin');
  band(BOARD, 0, 1.02, 0);
  m.face(IRON, [0, 1, 0], at(from, a, 1.02), at(to, b, 1.02), at(to, b + side * 0.32, 1.02), at(from, a + side * 0.32, 1.02));
  m.use('enamel', 2);
  band(paint, 0.82, 0.92, 0.03);
  if (detail > 0) band(paint, 0.4, 0.46, 0.03);
};

/** Dark coats, bright glasses. Next to the eye they have a volume, further they are flat cards that face who comes. */
export const coats: Person = ({ m, theme, detail }, [x, y, z], back, seed) => {
  const coat = pick(theme.crowd.paints, chance(seed, 1));
  const tall = 0.92 + chance(seed, 2) * 0.2;
  const at = (u: number, v: number, out = 0): V => [x + back[2] * u + back[0] * out, y + v * tall, z - back[0] * u + back[2] * out];
  const hair = pick([hex(0x14141c), hex(0x2c2030), hex(0x3a2a24)], chance(seed, 3));
  m.base = [x, y, z];
  m.use('cloth');
  if (detail === 3) {
    m.turn(coat, [x, y, z], [[0.15, 0], [0.24, tall], [0.25, 1.3 * tall], [0.08, 1.48 * tall]], 5);
    m.turn((ring) => (ring ? hair : hex(0x8a6a62)), [x, y + 1.48 * tall, z], [[0.09, 0], [0.13, 0.13], [0.1, 0.25], [0, 0.28]], 5);
    if (chance(seed, 4) < 0.25) for (const side of [-1, 1]) m.bar(coat, at(side * 0.2, 1.28), at(side * 0.32, 1.9, 0.12), 0.1);
  } else {
    m.face(coat, back, at(-0.15, 0), at(0.15, 0), at(0.26, 1.28), at(-0.26, 1.28));
    m.face(dim(coat, 1.15), back, at(-0.26, 1.28), at(0.26, 1.28), at(0.08, 1.46), at(-0.08, 1.46));
    m.face(hair, back, at(-0.11, 1.46), at(0.11, 1.46), at(0.11, 1.74), at(-0.11, 1.74));
  }
  if (detail > 1 && chance(seed, 5) < 0.55) {
    m.use('enamel', 2);
    m.face(pick(theme.signs.paints, chance(seed, 6)), back, at(-0.1, 1.6, 0.16), at(0.1, 1.6, 0.16), at(0.1, 1.65, 0.16), at(-0.1, 1.65, 0.16));
  }
};

/** Cables over the road, with small lights. */
export const cables: Extra = (site) => {
  const { m, theme, detail, at, edge, way } = site;
  if (detail === 0) return;
  every(site, 26, (s, i) => {
    const high = 12 + chance(i, 4) * 5;
    const [left, right] = [-edge(s, -1) - 4, edge(s, 1) + 4];
    const line = (share: number) => at(s, left + (right - left) * share, high - Math.sin(share * Math.PI) * 1.8);
    const [wx, , wz] = way(s);
    const parts = detail > 1 ? 8 : 4;
    m.base = line(0.5);
    m.use('satin');
    for (let k = 0; k < parts; k++) {
      const [[ax, ay, az], [bx, by, bz]] = [line(k / parts), line((k + 1) / parts)];
      m.face(BOARD, [-wx, 0, -wz], [ax, ay - 0.05, az], [bx, by - 0.05, bz], [bx, by + 0.05, bz], [ax, ay + 0.05, az]);
    }
    m.use('enamel', 2);
    for (let k = 1; k < 8; k++) if (chance(i, k) < 0.6) {
      const [x, y, z] = line(k / 8);
      m.box(pick(theme.signs.paints, chance(k, i)), [x, y - 0.24, z], [0.18, 0.36, 0.18], Math.atan2(-wx, -wz), 'lrf');
    }
  });
};

/** Machines in the sky. */
export const drones: Extra = (site) => {
  const { m, theme, detail, glows, at, way } = site;
  if (detail === 0) return;
  every(site, 15, (s, i) => {
    const spot = at(s, (chance(i, 1) - 0.5) * 24, 17 + chance(i, 2) * 14);
    const [x, , z] = way(s);
    const turn = Math.atan2(-x, -z);
    const behind = (far: number): V => [spot[0] - x * far, spot[1], spot[2] - z * far];
    m.base = spot;
    m.use('satin');
    m.box(hex(0x1a1c30), spot, [1.9, 0.5, 4], turn, detail > 1 ? 'lrdf' : 'df');
    m.use('enamel', 2.4);
    m.box(hex(0xff3050), behind(2.03), [1.6, 0.12, 0.05], turn, 'f');
    m.box(pick(theme.signs.paints, chance(i, 3)), [spot[0], spot[1] - 0.28, spot[2]], [1.4, 0.06, 3.2], turn, 'd');
    glows.push({ at: behind(2.2), size: 4, paint: hex(0xff4060), strength: 0.3 });
  });
};
