// Code Apache-2.0. The sculptural designs are CC BY-NC 4.0, 16987231 Canada Inc.
// See scripts/streets/ETOILE.md. These are model coordinates, with no image input.
import { dim, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import { limestone, sides, trim } from './architecture';

/** Faceted high relief. Each stroke has two high points and eight shoulders
 * that sink into the stone. The figures stand in front of the drapery and
 * attributes. The axes here are decimetres right and down from the top centre. */
export function group({ m, detail }: Site, at: (x: number, y: number, z: number) => V, out: V,
  index: number, width: number, height: number, back: number) {
  const close = detail > 1;
  const point = (x: number, y: number, z: number) => at(x * width / 82, (105 - y) * height / 105, back + z * .1);
  m.use('stone');
  // The two ends can have different radii. Undercuts facing down into
  // the group catch less ambient light than the ridges above them.
  function carve(x: number, y: number, u: number, v: number, r: number, s: number, depth: number) {
    const length = Math.hypot(u - x, v - y) || 1;
    const a = (u - x) / length, b = (v - y) / length;
    const edge = (i: number, j: number, end = false, rise = .12) => {
      const size = end ? s : r;
      return point((end ? u : x) + (a * i - b * j) * size, (end ? v : y) + (b * i + a * j) * size, rise);
    };
    const a1 = point(x, y, depth), a2 = point(u, v, depth * .91);
    const light = depth > 11 ? trim : limestone;
    for (const k of sides) {
      const p = edge(0, k), q = edge(0, k, true);
      const color = dim(light, .85 - k * a * .12);
      if (close) {
        const t = edge(-.72, k * .72), w = edge(.72, k * .72, true);
        m.face(color, out, a1, p, t);
        m.face(color, out, a1, t, edge(-1, 0));
        m.face(color, out, a2, q, w);
        m.face(color, out, a2, w, edge(1, 0, true));
      } else {
        m.face(color, out, a1, p, edge(-1, 0));
        m.face(color, out, a2, q, edge(1, 0, true));
      }
      if (close && r >= 2) {
        const mid = edge(0, .72 * k, false, depth * .72);
        const tip = edge(0, .72 * k, true, depth * .64);
        m.face(light, out, a1, a2, tip, mid);
        m.face(color, out, mid, tip, q, p);
        m.face(color, out, a1, mid, p);
        m.face(color, out, a2, tip, q);
      } else m.face(light, out, a1, a2, q, p);
    }
  }
  const limb = (x: number, y: number, u: number, v: number, w: number, h: number, r: number, d: number) => {
    carve(x, y, u, v, r, r * .76, d);
    carve(u, v, w, h, r * .78, r * .46, d + 1);
    if (close && h >= 95) carve(w, h, w + (w < 0 ? -3 : 3), h + 1, 1.9, 1.4, d);
  };
  function head(x: number, y: number, d: number, turn: number, helm = false) {
    carve(x + turn, y + 1, x, y + 8, 2.6, 3.7, d - 2);
    carve(x, y - 1.5, x + turn, y + 2, 4, 2.9, d);
    if (!close) return;
    carve(x - 3, y - 2, x + 3, y - 2, 1.6, 1.5, d + 1);
    carve(x + turn, y, x + turn * 1.6, y + 1, .85, .67, d + 1.7);
    if (helm) carve(x, y - 3, x - 2, y - 7, 1, 1.7, d);
    else for (const k of sides) carve(x + 3 * k, y - 1, x + 3.7 * k, y + 2, 1.9, 1.3, d - .8);
  }
  function folds(x: number, y: number, u: number, v: number, span: number, depth: number) {
    carve(x, y, u, v, span * .65, span, depth - 2);
    if (close) for (let i = -2; i <= 2; i++) {
      const a = i * span * .43;
      carve(x + a * .57, y, u + a, v + (i % 2) * 2, 1.2, span * .25, depth + Math.cos(i * 3));
    }
  }
  function wing(x: number, y: number, k: number, fall: number) {
    carve(x, y + 6, x + k * 19, y + fall * .62, 6, 7, 5);
    if (close) for (let i = 0; i < 7; i++) {
      carve(x + k * (i + 2), y + i * 1.8, x + k * (20 + i), y + fall + i * 2.1, 2.4, .6, 7);
    }
  }
  // Background witnesses. Their heads remain distinct at avenue distance.
  function witness(x: number, y: number, end: number, turn: number) {
    folds(x, y + 9, end, 96, 8, 6);
    carve(x - 4, y + 7, x + 4, y + 8, 3.5, 3.5, 6);
    if (close) carve(end, 96, end + turn * 4, 101, 3, 2, 7);
    head(x, y, 8, turn);
  }
  if (index === 0) {
    // Cortot. Seated History and the kneeling city, Victory crowning Napoleon,
    // and Fame flying across the palms with her long trumpet.
    for (const k of sides) wing(k * 6, 3, k, 4);
    carve(-2, 96, 9, 97, 7, 7, 7);
    witness(-21, 51, -30, -1);
    witness(33, 72, 34, -1);
    folds(-4, 27, -30, 39, 7, 8);
    carve(-7, 29, 6, 19, 5, 6, 10);
    head(6, 13, 10, -1);
    limb(1, 19, -11, 19, -20, 13, 2.3, 11);
    carve(3, 14, -27, 10, .6, 2.1, 13);
    limb(10, 20, 12, 28, 20, 23, 2, 10);
    carve(1, 5, 27, 33, .9, .9, 10);
    folds(22, 68, 21, 94, 9, 9);
    carve(19, 52, 21, 67, 5, 6, 10);
    head(20, 46, 11, -1);
    limb(16, 53, 8, 45, 4, 36, 2.3, 12);
    limb(4, 36, -1, 34, -5, 36, 1.2, 13);
    limb(-4, 72, -2, 84, 0, 95, 3.6, 10);
    limb(4, 69, 6, 80, 9, 95, 3.9, 11);
    folds(-1, 53, -3, 78, 10, 14);
    head(0, 43, 15, 0);
    limb(-7, 51, -13, 63, -23, 68, 3, 14);
    limb(6, 51, 12, 63, 5, 55, 3, 14);
    carve(5, 50, 10, 70, 1.5, .8, 16);
    folds(-23, 76, -25, 99, 8, 11);
    head(-19, 69, 11, 1);
    limb(-22, 78, -16, 88, -7, 95, 2.6, 13);
  } else if (index === 1) {
    // Rude. The winged figure, the sword and the opposite raised arm.
    wing(6, 6, 1, 9);
    wing(-6, 8, -1, 5);
    folds(4, 24, 27, 37, 9, 8);
    carve(-2, 19, 4, 31, 6, 4.5, 12);
    head(0, 13, 13, 1, true);
    limb(-5, 21, -17, 24, -25, 20, 2.5, 12);
    carve(-23, 21, -39, 18, 1, .22, 13);
    limb(4, 20, 10, 11, 12, 1, 2.5, 12);
    limb(4, 32, 13, 38, 24, 44, 3.8, 10);
    folds(-2, 33, -9, 49, 11, 7);
    carve(5, 79, -3, 94, 12, 11, 6);
    witness(-28, 58, -23, -1);
    witness(29, 53, 30, -1);
    limb(-10, 73, -23, 84, -27, 101, 5.5, 10);
    limb(-4, 72, 7, 85, 15, 101, 5, 9);
    carve(-7, 54, -3, 72, 8.5, 7, 13);
    head(-5, 47, 14, 1);
    carve(-7, 50, -4, 53, 3, 1.3, 15);
    limb(-12, 55, -18, 47, -21, 38, 3.3, 14);
    limb(-1, 54, 7, 55, 14, 48, 3.5, 12);
    carve(-14, 67, 3, 69, 1, 1, 15);
    carve(11, 62, 12, 76, 6, 4.6, 15);
    head(11, 55, 15, -1, true);
    limb(15, 62, 22, 69, 14, 65, 2.6, 15);
    limb(10, 75, 1, 87, -1, 101, 4, 15);
    limb(14, 75, 21, 88, 25, 101, 4.1, 14);
    carve(14, 63, 20, 90, 1.2, .6, 16);
  } else if (index === 2) {
    // Étex. The descending wings, rearing horse, falling rider and defender.
    for (const k of sides) wing(k * 4, 3, k, 22);
    folds(2, 21, -5, 36, 10, 8);
    carve(6, 15, 4, 23, 7, 5, 10);
    head(5, 9, 11, 0);
    limb(0, 17, -8, 25, -20, 30, 2.6, 9);
    limb(10, 17, 8, 29, 4, 38, 2.4, 10);
    carve(-20, 45, 19, 64, 11, 13, 7);
    carve(-23, 40, -20, 55, 6, 3.6, 11);
    limb(-11, 60, -27, 55, -36, 69, 4, 9);
    if (close) for (let j = 0; j < 8; j++) carve(-27 + 3 * j, 39, -30 + 4 * j, 45, 2, .5, 10);
    carve(25, 44, 14, 55, 6, 5, 9);
    head(29, 42, 10, 1);
    limb(26, 49, 32, 57, 36, 69, 3, 11);
    folds(-19, 72, -31, 91, 8, 7);
    witness(-11, 75, -20, 1);
    witness(18, 76, 20, -1);
    head(23, 87, 10, -1);
    carve(2, 63, 1, 78, 9, 5.4, 14);
    head(1, 55, 15, -1);
    limb(-4, 64, -12, 71, -18, 80, 3, 13);
    limb(9, 64, 13, 68, 11, 81, 3, 13);
    limb(-1, 78, -12, 89, -21, 101, 4.5, 12);
    limb(4, 78, 7, 91, 9, 102, 4, 14);
  } else {
    // Étex. Minerva, the branches and grain, the bull, the family and
    // the soldier standing over the sword he is returning to its sheath.
    for (const k of sides) {
      carve(24 * k, 40, 17 * k, 16, 6, 8, 5);
      if (close) for (let j = 0; j < 8; j++) carve(21 * k, 14 + j * 3, (26 + j % 3) * k, 9 + j * 3, 2.4, 1, 6);
    }
    folds(0, 24, 0, 44, 10, 10);
    head(0, 11, 11, 0, true);
    limb(-6, 20, -12, 27, -18, 42, 3.4, 10);
    limb(6, 19, 15, 24, 27, 28, 3, 11);
    carve(25, 34, 30, 19, 1.6, .24, 10);
    carve(-8, 51, 17, 52, 10, 11, 6);
    carve(25, 43, 28, 54, 5, 3.4, 9);
    limb(21, 46, 18, 40, 13, 37, 2, 10);
    head(-17, 44, 9, 1);
    carve(-13, 50, -25, 69, 6, 7, 9);
    limb(-15, 52, -4, 45, 12, 38, 3, 11);
    witness(-18, 73, -17, 1);
    head(-25, 84, 11, 1);
    witness(24, 81, 15, 1);
    limb(21, 86, 24, 94, 32, 98, 2.7, 12);
    if (close) for (let j = 0; j < 6; j++) carve(25, 91, 26 + j * 2, 63 + j, 1.4, .4, 8);
    carve(2, 59, 2, 73, 9, 5.6, 14);
    head(2, 51, 15, 0, true);
    limb(-2, 72, -4, 86, -11, 101, 4.1, 14);
    limb(5, 72, 6, 85, 4, 102, 4, 13);
    limb(-5, 61, -7, 70, 5, 66, 3.2, 15);
    limb(9, 60, 12, 71, 11, 79, 3, 14);
    carve(5, 65, 11, 83, 1.3, .9, 16);
  }
}
