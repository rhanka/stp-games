/**
 * The opera house (Charles Garnier, opened in 1875). The outline and the heights are those of the data, the proportions are by eye.
 * A second one stands in it: the column of the place Vendôme (1810, rebuilt in 1875).
 */
import { dim, hex, type Paint, pick, type V } from '../mason';
import type { Monument } from '../place';

export const garnier: Monument = (site, [ox, oy, oz]) => {
  const { m, theme, detail, glows } = site;
  const near = detail > 1;
  const { night, wall, walls, lit, signs } = theme;
  const stone = night ? hex(0x5a5674) : dim(walls[0], 1.05);
  const pale = night ? hex(0x777196) : theme.trim;
  const gold = night ? hex(0xffc04a) : hex(0xe0ab3a);
  const dome = night ? hex(0x2f8f86) : hex(0x6fa58e);
  const cold = hex(0x23e0d0);
  const at = (x: number, y: number, z: number): V => [ox + x, oy + y, oz + z];
  const front: V = [0, 0, 1];
  const box = (paint: Paint, x: number, y0: number, y1: number, z: number, wide: number, deep: number, sides = 'lrf') => m.box(paint, at(x, (y0 + y1) / 2, z), [wide, y1 - y0, deep], 0, sides);
  const face = (paint: Paint, x: number, y0: number, y1: number, z: number, wide: number) => m.face(paint, front, at(x - wide / 2, y0, z), at(x + wide / 2, y0, z), at(x + wide / 2, y1, z), at(x - wide / 2, y1, z));
  const stoneOn = () => m.use(wall, 0, 2);
  const goldOn = (glow: number) => (night ? m.use('enamel', glow) : m.use('brass', 0.08));
  const line = (y: number, wide: number, z: number, paint = cold) => {
    if (!night) return;
    m.use('enamel', 2.3);
    face(paint, 0, y, y + 0.24, z, wide);
  };
  const warm = night ? hex(0xff9a4a) : hex(0x6a4a2c);
  m.base = at(0, 0, 0);

  // Steps, body, arcade.
  const [first, second, attic, half] = [10.4, 22.6, 28.6, 24];
  const bay = (half * 2) / 7;
  stoneOn();
  for (let i = 0; i < 3; i++) box(dim(pale, 0.92), 0, i * 0.5, (i + 1) * 0.5, 4 - i * 1.4, 60 - i, 4, 'uf');
  box(stone, 0, 1.5, attic, -9.5, 61, 14);
  const [radius, spring, sides] = [2.05, 5.6, near ? 8 : 5];
  const arches = Array.from({ length: 9 }, (_, i) => (i < 7 ? { x: -half + bay * (i + 0.5), wide: bay, z: 0.02 } : { x: (i === 7 ? -1 : 1) * (half + 3.4), wide: 6.8, z: 1.1 }));
  for (const { x, wide, z } of arches) {
    stoneOn();
    for (const side of [-1, 1]) {
      const [a, b] = [x + side * radius, x + (side * wide) / 2];
      m.face(stone, front, at(a, 1.5, z), at(b, 1.5, z), at(b, first, z), at(a, first, z));
    }
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map((k): readonly [number, number] => [x + Math.cos((k / sides) * Math.PI) * radius, spring + Math.sin((k / sides) * Math.PI) * radius]);
      m.face(stone, front, at(a[0], a[1], z), at(b[0], b[1], z), at(b[0], first, z), at(a[0], first, z));
    }
    m.use('enamel', night ? lit.shops * 0.7 : 0.1);
    face(warm, x, 1.5, spring + radius, z - 1.6, radius * 2);
  }
  stoneOn();
  box(pale, 0, first, first + 1.5, 0.2, 62.5, 1.9);
  line(first + 0.1, 62.6, 1.3, pick(signs.paints, 0));

  // The loggia: twin columns before tall windows, gilded heads.
  const [low, high] = [first + 1.5, second - 1.5];
  for (let i = 0; i < 7; i++) {
    const x = -half + bay * (i + 0.5);
    if (night) m.use('enamel', 1.2);
    else m.use('glass');
    face(night ? hex(0xffb35c) : theme.glass[0], x, low + 0.4, high - 1.6, -2.3, 3.1);
    m.use('satin');
    face(gold, x, low + 0.4, high - 1.6, -2.2, 0.14);
    face(gold, x, low + 5.2, low + 5.38, -2.2, 3.1);
    stoneOn();
    face(pale, x, high - 1.6, high - 0.9, -1.5, 4.1);
    goldOn(0.9);
    face(gold, x, high - 0.8, high, -1, 1);
  }
  for (let i = 0; i <= 7; i++) for (const side of [-1, 1]) {
    if ((i === 0 && side < 0) || (i === 7 && side > 0)) continue;
    const x = -half + bay * i + side * 0.78;
    stoneOn();
    m.turn(night ? hex(0x8a84a8) : pale, at(x, low - 0.4, -0.2), [[0.55, 0], [0.42, high - low - 0.6]], near ? 8 : 5);
    goldOn(0.7);
    m.turn(gold, at(x, high - 1, -0.2), [[0.43, 0], [0.64, 1]], near ? 8 : 5);
  }
  for (const side of [-1, 1]) {
    const x = side * (half + 3.4);
    stoneOn();
    box(stone, x, first, attic + 0.3, -1.6, 6.9, 5.4);
    if (night) m.use('enamel', 1.2);
    else m.use('glass');
    face(night ? hex(0xffb35c) : theme.glass[0], x, low + 1, high - 2.4, 1.14, 2.5);
    stoneOn();
    for (const u of [-2.3, 2.3]) m.turn(pale, at(x + u, low, 1.5), [[0.5, 0], [0.4, high - low]], near ? 7 : 4);
  }

  // Attic, masks, the row of gold on its edge.
  stoneOn();
  box(pale, 0, high, second + 0.5, 0.3, 63, 2.4);
  line(high + 0.2, 63, 1.55);
  box(stone, 0, second + 0.5, attic - 0.6, -0.6, 48, 2.4);
  for (let i = 0; i < 7; i++) {
    const x = -half + bay * (i + 0.5);
    stoneOn();
    face(pale, x, second + 1.4, attic - 1.3, 0.7, 4.2);
    goldOn(0.5);
    face(night ? gold : dim(stone, 0.72), x, second + 2.1, attic - 2, 0.8, 1.7);
  }
  stoneOn();
  box(pale, 0, attic - 0.6, attic + 0.3, -0.2, 50, 3.4);
  line(attic + 0.3, 50, 1.55);
  goldOn(0.8);
  for (let i = 0; i < 30; i++) m.turn(gold, at(-24.4 + i * 1.68, attic + 0.3, 1.2), [[0.42, 0], [0, 1.15]], 3);
  for (const side of [-1, 1]) {
    const x = side * (half + 3.4);
    stoneOn();
    const pediment = Array.from({ length: 6 }, (_, i): readonly [number, number] => [x - Math.cos((i / 5) * Math.PI) * 3.8, attic + 0.3 + Math.sin((i / 5) * Math.PI) * 2.3]);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [pediment[i], pediment[i + 1]];
      m.face(stone, front, at(a[0], attic + 0.3, 1.5), at(b[0], attic + 0.3, 1.5), at(b[0], b[1], 1.5), at(a[0], a[1], 1.5));
    }
    // The two gilded groups: a figure with wings, and one on each side.
    goldOn(1);
    m.turn(gold, at(x, attic + 2.5, -0.8), [[1.1, 0], [0.85, 1.2], [1, 2.2], [0.45, 3.6], [0, 4.7]], 6);
    for (const u of [-1, 1]) {
      m.turn(gold, at(x + u * 1.5, attic + 2.1, -0.7), [[0.7, 0], [0.65, 1.6], [0, 3]], 5);
      m.bar(gold, at(x + u * 0.5, attic + 5.2, -0.8), at(x + u * 2.1, attic + 7.4, -0.9), 0.5);
    }
  }

  // The low dome over the hall, and its lantern.
  const middle = -34;
  const curve: (readonly [number, number])[] = [[20.6, attic + 4.4], [18.2, attic + 7.6], [15.2, attic + 9.8], [11.2, attic + 11.7], [6.5, attic + 13], [3.4, attic + 13.5]];
  const round = near ? 32 : 24;
  stoneOn();
  m.turn(stone, at(0, 0, middle), [[20, attic - 6], [20, attic + 3.4], [20.8, attic + 4.4]], round);
  m.use(night ? 'enamel' : 'satin', night ? 0.12 : 0);
  m.turn((_, side) => (side % 2 ? dome : dim(dome, 0.84)), at(0, 0, middle), curve, round);
  goldOn(0.9);
  m.turn(gold, at(0, 0, middle), [[3.4, attic + 13.4], [2.4, attic + 14.6], [2.3, attic + 16.6], [2.9, attic + 16.8], [0, attic + 19.4]], 8);
  if (night) {
    m.use('enamel', 2.2);
    // Only the ribs that are seen from the front.
    for (let i = -3; i <= 3; i++) for (let k = 1; k < curve.length; k++) {
      const angle = (i / 12) * Math.PI * 2;
      const [p, q] = [curve[k - 1], curve[k]].map(([r, y]) => at(Math.sin(angle) * r * 1.005, y + 0.1, middle + Math.cos(angle) * r * 1.005));
      m.bar(cold, p, q, 0.24);
    }
    glows.push({ at: at(0, attic + 10, middle + 18), size: 62, paint: cold, strength: 0.22 }, { at: at(0, 12, 6), size: 66, paint: hex(0xff8a3a), strength: 0.16 });
  }

  // The stage house: a great gable, and Apollo with his lyre on its top.
  const [back, wide, eaves, ridge] = [-53, 26, 40, 50.5];
  stoneOn();
  m.face(stone, front, at(-wide, 20, back), at(wide, 20, back), at(wide, eaves, back), at(-wide, eaves, back));
  m.face(stone, front, at(-wide, eaves, back), at(wide, eaves, back), at(0, ridge, back));
  for (const side of [-1, 1]) {
    stoneOn();
    m.face(pale, front, at(side * 27, eaves - 0.3, back + 1.2), at(0, ridge + 0.4, back + 1.2), at(0, ridge - 1.1, back + 1.2), at(side * 27, eaves - 1.6, back + 1.2));
    m.face(stone, [side, 0, 0], at(side * wide, 20, back), at(side * wide, eaves, back), at(side * wide, eaves, back - 62), at(side * wide, 20, back - 62));
    m.use('satin');
    m.face(night ? hex(0x2c3048) : hex(0x7f8a8c), [side, 2, 0], at(side * 27, eaves - 0.3, back + 1.2), at(0, ridge + 0.4, back + 1.2), at(0, ridge + 0.4, back - 62), at(side * 27, eaves - 0.3, back - 62));
    goldOn(1.4);
    m.turn(gold, at(side * wide, eaves - 0.2, back + 0.8), [[1.4, 0], [1.1, 2.6], [0, 4.8]], 5);
    if (night) {
      m.use('enamel', 2.2);
      m.bar(pick(signs.paints, 0), at(side * 27, eaves - 0.2, back + 1.4), at(0, ridge + 0.5, back + 1.4), 0.3);
    }
  }
  goldOn(1.2);
  m.turn(gold, at(0, ridge, back + 0.6), [[1.7, 0], [1, 2.4], [1.15, 3.6], [0.5, 4.8], [0, 5.9]], 6);
  for (const side of [-1, 1]) m.bar(gold, at(side * 0.8, ridge + 3.6, back + 0.6), at(side * 0.7, ridge + 8.2, back + 0.6), 0.45);
  stoneOn();
  for (const side of [-1, 1]) box(stone, side * 37, 0, 24, -80, 22, 56);
};

