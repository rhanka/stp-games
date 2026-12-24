/** Bricks of a town by day: cast iron, wood, cloth, trees. */
import { chance, dim, hex, type Mason, mix, type Paint, pick, type V } from '../mason';
import { type Barrier, every, type Extra, type Lamp, type Person, type Site } from '../street';

const [WHITE, SKINS, HAIR] = [hex(0xf4f2ec), [hex(0xf0c8a0), hex(0xd8a078), hex(0xa06a48), hex(0x6e4630)], [hex(0x2a211c), hex(0x4a3222), hex(0x7a5a3a), hex(0xb8a080)]];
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

export function ball(m: Mason, paint: Paint, at: V, radius: number, sides: number, tall = 1): void {
  const rings = Math.max(3, Math.round(sides / 2));
  m.turn(paint, at, Array.from({ length: rings + 1 }, (_, i): readonly [number, number] => {
    const angle = (i / rings - 0.5) * Math.PI;
    return [i === 0 || i === rings ? 0 : Math.cos(angle) * radius, Math.sin(angle) * radius * tall];
  }), sides);
}
/** Round clouds, far away, all around `middle`. */
export function puffs(m: Mason, [x, , z]: V, paint: Paint): void {
  m.use('matte', 0.25);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) {
    const angle = (i / 9) * Math.PI * 2 + 0.1 + k * 0.045;
    ball(m, paint, [x + Math.sin(angle) * 900, 175 + (i % 3) * 45 + Math.sin(k * 2) * 6, z - Math.cos(angle) * 900], 26 + 14 * Math.sin(((k + 0.5) / 4) * Math.PI), 7, 0.7);
  }
}
export const ballLamp: Lamp = ({ m, detail, at, edge }, s, side) => {
  const [x, y, z] = at(s, side * (edge(s, side) + 0.9), 0.1);
  m.base = [x, y, z];
  m.use('satin');
  m.turn(hex(0x3b5bb5), [x, y, z], [[0.45, 0], [0.16, 0.7], [0.13, 5.4], [0.3, 5.6]], detail > 1 ? 8 : 4);
  m.use('satin', 0.3);
  ball(m, hex(0xfff3b8), [x, y + 6.3, z], 0.85, detail > 1 ? 10 : 6);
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
/** An inflated tube, one colour then the other. */
export const tube = (one: Paint, two: Paint): Barrier => ({ m, detail, at, edge }, from, to, side) => {
  const [a, b] = [side * (edge(from, side) + 0.35), side * (edge(to, side) + 0.35)];
  const [parts, sides] = detail > 1 ? [3, 7] : [1, 4];
  m.use('ceramic');
  for (let i = 0; i < parts; i++) {
    const [p, q] = [i / parts, (i + 1) / parts];
    const [s, e, da, db] = [from + (to - from) * p, from + (to - from) * q, a + (b - a) * p, a + (b - a) * q];
    for (let k = 0; k < sides; k++) {
      // From the foot, on the side of the road, over the top.
      const [g, h] = [k, k + 1].map((n) => -0.6 + (n / sides) * 3.3);
      const ring = (t: number, d: number, angle: number) => at(t, d - side * Math.cos(angle) * 0.45, 0.45 + Math.sin(angle) * 0.45);
      const [c0, c1] = [at(s, da, 0.45), ring(s, da, (g + h) / 2)];
      m.face((Math.round(from / 6) * parts + i) % 2 ? one : two, [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], ring(s, da, g), ring(e, db, g), ring(e, db, h), ring(s, da, h));
    }
  }
};

/** People by day. `dresses`: share of long dresses with wide hats; `head`: how big the head is. */
export const folk = (dresses: number, hats: number, head: number): Person => ({ m, theme, detail }, [x, y, z], back, seed) => {
  const all = theme.crowd.paints;
  const [coat, legs, hair, skin] = [pick(all, chance(seed, 1)), pick(all, chance(seed, 8)), pick(HAIR, chance(seed, 3)), pick(SKINS, chance(seed, 9))];
  const [dress, hat] = [chance(seed, 7) < dresses, chance(seed, 10) < hats];
  const tall = 0.92 + chance(seed, 2) * 0.2;
  const at = (u: number, v: number, out = 0): V => [x + back[2] * u + back[0] * out, y + v * tall, z - back[0] * u + back[2] * out];
  const neck = 1.46 * tall;
  const felt = dress ? pick(all, chance(seed, 11)) : hex(0x26221f);
  m.base = [x, y, z];
  m.use('cloth');
  if (detail === 3) {
    m.turn((ring) => (ring || dress ? coat : dim(legs, 0.7)), [x, y, z], dress ? [[0.42, 0], [0.17, 0.95 * tall], [0.23, 1.28 * tall], [0.06, neck]] : [[0.15, 0], [0.19, 0.82 * tall], [0.26, 1.3 * tall], [0.06, neck]], 5);
    m.use('skin');
    m.turn((ring) => (ring < 1 ? skin : hair), [x, y + neck, z], [[0.07, 0], [0.13 * head, 0.12 * head], [0, 0.29 * head]], 5);
    m.use('cloth');
    if (hat) m.turn(felt, [x, y + neck + 0.19 * head, z], dress ? [[0.32, 0], [0.12, 0.1], [0, 0.16]] : [[0.2, 0], [0.13, 0.03], [0.14, 0.2], [0, 0.21]], 6);
    if (chance(seed, 4) < 0.3) for (const side of [-1, 1]) m.bar(coat, at(side * 0.21, 1.27), at(side * 0.34, 1.86, 0.12), 0.1);
    return;
  }
  const waist = dress ? 0.16 : 0.19;
  const foot = dress ? 0.4 : 0.16;
  m.face(dress ? coat : dim(legs, 0.7), back, at(-foot, 0), at(foot, 0), at(waist, 0.86), at(-waist, 0.86));
  m.face(coat, back, at(-waist, 0.86), at(waist, 0.86), at(0.26, 1.3), at(-0.26, 1.3));
  const [low, high, wide] = [1.4, 1.46 + 0.24 * head, 0.11 * head];
  const [middle, brim] = [(low + high) / 2 + 0.02, hat && dress ? wide * 2.4 : wide];
  const crown = high + (hat ? 0.08 : 0);
  m.face(skin, back, at(-wide, low), at(wide, low), at(wide, middle), at(-wide, middle));
  m.face(hat ? felt : hair, back, at(-brim, middle), at(brim, middle), at(wide * 0.8, crown), at(-wide * 0.8, crown));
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

/** Horse cabs that wait along the pavement, behind the public. */
export const cabs: Extra = (site) => {
  const { m, detail, at, edge, way } = site;
  if (detail === 0) return;
  every(site, 62, (s, i) => {
    const side = i % 2 ? 1 : -1;
    const spot = at(s, side * (edge(s, side) + 2.7), 0.1);
    const turn = turnOf(way(s));
    const put = (x: number, y: number, z: number): V => [spot[0] + x * Math.cos(turn) + z * Math.sin(turn), spot[1] + y, spot[2] + z * Math.cos(turn) - x * Math.sin(turn)];
    const body = pick([hex(0x1e2a24), hex(0x4a1c18), hex(0x1c2438)], chance(i, 1));
    m.base = spot;
    m.use('enamel');
    m.box(body, put(0, 1.4, 0), [1.2, 1.35, 1.6], turn, 'lrufb');
    m.use('wood');
    m.box(dim(body, 0.7), put(0, 2.12, 0), [1.35, 0.1, 1.8], turn, 'lruf');
    for (const [x, z, r] of [[0.68, 0.6, 0.55], [-0.68, 0.6, 0.55], [0.66, -1.2, 0.42], [-0.66, -1.2, 0.42]]) for (let k = 0; k < (detail > 1 ? 4 : 2); k++) {
      const a = (k / 4) * Math.PI;
      m.bar(hex(0x8a3a24), put(x, r + Math.sin(a) * r, z + Math.cos(a) * r), put(x, r - Math.sin(a) * r, z - Math.cos(a) * r), 0.05);
    }
    const coat = pick([hex(0x4a2c1a), hex(0x2a1c14), hex(0x8a6a4a), hex(0xb8b0a4)], chance(i, 2));
    m.use('fur');
    m.box(coat, put(0, 1.2, -3), [0.52, 0.62, 1.5], turn, 'lrufb');
    m.box(coat, put(0, 1.75, -3.9), [0.24, 0.75, 0.4], turn, 'lrufb');
    m.box(coat, put(0, 1.98, -4.25), [0.2, 0.26, 0.6], turn, 'lrufb');
    for (const x of [-0.17, 0.17]) for (const z of [-3.6, -2.4]) m.box(dim(coat, 0.8), put(x, 0.45, z), [0.12, 0.9, 0.14], turn, 'lrfb');
  }, 30);
};
