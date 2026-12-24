/** Things of the high mountain, each one at a point of the world: for a pass, a ski run, a winter village. */
import { chance, dim, hex, type Mason, mix, type Paint, type V } from '../mason';
import type { Detail, Site } from '../street';

const WOOD = hex(0x7d4a2c);
const LIT = hex(0xffc766);
/** A point near `at`: metres to the right, up, and forward, for a thing that looks `turn` to the left of -z. */
const around = ([x, y, z]: V, turn: number) => {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return (u: number, v: number, w: number): V => [x + u * cos - w * sin, y + v, z - u * sin - w * cos];
};

/** A fir in three skirts, with snow on them. */
export function fir(m: Mason, [x, y, z]: V, detail: Detail, seed: number, leaf: Paint, snow: Paint): void {
  const [tall, wide] = [7 + chance(seed, 1) * 6, 2.1 + chance(seed, 2) * 0.9];
  const [sides, skirts] = detail > 1 ? [7, 3] : [5, 2];
  m.base = [x, y, z];
  m.use('leaf');
  const tone = dim(leaf, 0.8 + chance(seed, 3) * 0.4);
  for (let k = 0; k < skirts; k++) {
    const [low, high, r] = [tall * (0.1 + (0.62 * k) / skirts), tall * (k === skirts - 1 ? 1 : 0.5 + (0.56 * k) / skirts), wide * (1 - (0.62 * k) / skirts)];
    const middle = low + (high - low) * 0.45;
    m.turn((ring, side) => (ring === 0 ? dim(tone, 0.72 + 0.14 * k) : chance(seed, k, side) < 0.72 ? snow : tone), [x, y, z], [[r, low], [r * 0.52, middle], [0, high]], sides);
  }
}

/** A wooden house on a foot of stone, its roof under the snow, light at its windows. `size` 1: nine metres wide. */
export function chalet(site: Site, at: V, turn: number, seed: number, snow: Paint, size = 1): void {
  const { m, detail, glows } = site;
  const p = around(at, turn);
  const [w, d, h] = [4.5 * size, 4 * size, (4.6 + chance(seed, 1) * 1.6) * size];
  const wood = dim(WOOD, 0.8 + chance(seed, 2) * 0.5);
  m.base = at;
  m.use('matte');
  m.box(hex(0xb7a89c), p(0, 0.2, 0), [w * 2 + 0.3, 3 * size, d * 2 + 0.3], turn, 'lrbf');
  m.use('wood');
  m.box(wood, p(0, 1.7 * size + h / 2, 0), [w * 2, h, d * 2], turn, 'lrbf');
  // The roof comes far over the front: two slopes, thick with snow.
  const [low, top, out, front] = [1.7 * size + h - 0.5, 1.7 * size + h + 2.9 * size, w + 1.4, d + 1.5];
  for (const w1 of [front - 1.5, 1.5 - front]) m.face(wood, [p(0, 0, w1)[0] - at[0], 0, p(0, 0, w1)[2] - at[2]], p(-w, low + 0.4, w1), p(w, low + 0.4, w1), p(0, top - 0.2, w1));
  for (const side of [-1, 1]) {
    const slope: V = [p(side, 0, 0)[0] - at[0], 1.4, p(side, 0, 0)[2] - at[2]];
    m.use('matte');
    m.face(snow, slope, p(side * out, low, front), p(0, top + 0.4, front), p(0, top + 0.4, -front), p(side * out, low, -front));
    for (const w1 of [front, -front]) m.face(dim(snow, 0.9), [p(0, 0, w1)[0] - at[0], 0, p(0, 0, w1)[2] - at[2]], p(side * out, low, w1), p(0, top + 0.4, w1), p(0, top - 0.15, w1), p(side * out, low - 0.45, w1));
    m.use('wood');
    m.face(dim(wood, 0.6), [-slope[0], -1, -slope[2]], p(side * out, low - 0.45, front), p(0, top - 0.15, front), p(0, top - 0.15, -front), p(side * out, low - 0.45, -front));
  }
  m.box(dim(wood, 1.3), p(0, 1.7 * size + h * 0.52, d + 0.6), [w * 2 - 0.4, 0.9, 0.14], turn, 'lrubf');
  for (const w1 of [d + 0.04, -d - 0.04]) for (const u of [-0.55, 0.55]) for (const v of [0.24, 0.78]) {
    if (detail < 1 && v < 0.5) continue;
    m.use('enamel', chance(seed, u, v, w1) < 0.75 ? 1.5 : 0.2);
    m.box(LIT, p(u * w, 1.7 * size + h * v, w1), [1.5 * size, 1.4 * size, 0.12], turn, 'bf');
  }
  if (detail > 0) glows.push({ at: p(0, 1.7 * size + h * 0.3, d + 2.5), size: 6 * size, paint: hex(0xffa040), strength: 0.28 });
  m.use('matte');
  m.box(hex(0x8f8078), p(w * 0.5, top - 0.6, -1), [1, 2.4, 1], turn, 'lrbf');
  m.box(snow, p(w * 0.5, top + 0.75, -1), [1.3, 0.35, 1.3], turn, 'lrubf');
}

