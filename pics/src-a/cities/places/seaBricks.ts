/** Things of the sea side, each one at a point of the world: for a beach, a port, an island. */
import { chance, dim, hex, type Mason, mix, type Paint, pick, type V } from '../mason';
import type { Detail, Site } from '../street';
import { ball } from '../themes/bricksDay';

const WHITE = hex(0xf6f3ea);

/** A point near `at`: metres to the right, up, and forward, for a thing that looks `turn` to the left of -z. */
const around = ([x, y, z]: V, turn: number) => {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return (u: number, v: number, w: number): V => [x + u * cos - w * sin, y + v, z - u * sin - w * cos];
};

/** A bent trunk and a crown of leaves that fall at their ends. */
export function palm(m: Mason, at: V, detail: Detail, seed: number, leaf: Paint): void {
  const [turn, tall] = [chance(seed, 1) * 6.3, 6.5 + chance(seed, 2) * 3];
  const put = around(at, turn);
  const lean = 0.6 + chance(seed, 3) * 1.6;
  const parts = detail > 1 ? 4 : 2;
  const trunk = (t: number): V => put(0, tall * t, lean * t * t);
  m.base = at;
  m.use('wood');
  for (let i = 0; i < parts; i++) m.bar(dim(hex(0xa9825a), 0.9 + (i % 2) * 0.16), trunk(i / parts), trunk((i + 1) / parts), 0.42 - (0.16 * i) / parts);
  const top = trunk(1);
  const count = detail > 1 ? 9 : detail > 0 ? 7 : 5;
  m.use('leaf');
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + chance(seed, i, 5) * 0.4;
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const long = 3 + chance(seed, i, 6) * 0.9;
    const rise = 0.5 + chance(seed, i, 7) * 0.5;
    const p = (far: number, side: number, up: number): V => [top[0] + dx * far - dz * side, top[1] + up, top[2] + dz * far + dx * side];
    const paint = dim(leaf, 0.82 + chance(seed, i, 8) * 0.36);
    for (const side of [-1, 1]) {
      const out: V = [-dz * side * 0.5, 1, dx * side * 0.5];
      m.face(paint, out, p(0, 0, 0), p(long * 0.55, 0, rise), p(long * 0.55, side * 0.62, rise - 0.3), p(0.2, side * 0.16, -0.05));
      if (detail > 0) m.face(dim(paint, 0.9), out, p(long * 0.55, 0, rise), p(long, 0, rise - 1.5), p(long * 0.55, side * 0.62, rise - 0.3));
    }
  }
}

/** A cloth in eight parts, its pole, and a towel in its shade. */
export function parasol(m: Mason, at: V, detail: Detail, seed: number, cloths: readonly Paint[]): void {
  const paint = pick(cloths, chance(seed, 1));
  const [x, y, z] = at;
  m.base = at;
  m.use('cloth');
  m.turn((_, side) => (side % 2 ? WHITE : paint), [x, y, z], [[1.55, 2], [0, 2.75]], detail > 1 ? 8 : 6);
  if (detail < 1) return;
  m.turn((_, side) => dim(side % 2 ? WHITE : paint, 0.75), [x, y, z], [[0, 2.7], [1.5, 1.98]], 6);
  m.use('wood');
  m.bar(WHITE, at, [x, y + 2.7, z], 0.07);
  const put = around(at, chance(seed, 2) * 6.3);
  m.use('cloth');
  m.face(pick(cloths, chance(seed, 3)), [0, 1, 0], put(0.5, 0.06, -0.9), put(1.4, 0.06, -0.9), put(1.4, 0.06, 1), put(0.5, 0.06, 1));
  if (detail > 2) { // a deck chair
    m.face(pick(cloths, chance(seed, 4)), [0, 1, 0], put(-1.5, 0.35, 0.5), put(-0.8, 0.35, 0.5), put(-0.8, 0.3, -0.4), put(-1.5, 0.3, -0.4));
    m.face(pick(cloths, chance(seed, 4)), put(0, 0.5, 1), put(-1.5, 0.3, -0.4), put(-0.8, 0.3, -0.4), put(-0.8, 1.1, -0.9), put(-1.5, 1.1, -0.9));
  }
}