export const vendome: Monument = ({ m, theme, detail, glows }, [x, y, z]) => {
  const bronze = theme.night ? hex(0x4a6a72) : hex(0x5f7a68);
  const sides = detail > 1 ? 16 : 10;
  m.base = [x, y + 20, z];
  m.use('satin');
  m.box(bronze, [x, y + 3, z], [6, 6, 6], 0.7, 'lrbf');
  // The band of bronze that climbs around it.
  m.turn((ring) => (ring % 2 ? bronze : dim(bronze, 0.8)), [x, y, z], [[2.2, 6], ...Array.from({ length: 10 }, (_, i): readonly [number, number] => [1.95 - i * 0.03, 8 + i * 3.1]), [2.4, 37], [2.4, 38], [1.2, 38], [1.2, 40], [0.6, 40], [0.7, 42], [0.3, 43.4], [0, 44.3]], sides);
  if (!theme.night) return;
  m.use('enamel', 2.2);
  m.turn(theme.signs.paints[1], [x, y, z], [[2.45, 37.3], [2.45, 37.6]], sides);
  m.turn(theme.signs.paints[1], [x, y, z], [[2.4, 6], [2.4, 6.3]], sides);
  glows.push({ at: [x, y + 36, z], size: 16, paint: theme.signs.paints[1], strength: 0.3 });
};