/** White, with a pointed tower and its bell. */
export function chapel(site: Site, at: V, turn: number, snow: Paint): void {
  const { m, glows } = site;
  const p = around(at, turn);
  const white = hex(0xf3e6d6);
  m.base = at;
  m.use('matte');
  m.box(white, p(0, 2.4, 0), [6, 6, 9], turn, 'lrbf');
  for (const side of [-1, 1]) m.face(snow, [p(side, 0, 0)[0] - at[0], 1, p(side, 0, 0)[2] - at[2]], p(side * 3.7, 5, 5), p(0, 8.4, 5), p(0, 8.4, -5), p(side * 3.7, 5, -5));
  m.face(white, [p(0, 0, 1)[0] - at[0], 0, p(0, 0, 1)[2] - at[2]], p(-3, 5.4, 4.5), p(3, 5.4, 4.5), p(0, 8.3, 4.5));
  m.box(white, p(0, 6, 5.2), [2.8, 13, 2.8], turn, 'lrbf');
  m.turn((ring) => (ring ? snow : hex(0x7a4a3a)), p(0, 12.5, 5.2), [[2.3, 0], [1.2, 3.2], [0, 7.5]], 4);
  m.use('enamel', 1.5);
  for (const w of [6.63, 3.77]) m.box(LIT, p(0, 10.6, w), [1.1, 1.8, 0.1], turn, 'bf');
  for (const side of [-3.03, 3.03]) for (const w of [-2.6, 0.4]) m.box(LIT, p(side, 3, w), [0.1, 2, 1], turn, 'lr');
  glows.push({ at: p(0, 10.6, 7), size: 7, paint: hex(0xffa848), strength: 0.35 });
}

/** A post at the edge of a mountain road, red and white, so that the plough finds it. */
export function snowPole(m: Mason, [x, y, z]: V, tall = 2.6): void {
  m.base = [x, y, z];
  m.use('satin');
  for (let k = 0; k < 4; k++) m.bar(k % 2 ? hex(0xf6efe6) : hex(0xe0413a), [x, y + (tall * k) / 4, z], [x, y + (tall * (k + 1)) / 4, z], 0.16);
}

/** A cable from one point to another over its pylons, and cabins on it, each one with its light. */
export function cableCar(site: Site, stops: readonly V[], cabins: number, paint: Paint): void {
  const { m, glows } = site;
  const iron = hex(0x4a4658);
  for (const [k, [x, y, z]] of stops.entries()) {
    m.base = [x, y, z];
    m.use('satin');
    for (const [dx, dz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) m.bar(iron, [x + dx, y - 26, z + dz], [x + dx * 0.3, y, z + dz * 0.3], 0.5);
    m.bar(iron, [x - 3, y, z], [x + 3, y, z], 0.6);
    const next = stops[k + 1];
    if (!next) continue;
    const on = (t: number, side: number): V => [x + (next[0] - x) * t + side * 2.6, y + (next[1] - y) * t - 28 * t * (1 - t), z + (next[2] - z) * t];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) m.bar(iron, on(i / 10, side), on((i + 1) / 10, side), 0.22);
      for (let i = 0; i < cabins; i++) {
        const [cx, cy, cz] = on((i + (side > 0 ? 0.3 : 0.75)) / cabins, side);
        m.use('satin');
        m.bar(iron, [cx, cy, cz], [cx, cy - 2.4, cz], 0.2);
        m.box(paint, [cx, cy - 4, cz], [3, 3.2, 4], 0, 'lrubfd');
        m.use('enamel', 1.3);
        m.box(LIT, [cx, cy - 3.6, cz], [3.1, 1.2, 4.1], 0, 'lrbf');
        glows.push({ at: [cx, cy - 3.6, cz], size: 9, paint: hex(0xffb050), strength: 0.3 });
      }
      m.use('satin');
    }
  }
}

/** A far mountain in flat faces: rock below, snow above, one edge towards the light. */
export function peak(m: Mason, [x, y, z]: V, wide: number, tall: number, seed: number, rock: Paint, snow: Paint): void {
  const sides = 9;
  const heights = [0, 0.4, 0.72, 1];
  const point = (ring: number, side: number): V => {
    const k = ((side % sides) + sides) % sides;
    const angle = (k / sides) * Math.PI * 2 + seed;
    const r = ring === 3 ? 0 : wide * (1 - heights[ring]) * (0.6 + chance(seed, k, ring) * 0.85);
    return [x + Math.sin(angle) * r, y + tall * (heights[ring] + (ring % 3 ? (chance(seed, k, ring, 2) - 0.5) * 0.16 : 0)), z + Math.cos(angle) * r];
  };
  m.base = [x, y, z];
  m.use('matte');
  for (let ring = 0; ring < 3; ring++) for (let side = 0; side < sides; side++) {
    const angle = ((side + 0.5) / sides) * Math.PI * 2 + seed;
    const paint = ring === 0 ? dim(rock, 0.62 + chance(seed, side) * 0.35) : ring === 1 && chance(seed, side, 5) < 0.62 ? mix(rock, snow, chance(seed, side, 6) * 0.3) : dim(snow, 0.92 + chance(seed, side, ring) * 0.12);
    const out: V = [Math.sin(angle), 0.6, Math.cos(angle)];
    const [a, b, c, d] = [point(ring, side), point(ring, side + 1), point(ring + 1, side + 1), point(ring + 1, side)];
    m.face(paint, out, a, b, c);
    if (ring < 2) m.face(dim(paint, 0.95), out, a, c, d);
  }
}