/** A hut in stripes, its door towards `turn`. */
export function hut(m: Mason, at: V, turn: number, detail: Detail, seed: number, cloths: readonly Paint[]): void {
  const put = around(at, turn);
  const paint = pick(cloths, chance(seed, 1));
  const [w, d, h] = [1.25, 1.3, 2.3];
  const out = (u: number, v: number, z: number): V => { const p = put(u, v, z); return [p[0] - at[0], p[1] - at[1], p[2] - at[2]]; };
  m.base = at;
  m.use('wood');
  const strips = detail > 1 ? 5 : detail > 0 ? 3 : 1;
  for (let i = 0; i < strips; i++) {
    const [a, b] = [-w + (2 * w * i) / strips, -w + (2 * w * (i + 1)) / strips];
    m.face(i % 2 ? WHITE : paint, out(0, 0, 1), put(a, 0, d), put(b, 0, d), put(b, h, d), put(a, h, d));
    for (const side of [-1, 1]) if (detail > 0) m.face(i % 2 ? WHITE : paint, out(side, 0, 0), put(side * w, 0, a), put(side * w, 0, b), put(side * w, h, b), put(side * w, h, a));
  }
  m.face(paint, out(0, 0, 1), put(-w, h, d), put(w, h, d), put(0, h + 0.95, d));
  for (const side of [-1, 1]) m.face(dim(paint, 0.62), out(side, 1, 0), put(side * (w + 0.2), h - 0.12, d + 0.25), put(0, h + 1, d + 0.25), put(0, h + 1, -d), put(side * (w + 0.2), h - 0.12, -d));
  if (detail > 1) m.face(dim(paint, 0.5), out(0, 0, 1), put(-0.42, 0, d + 0.02), put(0.42, 0, d + 0.02), put(0.42, 1.9, d + 0.02), put(-0.42, 1.9, d + 0.02));
}

/** A hull of three sections. With a mast and two sails, or a cabin for a boat that fishes. */
export function boat(m: Mason, at: V, turn: number, detail: Detail, seed: number, size: number, sail: boolean, cloths: readonly Paint[]): void {
  const put = around(at, turn);
  const paint = pick(cloths, chance(seed, 1));
  const p = (u: number, v: number, w: number) => put(u * size, v * size, w * size);
  const ring = (w: number, wide: number, up: number) => [p(-wide, up, w), p(-wide * 0.55, -0.25, w), p(wide * 0.55, -0.25, w), p(wide, up, w)];
  const rings = [ring(-2.4, 0.85, 0.75), ring(0.4, 1, 0.65), ring(2.9, 0.03, 1.05)];
  m.base = at;
  m.use('enamel');
  for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) {
    const side = p(k - 1, k === 1 ? -1 : 0, 0);
    m.face(k === 1 ? dim(paint, 0.5) : paint, [side[0] - at[0], side[1] - at[1], side[2] - at[2]], rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
  }
  const stern = p(0, 0, -1);
  m.face(dim(paint, 0.8), [stern[0] - at[0], 0, stern[2] - at[2]], rings[0][0], rings[0][1], rings[0][2], rings[0][3]);
  m.use('wood');
  for (let i = 0; i < 2; i++) m.face(hex(0xc79a62), [0, 1, 0], rings[i][0], rings[i][3], rings[i + 1][3], rings[i + 1][0]);
  if (sail) {
    m.bar(WHITE, p(0, 0.6, 0.6), p(0, 6.4, 0.6), 0.1 * size);
    m.use('sail');
    for (const side of detail > 0 ? [-1, 1] : [1]) {
      const beside = p(side, 0, 0);
      const out: V = [beside[0] - at[0], 0, beside[2] - at[2]];
      m.face(WHITE, out, p(0, 1.2, 0.5), p(0.5, 1.2, -2.2), p(0, 6.2, 0.5));
      m.face(mix(paint, WHITE, 0.15), out, p(0, 1.1, 0.75), p(0.25, 1.1, 2.7), p(0, 5.2, 0.7));
    }
    return;
  }
  m.use('satin');
  const cabin = p(0, 1.35, -0.7);
  m.box(WHITE, cabin, [1.2 * size, 1.5 * size, 1.4 * size], turn, 'lrubf');
  if (detail > 0) m.box(dim(paint, 0.7), p(0, 2.15, -0.7), [1.45 * size, 0.14 * size, 1.7 * size], turn, 'lrubf');
}

