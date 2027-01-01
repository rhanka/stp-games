/** What only the Paris of today has: its sky, its worn road, its flags and its trees. All of it is made by code, as faces with one tone. */
import { chance, dim, hex, Mason, mix, type Paint, type V } from '../mason';
import type { Site } from '../street';
import type { Theme } from '../theme';

const UP: V = [0, 1, 0];
const BLACK = hex(0x111315);

const [ZENITH, HAZE] = [hex(0x3f86cf), hex(0xd9e4ea)];
let dome: ReturnType<Mason['model']> | undefined;
/** The sky of the simplest drawing, which has one colour behind it: thin rings, from the haze up to the blue. */
function sky(): NonNullable<typeof dome> {
  if (dome) return dome;
  const m = new Mason();
  // All of it is turned up: the same light everywhere.
  m.round = [0, -1e6, 0];
  const at = (i: number, k: number): V => {
    const up = k > 13 ? 1.4 : k / 20;
    return [Math.sin(i / 2.5) * Math.cos(up) * 1200, Math.sin(up) * 1200, Math.cos(i / 2.5) * Math.cos(up) * 1200];
  };
  for (let k = -1; k < 14; k++) for (let i = 0; i < 16; i++) m.face(mix(HAZE, ZENITH, Math.max(0, k / 13) ** 0.7), [-at(i, k)[0], 0, -at(i, k)[2]], at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
  return (dome = m.model());
}
/** The clouds and, in the simplest drawing, the sky behind them. */
export const air: Theme['air'] = (r3, { x, z }) => {
  r3.push();
  r3.translate(x, 0, z);
  if (r3.level === 'plain') r3.still('sky', sky, () => {});
  r3.pop();
  // Wide banks of mist on one flat foot, the small ones in front.
  for (let i = 0; i < 11; i++) for (let k = 0; k < 11; k++) {
    const u = k ? chance(i, k) - 0.5 : 0;
    const angle = i * 0.57 + chance(i, 1) * 0.3 + u * (0.32 + chance(i, 2) * 0.3);
    const tall = k ? (60 + chance(i, k, 3) * 130) * (1.1 - Math.abs(u)) : 100;
    r3.halo(x + Math.sin(angle) * 1000, 170 + chance(i, 4) * 240 + tall * 0.36, z - Math.cos(angle) * 1000, k ? tall * 2.3 : 560, [1, 1, 1, 0.85], 'mist', tall, chance(i, k, 5) * 9);
  }
};

/** Worn crossings, at the mouths of streets: metres of the lap of the place. None within 15 metres of the finish line, a pad, a box, a nut or a ramp. */
export const CROSSINGS = [48, 348, 492, 898, 1180, 1326, 1483, 1795];

/** Over the coat, and under every mark of the race: tracks of wheels, seams, repairs, stains, and the shade of the gutter. */
export function wear({ m, theme: { road: { coat: [coat], line } }, detail, from, to, at, half, edge, bare, glows }: Site): void {
  /** A strip of road, darker or paler, `y` metres over it: from `a` to `b` metres to the right, and from `c` to `d` at its end. */
  let paint = coat;
  const strip = (tone: number, s: number, e: number, a: number, b: number, y = 0.012, c = a, d = b) => m.face(dim(paint, tone), UP, at(s, a, y), at(s, b, y), at(e, d, y), at(e, c, y));
  m.use('felt');
  for (let s = from; s < to; s += 6) {
    const e = Math.min(to, s + 6);
    if (bare(s)) continue;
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
  m.use('matte');
  for (const s of CROSSINGS) if (from <= s && s < to) for (let d = 1 - half(s); d < half(s) - 1.4; d++) strip(0.55 + chance(s, d) * 0.13, s, s + 3.3, d, d + 0.5, 0.024);
}

/** Where a pair of flags hangs: metres of the lap of the place. */
const FLAGS = [264, 424, 1000, 1360, 1900];
const BARK = hex(0x8d8069);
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
    const [wx, , wz] = way(s);
    m.base = [x, y, z];
    m.use('wood');
    m.turn(BARK, [x, y, z], [[0.3, 0], [0.2, 0.6], [0.15, 5]], detail > 1 ? 7 : 4);
    for (const u of [-1, 1]) m.bar(BARK, [x, y + 2.9, z], [x - wz * u * 1.3, y + 4.8, z + wx * u * 1.3], 0.14);
    m.use('leaf');
    // Masses of leaves, all uneven and darker below.
    const sides = 5 + detail;
    for (let k = 0; k < sides; k++) {
      const r = (...i: number[]) => chance(s, k, ...i);
      const turn = k * 2.4 + r(1);
      const far = k ? 1.1 + r(2) * 0.6 : 0;
      const middle: V = [x + Math.sin(turn) * far, y + 5.9 + (k ? (r(3) - 0.5) * 2 : 0.5), z + Math.cos(turn) * far];
      const size = 1 + r(4) * 0.5;
      const green = (up: number): Paint => mix(hex(0x2c4020), hex(0x93a552), Math.max(0, Math.min(1, 0.42 + up * 0.35 + (middle[1] - y - 5.9) * 0.15)));
      const spot = (ring: number, turn: number): V => {
        const [up, by] = [(ring / 4 - 0.5) * Math.PI, size * (0.9 + r(ring, turn % sides) * 0.2)];
        return [middle[0] + Math.cos(up) * Math.sin((turn / sides) * 6.283) * by, middle[1] + Math.sin(up) * by * 0.85, middle[2] + Math.cos(up) * Math.cos((turn / sides) * 6.283) * by];
      };
      m.round = middle;
      for (let ring = 0; ring < 4; ring++) for (let i = 0; i < sides; i++) {
        const a = spot(ring, i);
        const c = spot(ring + 1, i + 1);
        m.face(green(ring / 2 - 1 + r(i, ring, 5) * 0.14), [(a[0] + c[0]) / 2 - middle[0], (a[1] + c[1]) / 2 - middle[1], (a[2] + c[2]) / 2 - middle[2]], a, spot(ring, i + 1), c, spot(ring + 1, i));
      }
    }
    m.round = null;
  }
}
