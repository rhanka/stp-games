/** What only the Paris of today has: its sky, its worn road, its flags and its trees. All of it is made by code, as faces with one tone. */
import { chance, dim, hex, Mason, mix, type Paint, type V } from '../mason';
import type { Site } from '../street';
import type { Theme } from '../theme';

const UP: V = [0, 1, 0];
const BLACK = hex(0x111315);

/** Metres to the sky: nearer than the towers of the horizon, which melt into it. */
const FAR = 800;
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
    return [Math.sin((i * Math.PI) / 8) * Math.cos(up) * FAR, Math.sin(up) * FAR, Math.cos((i * Math.PI) / 8) * Math.cos(up) * FAR];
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
  // Long banks of mist on a flat foot, which touch each other, and a few heaps on each. Every pixel of them is dear: fewer on a small device than at the high and medium drawings.
  // Where they are few they would float alone: there they are wider, and rise from behind the roofs of the horizon.
  const [heaps, long, foot] = /^[hm]/.test(r3.level) ? [5, 0.0033, 0.17] : [2, 0.005, 0.08];
  for (let i = 0; i < 7; i++) for (let k = 0; k <= heaps; k++) {
    const angle = i * 0.9 + (k ? (k / heaps - 0.5) * 0.8 : 0);
    const tall = k ? 60 + chance(i, k, 3) * 60 : 70;
    // A halo is drawn nearer than its place, by its own width: each one stands so far that this leaves 600 metres, behind the town.
    const wide = k ? tall * long : 0.62;
    const far = 600 / (1 - wide);
    r3.halo(x + Math.sin(angle) * far, (foot + chance(i, 4) * 0.06 + tall * 0.00045) * far, z - Math.cos(angle) * far, wide * far, [1, 1, 1, 0.85], 'mist', tall * 0.00125 * far, chance(i, k, 5) * 9);
  }
};

/** Worn crossings, at the mouths of streets: metres of the lap of the place, and how long they are. None within 15 metres of the line, the grid, or anything that a player aims at. */
export const CROSSINGS = [48, 348, 492, 898, 1180, 1326, 1483, 1795];
export const CROSSING = 3.3;

/** On the coat, side by side and never one over the other, under every mark of the race: tracks of wheels, repairs, stains, and the shade of the gutter. */
export function wear({ m, theme: { road: { coat: [coat], line } }, detail, from, to, at, way, half, edge, bare, glows }: Site): void {
  /** A strip of road, darker or paler, `y` metres over it: from `a` to `b` metres to the right, and from `c` to `d` at its end. */
  let paint = coat;
  const strip = (tone: number, s: number, e: number, a: number, b: number, y = 0.015, c = a, d = b) => m.face(dim(paint, tone), UP, at(s, a, y), at(s, b, y), at(e, d, y), at(e, c, y));
  const r = (i: number, k: number) => chance(from, i, k);
  m.use('felt');
  for (let s = from, i = 0; s < to; s += 6, i++) {
    const e = Math.min(to, s + 6);
    if (bare(s)) continue;
    // In a bend nobody follows the same line: the tracks go.
    const [p, q] = [way(s - 6), way(e + 6)];
    const worn = Math.max(0, 1 - Math.abs(p[0] * q[2] - p[2] * q[0]) * 6) * 0.1;
    for (const side of [-1, 1]) {
      const [h, g] = [half(s) * side, half(e) * side];
      strip(0.55, s, e, h, edge(s, side) * side, 0.015, g, edge(e, side) * side);
      if (detail === 0) continue;
      strip(0.84, s, e, h - side * 1.5, h - side * 0.7, 0.015, g - side * 1.5, g - side * 0.7);
      for (const [a, b, share] of [[0.9, 1.3, 0.5], [1.3, 2.5, 1], [2.5, 2.9, 0.5]]) strip(1 - worn * share, s, e, side * a, side * b);
    }
    // A trench that was filled, on one side or the other: one tone, between the wheels and the gutter.
    const side = r(i, 8) < 0.5 ? 1 : -1;
    if (detail > 0 && r(i, 1) < 0.3) strip(0.88, s, e - r(i, 2) * 3, side * 3.1, side * 3.7);
  }
  for (let i = 0; i < detail * 2; i++) {
    const s = from + ((i + r(i, 4)) / detail / 2) * (to - from);
    if (!bare(s)) glows.push({ at: at(s, (r(i, 5) - 0.5) * 6, 0.03), size: 2 + r(i, 6) * 1.5, paint: BLACK, strength: 0.65, flat: true });
  }
  m.use('matte');
  for (const s of CROSSINGS) if (from <= s && s < to) {
    // The line in the middle stops there.
    paint = coat;
    strip(1, s - 0.6, s + CROSSING + 0.6, -0.2, 0.2, 0.034);
    paint = line!;
    for (let d = 1 - half(s); d < half(s) - 1.4; d++) strip(0.55 + chance(s, d) * 0.13, s, s + CROSSING, d, d + 0.5, 0.042);
  }
}

/** Where a pair of flags hangs: metres of the lap of the place. */
const FLAGS = [264, 424, 1000, 1360, 1900];
const BARK = hex(0x8d8069);
const COLOURS = [hex(0x23408e), hex(0xf2efe6), hex(0xc8302c)];
/** Planes on the squares and along the rue de Rivoli: metres of the lap of the place, below 0 on the left. */
const TREES = [-52, 76, 518, 532, 570, -652, -1036, 1078, -1324, 1392, 1592, 1604, 1616, 1628, 1640, 1652, 1664, 1676];

/** A few flags on the walls, and planes where the street opens. */
export function green({ m, detail, from, to, at, edge, way }: Site): void {
  if (detail > 0) for (const s of FLAGS) if (from <= s && s < to) for (const side of [-1, 1]) {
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
    const sides = 4 + detail;
    const side = Math.sign(tree);
    const [x, y, z] = at(s, side * (edge(s, side) + 3.4), 0);
    const [wx, , wz] = way(s);
    m.base = [x, y, z];
    m.use('wood');
    m.turn(BARK, [x, y, z], [[0.42, 0], [0.27, 0.7], [0.2, 5]], sides);
    if (detail > 0) for (const u of [-1, 1]) m.bar(BARK, [x, y + 2.3, z], [x - wz * u * 1.7, y + 5, z + wx * u * 1.7], 0.2);
    m.use('leaf');
    // Masses of leaves, all uneven and darker below.
    for (let k = 0; k < 2 + detail * 3; k++) {
      const r = (...i: number[]) => chance(s, k, ...i);
      const turn = k * 2.4 + r(1);
      const far = 0.7 + r(2) * 1.5;
      const middle: V = [x + Math.sin(turn) * far, y + 5.7 + (r(3) - 0.4) * 2.8, z + Math.cos(turn) * far];
      const size = detail ? 0.75 + r(4) * 0.55 : 1.9;
      const green = (up: number): Paint => mix(hex(0x2b3825), hex(0x86905a), Math.max(0, Math.min(1, 0.36 + up * 0.32 + (middle[1] - y - 5.9) * 0.2)));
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