/** A stone with flat sides, a little sunk. */
export function rock(m: Mason, [x, y, z]: V, size: number, detail: Detail, seed: number, paint: Paint): void {
  const sides = detail > 1 ? 7 : 5;
  const wide = (k: number) => size * (0.8 + chance(seed, k) * 0.4);
  m.base = [x, y, z];
  m.use('matte');
  m.turn((ring, side) => dim(paint, 0.78 + chance(seed, ring, side) * 0.34 + ring * 0.05), [x, y, z], [[wide(1), -0.4 * size], [wide(2) * 0.95, 0.35 * size], [wide(3) * 0.5, 0.8 * size], [0, 0.92 * size]], sides);
}

/** A pine of the coast: a leaning trunk under one or two flat clouds of needles. */
export function pine(m: Mason, [x, y, z]: V, detail: Detail, seed: number, leaf: Paint): void {
  const [tall, dx, dz] = [6 + chance(seed, 1) * 3, (chance(seed, 2) - 0.5) * 2, (chance(seed, 3) - 0.5) * 2];
  m.base = [x, y, z];
  m.use('wood');
  m.bar(hex(0x8a5a3c), [x, y - 0.3, z], [x + dx, y + tall, z + dz], 0.42);
  m.use('leaf');
  const sides = detail > 1 ? 8 : 5;
  ball(m, dim(leaf, 0.85 + chance(seed, 4) * 0.25), [x + dx, y + tall + 0.6, z + dz], 3 + chance(seed, 5), sides, 0.38);
  if (detail > 0) ball(m, dim(leaf, 1.05), [x + dx * 0.4 + 1.2, y + tall - 1.1, z + dz * 0.4 + 0.6], 1.9, sides, 0.4);
}

/** The high chair of those who watch the sea, with its flag. */
export function watchTower(m: Mason, at: V, turn: number, detail: Detail, red: Paint): void {
  const put = around(at, turn);
  m.base = at;
  m.use('wood');
  for (const u of [-1, 1]) for (const w of [-1, 1]) m.bar(WHITE, put(u * 1.3, -0.3, w * 1.3), put(u * 0.95, 3.2, w * 0.95), 0.18);
  m.box(WHITE, put(0, 3.3, 0), [2.5, 0.2, 2.5], turn, 'lrubfd');
  m.box(red, put(0, 4.3, -0.2), [1.9, 1.8, 1.7], turn, 'lrubf');
  m.box(WHITE, put(0, 5.3, 0), [2.6, 0.16, 2.7], turn, 'lrubfd');
  if (detail < 1) return;
  m.bar(WHITE, put(1, 5.3, -1), put(1, 7.6, -1), 0.08);
  m.use('cloth');
  for (const side of [1, -1]) m.face(red, put(0, 0, side), put(1, 7.5, -1), put(2.3, 7.3, -1), put(1, 6.7, -1));
}

