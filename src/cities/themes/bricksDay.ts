/** Bricks of a place by day: people, cloth, trees. */
import { chance, dim, hex, type Mason, type Paint, pick, type V } from '../mason';
import { type Barrier, every, type Extra, type Lamp, type Person } from '../street';

const [SKINS, HAIR] = [[hex(0xf0c8a0), hex(0xd8a078), hex(0xa06a48), hex(0x6e4630)], [hex(0x2a211c), hex(0x4a3222), hex(0x7a5a3a), hex(0xb8a080)]];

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
