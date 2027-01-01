/** What only the Paris of today has: its sky, its worn road, its flags and its trees. All of it is made by code, as faces with one tone. */
import { ball } from './bricksDay';
import { soup } from '../engine';
import { chance, dim, hex, Mason, mix, type V } from '../mason';
import type { Glow, Site } from '../street';
import type { Theme } from '../theme';

const UP: V = [0, 1, 0];
/** The light of a cloud is added to the blue behind it: both together are white. */
const [BLACK, SUNLIT] = [hex(0x111315), hex(0xffd6a6)];

/** Clouds with a flat foot, all around the circuit: soft lights, the highest ones the strongest. */
export function clouds([x, , z]: V, glows: Glow[]): void {
  for (let i = 0; i < 13; i++) for (let k = 0; k < 16; k++) {
    const u = chance(i, k, 2) - 0.5;
    const angle = (i + chance(i, 1) * 0.5) * 0.48 + u * (0.4 + chance(i, 3) * 0.6);
    const lift = chance(i, k, 5) * (1 - 2 * Math.abs(u));
    glows.push({ at: [x + Math.sin(angle) * 1000, 200 + chance(i, 4) * 340 + lift * 60, z - Math.cos(angle) * 1000], size: 80 + chance(i, k, 6) * 180, paint: SUNLIT, strength: 0.07 + lift * 0.07 });
  }
}