/** A tall narrow flag on its pole, as the wind bends it. `turn` is where its cloth goes. */
export function banner(m: Mason, at: V, turn: number, detail: Detail, paint: Paint): void {
  const put = around(at, turn);
  m.base = at;
  m.use('cloth');
  const [low, high, tip]: V[] = [put(0, 1.1, 0), put(0, 3.9, 0), put(0.5, 4.3, 0)];
  for (const side of [1, -1]) {
    const near = put(0, 0, side);
    m.face(paint, [near[0] - at[0], 0, near[2] - at[2]], low, put(0.85, 1.35, 0), put(0.95, 3.6, 0), high);
    if (detail > 1) m.face(paint, [near[0] - at[0], 0, near[2] - at[2]], high, put(0.95, 3.6, 0), tip);
  }
  m.use('wood');
  m.bar(WHITE, at, high, 0.09);
}

/** A post in the water, cut off at `high`, with a ring of foam. */
export function pile(m: Mason, [x, , z]: V, high: number, detail: Detail, wood: Paint): void {
  m.base = [x, 0, z];
  m.use('wood');
  m.turn((ring) => (ring > 0 ? mix(wood, WHITE, 0.45) : wood), [x, 0, z], [[0.42, -1], [0.36, high], [0, high + 0.12]], detail > 1 ? 7 : 5);
  m.use('matte', 0.2);
  m.turn(WHITE, [x, 0, z], [[0.95, 0.05], [0.3, 0.09]], detail > 1 ? 9 : 6);
}

/** A white tower with red rings, its lamp lit, on its foot of stone. */
export function lighthouse({ m, detail, glows, theme }: Site, [x, y, z]: V, size = 1): void {
  const red = pick(theme.shops.stripes, 0);
  const sides = detail > 1 ? 14 : 8;
  const grown = (profile: readonly (readonly [number, number])[]) => profile.map(([wide, high]) => [wide * size, high * size] as const);
  const profile = grown([[7, -4], [6.4, 0.6], [3.1, 0.6], [2.85, 4], [2.6, 8], [2.35, 12], [2.1, 16], [2.9, 16.2], [2.9, 16.7]]);
  m.base = [x, y + 8 * size, z];
  m.use('satin');
  m.turn((ring) => (ring < 2 ? dim(theme.trim, 0.72) : ring % 2 ? red : theme.trim), [x, y, z], profile, sides);
  m.use('enamel', 1.4);
  m.turn(hex(0xffe9a8), [x, y, z], grown([[1.35, 16.7], [1.35, 18.6]]), sides);
  m.use('satin');
  m.turn(red, [x, y, z], grown([[1.9, 18.6], [0.25, 20.4], [0, 21.4]]), sides);
  glows.push({ at: [x, y + 17.6 * size, z], size: 9 * size, paint: hex(0xffe0a0), strength: 0.5 });
}

/** A round hall on posts over the water, open on all sides. */
export function pavilion({ m, detail, theme }: Site, [x, y, z]: V): void {
  const sides = detail > 1 ? 12 : 8;
  const paint = pick(theme.shops.stripes, 0.3);
  m.base = [x, y, z];
  m.use('wood');
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.bar(dim(theme.nature?.wood ?? theme.trim, 0.6), [x + Math.sin(a) * 9, -2, z + Math.cos(a) * 9], [x + Math.sin(a) * 9, y, z + Math.cos(a) * 9], 0.6); }
  m.use('satin');
  m.turn((ring) => (ring === 1 ? theme.nature?.wood ?? theme.trim : theme.trim), [x, y, z], [[11, -0.6], [11, 0], [7.4, 0], [7.4, 1]], sides);
  for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; m.bar(theme.trim, [x + Math.sin(a) * 7.3, y + 1, z + Math.cos(a) * 7.3], [x + Math.sin(a) * 7.3, y + 4.6, z + Math.cos(a) * 7.3], 0.35); }
  m.turn((ring, side) => (ring === 0 ? theme.trim : side % 2 ? theme.trim : paint), [x, y, z], [[8.6, 4.6], [8.6, 5.1], [6.6, 7.6], [2.4, 9.6], [2, 11], [0, 12.6]], sides);
}