const [ZENITH, HAZE] = [hex(0x3f86cf), hex(0xd9e4ea)];
let dome: ReturnType<Mason['model']> | undefined;
/** The sky of the simplest drawing, which has one colour behind it: thin rings, from the haze up to the blue. */
function sky(): NonNullable<typeof dome> {
  if (dome) return dome;
  const m = new Mason();
  const at = (i: number, k: number): V => {
    const up = k > 13 ? 1.4 : k / 20;
    return [Math.sin(i / 2.5) * Math.cos(up) * 1200, Math.sin(up) * 1200, Math.cos(i / 2.5) * Math.cos(up) * 1200];
  };
  for (let k = -1; k < 14; k++) for (let i = 0; i < 16; i++) m.face(mix(HAZE, ZENITH, Math.max(0, k / 13) ** 0.7), [-at(i, k)[0], 0, -at(i, k)[2]], at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
  dome = m.model();
  // All of it is turned up: the same light everywhere.
  const bytes = new Int8Array(dome.vertices.buffer);
  for (let i = 12; i < bytes.length; i += 40) [bytes[i], bytes[i + 1], bytes[i + 2]] = [0, 127, 0];
  return dome;
}
/** Metres of road that one sheet of grains covers. */
const SHEET = 5;
/** Small angular grains, on a level sheet: the same mesh all along the road, once dark and once pale. */
const points: number[] = [];
for (let i = 0; i < 600; i++) {
  const r = (k: number) => chance(Math.floor(i / 3), k);
  const size = 0.014 + r(1) ** 2 * 0.036;
  points.push((r(2) - 0.5) * 12 + Math.sin(i * 2.1 + r(3) * 6) * size, 0, r(4) * SHEET + Math.cos(i * 2.1 + r(3) * 6) * size * 2);
}
const grains = soup(points, points.map((_, i) => +(i % 3 === 1)), [...Array(600).keys()]);
/** In the simplest drawing, where no surface has a grain of its own: the sky, then the grain of the road next to the eye. */
export const air: Theme['air'] = (r3, { x, z }, s, at) => {
  if (r3.level !== 'plain') return;
  r3.push();
  r3.translate(x, 0, z);
  r3.still('sky', sky, () => {});
  r3.pop();
  for (let i = -1; i < 3; i++) {
    const from = (Math.floor(s / SHEET) + i) * SHEET;
    const [p, q] = [at(from, 0, 0.022), at(from + SHEET, 0, 0.022)];
    if (Math.abs(q[1] - p[1]) > 0.3) continue;
    r3.push();
    r3.translate(...p);
    r3.rotateY(Math.atan2(q[0] - p[0], q[2] - p[2]));
    r3.mesh(grains, 0, 0, 0, [0.26, 0.27, 0.29, 1]);
    r3.mesh(grains, 0.4, 0, 0.9, [0.42, 0.43, 0.45, 1]);
    r3.pop();
  }
};

/** Worn crossings, at the mouths of streets: metres of the lap of the place. None within 15 metres of the finish line, a pad, a box, a nut or a ramp. */
export const CROSSINGS = [48, 348, 492, 898, 1180, 1326, 1483, 1795];

/** Over the coat, and under every mark of the race: tracks of wheels, seams, repairs, stains, and the shade of the gutter. */
export function wear({ m, theme: { road: { coat: [coat], line } }, detail, from, to, at, half, edge, bare, glows }: Site): void {
  /** A strip of road, darker or paler, `y` metres over it: from `a` to `b` metres to the right, and from `c` to `d` at its end. */
  let paint = coat;
  const strip = (tone: number, s: number, e: number, a: number, b: number, y = 0.012, c = a, d = b) => m.face(dim(paint, tone), UP, at(s, a, y), at(s, b, y), at(e, d, y), at(e, c, y));
  m.use('stone');
  m.fine = 4;
  for (let s = from; s < to; s += 6) {
    const e = Math.min(to, s + 6);
    if (bare(s)) continue;
    // The grain of this stone comes back every 2.5 metres: no seam between two faces.
    m.base = at(s, 0, 0).map((one) => Math.round(one / 2.5) * 2.5) as unknown as V;
    if (detail > 0) strip(1, s, e, -half(s), half(s), 0.006, -half(e), half(e));
    for (const side of [-1, 1]) {
      const [h, g] = [half(s) * side, half(e) * side];
      strip(0.55, s, e, h, edge(s, side) * side, 0.012, g, edge(e, side) * side);
      if (detail === 0) continue;
      strip(0.82, s, e, h - side * 1.5, h - side * 0.7, 0.012, g - side * 1.5, g - side * 0.7);
      for (const d of [1.9, 4.8]) {
        if (detail !== 2) strip(0.95, s, e, side * (d - 0.9), side * (d + 0.9));
        strip(0.9, s, e, side * (d - 0.5), side * (d + 0.5), 0.015);
      }
      strip(0.7, s, e, side * 3.4, side * 3.44);
    }
  }
  m.fine = 1;
  m.use('cloth');
  if (detail > 0) for (let i = 0; i < 30; i++) {
    const r = (k: number) => chance(from, i, k);
    const s = from + r(1) * (to - from - 7);
    // Most of them where the wheels go.
    const d = (r(2) - 0.5) * 2 + (i % 2 ? 1 : -1) * (i % 4 < 2 ? 1.9 : 4.8);
    if (bare(s)) continue;
    glows.push({ at: at(s, d, 0.02), size: 3 + r(3) * 5, paint: BLACK, strength: 0.35 + r(4) * 0.4, flat: true });
    if (i < 4) {
      const [long, wide] = [1 + r(5) * 6, 0.4 + r(6)];
      strip(0.68, s, s + long, d - wide, d + wide, 0.018);
      strip(0.84 + r(7) * 0.28, s + 0.05, s + long - 0.05, d - wide + 0.05, d + wide - 0.05, 0.021);
    }
  }
  paint = line!;
  for (const s of CROSSINGS) if (from <= s && s < to) for (let d = 1 - half(s); d < half(s) - 1.4; d++) for (let k = 0; k < 3.3; k += 1.1) {
    strip(0.55 + chance(s, d, k) * 0.13, s + k, s + k + 1.1, d, d + 0.5, 0.024);
  }
}

/** Where a pair of flags hangs: metres of the lap of the place. */
const FLAGS = [264, 424, 1000, 1360, 1900];
const COLOURS = [hex(0x23408e), hex(0xf2efe6), hex(0xc8302c)];
/** Planes on the squares and along the rue de Rivoli: metres of the lap of the place, below 0 on the left. */
const TREES = [-52, 76, 518, 532, 570, -652, -1036, 1078, -1324, 1392, 1592, 1604, 1616, 1628, 1640, 1652, 1664, 1676];

/** A few flags on the walls, and planes where the street opens. */
export function green({ m, detail, from, to, at, edge, way }: Site): void {
  if (detail === 0) return;
  for (const s of FLAGS) if (from <= s && s < to) for (const side of [-1, 1]) {
    const spot = (fly: number, up: number): V => at(s, side * (edge(s, side) + 3.6 - up * 0.3 - fly * 1.5), 7.6 + up - fly * 0.25);
    m.base = spot(0, 0);
    m.use('cloth');
    m.bar(BLACK, spot(0, -1), spot(0, 1.3), 0.07);
    const [x, , z] = way(s);
    COLOURS.forEach((paint, k) => m.face(paint, [-x, 0, -z], spot(k / 3, 0), spot((k + 1) / 3, 0), spot((k + 1) / 3, 1.2), spot(k / 3, 1.2)));
  }
  for (const tree of TREES) {
    const s = Math.abs(tree);
    if (s < from || s >= to) continue;
    const side = Math.sign(tree);
    const [x, y, z] = at(s, side * (edge(s, side) + 3.4), 0);
    m.base = [x, y, z];
    m.use('wood');
    m.turn(hex(0x8d8069), [x, y, z], [[0.24, 0], [0.15, 4.4]], detail > 1 ? 6 : 3);
    m.use('leaf');
    for (let k = 0; k < [7, 7, 10, 16][detail]; k++) {
      const r = (i: number) => chance(s, k, i);
      ball(m, mix(hex(0x3f5a2c), hex(0x7d9148), r(3)), [x + (r(2) - 0.5) * 3, y + 4.1 + r(3) * 2.8, z + (r(4) - 0.5) * 3], 0.6 + r(5) * 0.5, 5);
    }
  }
}
