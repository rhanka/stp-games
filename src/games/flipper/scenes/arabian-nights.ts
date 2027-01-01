/**
 * The Thousand and One Nights: a night of lamps in indigo, turquoise glazed tiles and gold. Three celestial signs in order open the cave of the
 * forty thieves, a brass lamp sends turquoise smoke to unroll a crimson flying carpet over palace domes and three towers, and the great egg of the
 * Roc hatches on night one thousand and two. From section 10.5 of docs/PINBALL.md, after Galland (1704): smoke only, no genie, no letters.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import {
  along, clamp, cutOf, dice, eyes, hex, hourOf, lerp, moodsOf, Painter, palm, type Pen, sideAt, skyOf, stand, stars, times, TURN, upright, wireRail,
} from '../kit';
import { arch, hour, left, smooth, squash, tilt, tremble } from '../motion';
import { curve, LANE, type World } from '../physics';
import { blink, CARPET, CAVE, cracks, EGG, flown, hatched, JARS, LAMP, MONKEY, opened, shiver, signs, SKIES, smoke, TOWERS, unrolled, wantedTower, wing } from './arabian-nights.journey';
import { AMBER, CLAY, CREAM, crescent, CRIMSON, GOLD, INDIGO, NIGHT, PEARL, SANDSTONE, SILVER, SMOKE, star8, STRAW, sunEmblem, tiles, TURQUOISE, WALNUT, WINDOWS } from './arabian-nights.paint';
import type { Scenery } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [0.48, 0.76, -0.44], [1.55, 1.72, 2.08], [0.34, 0.36, 0.56], [0.32, 0.2], [0.55, 0.48, 0.36], 1.02, 0.24),
  hourOf(SKIES[1], [0.44, 0.78, -0.44], [1.75, 1.68, 1.85], [0.36, 0.32, 0.48], [0.3, 0.2], [0.68, 0.46, 0.28], 1.0, 0.26),
  hourOf(SKIES[2], [0.5, 0.74, -0.46], [1.48, 1.74, 2.22], [0.3, 0.38, 0.58], [0.35, 0.22], [0.48, 0.52, 0.45], 1.04, 0.24),
  hourOf(SKIES[3], [0.46, 0.78, -0.42], [1.62, 1.85, 2.18], [0.34, 0.4, 0.58], [0.28, 0.22], [0.62, 0.62, 0.58], 1.02, 0.22),
  hourOf(SKIES[4], [0.55, 0.68, -0.48], [2.1, 1.85, 1.72], [0.42, 0.36, 0.52], [0.3, 0.16], [0.85, 0.52, 0.32], 0.98, 0.18),
], STEPS);

/** Dark theme: deeper indigo midnight, warm golden rim on the ball, glowing pierced lanterns and 40 city windows. */
const EVENING: Mood = {
  ...hourOf(['090c22', '19163c', '3c2244'], [0.48, 0.76, -0.44], [0.68, 0.82, 1.18], [0.18, 0.21, 0.38], [0.32, 0.2], [0.65, 0.55, 0.42], 0.82, 0.4),
  rim: { direction: [-0.7, 0.35, -0.5], color: [2.2, 1.08, 0.34] },
};

const colors = {
  body: 'varnish', wood: WALNUT, brass: GOLD, shoulder: hex('4e3040'), wall: hex('5c3d42'), sling: TURQUOISE, rope: PEARL,
  flipper: CRIMSON, band: CREAM, apron: hex('4e3040'), quiet: hex('7d8a96'),
} as const;

const BOTH = [-1, 1] as const;
const LANTERNS = [-4.6, 3.74] as const;

// ---------------------------------------------------------------------------------------------------------------- city, courtyard & towers

/** An onion dome seated at (x, y, z): radius `r`, height `h`. */
function dome(w: Pen, x: number, y: number, z: number, r: number, h: number, color: Color | string, sides = 14) {
  w.use('stone', color, x * 3 + z);
  w.lathe(x, y, z, [[r * 0.9, 0], [r * 1.04, h * 0.32], [r * 0.92, h * 0.62], [r * 0.5, h * 0.84], [r * 0.14, h * 0.95], [0, h]], sides);
  w.use('brass', GOLD, 1);
  w.rod([x, y + h * 0.95, z], [x, y + h + 0.28, z], 0.03, 5);
  w.lump(x, y + h + 0.18, z, 0.06, 1, 6, 0);
}

/** Three rows of moonlit palace domes, terraces and two slender towers behind the arch, plus the silver crescent in the sky. */
function city(w: Pen) {
  const rows = [
    { z: -2.6, y: -0.4, color: '4a2f5a', blocks: [[-6.8, 2.4, 2.1], [-3.8, 2.8, 2.5], [0.2, 3.2, 2.7], [3.8, 2.8, 2.4], [7, 2.4, 2]] },
    { z: -4.7, y: -0.2, color: '392652', blocks: [[-9.2, 3.2, 2.7], [-5.4, 3.6, 3.2], [-1.2, 4.2, 3.6], [3, 3.8, 3.3], [7.2, 3.4, 2.9], [10.8, 3, 2.5]] },
    { z: -7.1, y: 0.1, color: '2a1f4a', blocks: [[-12, 4, 3.4], [-7.2, 4.4, 4], [-2.4, 4.8, 4.4], [2.4, 4.6, 4.2], [7.4, 4.2, 3.8], [12, 3.8, 3.3]] },
  ] as const;
  rows.forEach(({ z, y, color, blocks }, r) => {
    for (const [x, wide, tall] of blocks) {
      w.use('stone', color, x + r);
      w.box(x, y + tall / 2, z, wide, tall, 1.35, 0);
      w.box(x, y + tall + 0.08, z, wide + 0.12, 0.14, 1.45, 0);
      if (Math.abs(x) < 10 && (Math.round(Math.abs(x)) + r) % 2 === 0) {
        dome(w, x, y + tall + 0.1, z, wide * 0.34, tall * 0.42, r === 0 ? '5c3c6e' : color, 12);
      }
    }
  });
  // Two tall flanking watchtowers rising into the indigo sky.
  for (const [x, z, tall] of [[-5.6, -4.1, 4.4], [5.8, -4.3, 4.2]] as const) {
    w.use('stone', '3d2956', x);
    w.lathe(x, -0.3, z, [[0.52, 0], [0.46, tall * 0.72], [0.58, tall * 0.76], [0.58, tall * 0.84], [0.42, tall * 0.86], [0.42, tall]], 10);
    dome(w, x, tall - 0.32, z, 0.45, 0.72, '5a3d6e', 10);
  }
  // Crescent moon high on the right in the sky.
  w.at(5.2, 5.1, -9.8, () => upright(w, (p) => crescent(p, 0, 0, 1.05, hex('f7ecc8'), 12), 0.004, 1.1));
}

/** 40 warm lit windows across the three skyline rows. Drawn in one model; evening boosts their glow. */
function windows(w: Pen, glow: number) {
  w.use('matte', AMBER, 0, glow);
  for (const [x, y, z, wide, tall] of WINDOWS) w.box(x, y, z + 0.72, wide, tall, 0.04, 0);
}

/** One ivory palace tower behind the arch, with turquoise trim, an arched glowing chamber and a gilded dome. */
function tower(w: Pen, x: number, z: number, high: number) {
  w.at(x, 0, z, () => {
    w.use('stone', CREAM, x * 4);
    w.lathe(0, 0, 0, [[0.46, 0], [0.42, high * 0.68], [0.48, high * 0.72], [0.48, high * 0.8], [0.38, high * 0.82]], 12);
    w.use('enamel', TURQUOISE, 2);
    w.lathe(0, high * 0.71, 0, [[0.49, 0], [0.49, 0.12]], 12);
    // Four slender pillars around the glowing lantern chamber.
    w.use('stone', CREAM, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i * TURN) / 4 + Math.PI / 4;
      w.cylinder(Math.cos(a) * 0.3, high * 0.94, Math.sin(a) * 0.3, 0.045, high * 0.28);
    }
    w.use('matte', AMBER, 0, 1.45);
    w.cylinder(0, high * 0.93, 0, 0.21, high * 0.22);
    dome(w, 0, high * 1.07, 0, 0.42, 0.56, CREAM, 12);
  });
}

/** Moonlit courtyard and desert horizon outside the cabinet (`room = true`). */
function courtyard(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -14], [60, -14], [60, 40], [-60, 40]], hex('181533'));
  p.rise(1);
  // Wide tiled courtyard slabs flanking the cabinet.
  for (const s of BOTH) {
    p.fill([[s * 5.6, -2], [s * 14, -2], [s * 14, 24], [s * 5.6, 24]], hex('241e44'));
  }
  p.rise(1);
  const chance = dice(14);
  for (let i = 0; i < 30; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * chance(6.4, 13), chance(0, 22)];
    star8(p, x, z, chance(0.28, 0.44), i % 3 ? hex('2d2754') : hex('1c3a54'));
  }
  w.at(0, -0.58, 0, () => p.draw(w, 'satin', 0.01));
}

/** Pierced brass lantern standing on a shoulder. */
function piercedLantern(w: Pen, x: number, z: number) {
  w.at(x, 0.44, z, () => {
    w.use('brass', GOLD, 2);
    w.lathe(0, 0, 0, [[0.2, 0], [0.2, 0.06], [0.14, 0.1], [0.14, 0.13]], 6);
    w.lathe(0, 0.42, 0, [[0.18, 0], [0.2, 0.04], [0.12, 0.14], [0.05, 0.22], [0, 0.26]], 6);
    for (let i = 0; i < 6; i++) {
      const a = (i * TURN) / 6;
      w.cylinder(Math.cos(a) * 0.14, 0.28, Math.sin(a) * 0.14, 0.016, 0.3);
    }
    w.use('matte', AMBER, 0, 1.4);
    w.lathe(0, 0.13, 0, [[0.1, 0], [0.115, 0.14], [0.1, 0.28], [0, 0.29]], 8);
  });
}

// ---------------------------------------------------------------------------------------------------------------- fixed playfield structures

/** White limestone terrace stairs edged with turquoise tiles and brass rails. The carpet lies at their end, over a landing that is one step lower. */
export function terraceRamp(w: Pen, path: readonly Vec3[]) {
  const from = path[0];
  const widthAt = ([x, y, z]: Vec3) => lerp(1.75, 1.1, clamp(Math.hypot(x - from[0], y - from[1], z - from[2]) / 1.2));
  const points = path.slice(0, -3);
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(dx, dz);
    w.use('stone', i % 2 ? CREAM : hex('e5d9c6'), i);
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () =>
      w.box(0, -0.042, 0, widthAt(p), 0.08, Math.hypot(flat, dy) * 0.94, 0), Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  for (const side of BOTH) {
    const edge = points.slice(0, -1).map((place, i): Vec3 => {
      const [nx, nz] = sideAt(points, i);
      const out = side * (widthAt(place) / 2 - 0.03);
      return [place[0] + nx * out, place[1], place[2] + nz * out];
    });
    w.use('enamel', TURQUOISE, 2);
    w.tube(w.thin(edge).map(([x, y, z]) => [x, y + 0.03, z]), 0.055, 6);
    w.use('brass', GOLD, 1);
    w.tube(w.thin(edge).map(([x, y, z]) => [x, y + 0.32, z]), 0.032, 5);
    for (let i = 0; i < edge.length; i += 4) w.cylinder(edge[i][0], edge[i][1] + 0.16, edge[i][2], 0.03, 0.3);
  }
  const [[ax, ay, az], [bx, by, bz]] = [points.at(-1)!, path.at(-1)!];
  w.at((ax + bx) / 2, (ay + by) / 2 - 0.2, (az + bz) / 2, () => {
    w.use('stone', CREAM, 3);
    w.box(0, 0, 0.15, 1.18, 0.09, 1.25, 0);
    w.use('enamel', TURQUOISE, 4);
    w.box(0, 0.05, 0.15, 0.92, 0.02, 1, 0);
  }, Math.atan2(bx - ax, bz - az), -Math.atan2(by - ay, Math.hypot(bx - ax, bz - az)));
}

/** Sandstone cave of the forty thieves hugging the cave wall chain, with heaps of brass gold tucked along its back curve. */
export function caveHill(w: Pen) {
  const corners: readonly Vec3[] = [[-2.35, 0.55, 5], [-2.3, 1.05, 3.7], [-1.35, 1.75, 3], [-0.4, 1.05, 3.7], [-0.35, 0.55, 5]];
  const ridge: Vec3[] = [];
  for (let s = 0; s + 1 < corners.length; s++) {
    const [a, b] = [corners[s], corners[s + 1]];
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      ridge.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    }
  }
  ridge.push(corners.at(-1)!);
  const beds = ['8a6f57', 'a38364', '735c47', '8a6f57'].map(hex);
  const profile = [[0.07, 0], [0.075, 0.45], [0.06, 0.85], [0, 1], [-0.08, 0.75], [-0.08, 0]] as const;
  for (let k = 0; k < 5; k++) {
    w.use('stone', beds[k % beds.length], k);
    w.sheet((u, v) => {
      const i = Math.min(ridge.length - 1, Math.round(u * (ridge.length - 1)));
      const [nx, nz] = sideAt(ridge, i);
      const [out, up] = [lerp(profile[k][0], profile[k + 1][0], v), lerp(profile[k][1], profile[k + 1][1], v)];
      const rough = 1 + 0.08 * Math.sin(i * 1.9 + k);
      return [ridge[i][0] - nx * out, ridge[i][1] * up * rough, ridge[i][2] - nz * out];
    }, ridge.length - 1, 1);
  }
  // Heaps of gleaming gold tucked inside along the back wall (z < 3.6, safely behind the hole at 4.25).
  const chance = dice(7);
  for (let i = 0; i < w.few(18, 8); i++) {
    const t = i / 17;
    const x = lerp(-2.05, -0.65, t);
    const z = 3.22 + 0.26 * Math.abs(t - 0.5) * 2 + chance(-0.06, 0.06);
    w.use('brass', i % 4 ? GOLD : AMBER, i);
    w.lump(x, 0.06 + 0.12 * (1 - Math.abs(t - 0.5) * 1.6), z, chance(0.08, 0.13), i, 7, 0.18);
  }
}

/** Twin slender brass columns standing on the walls of a lane to carry a celestial arch high above the ball. */
function lanePillars(w: Pen, x0: number, x1: number, z: number, foot0: number, foot1: number) {
  w.use('brass', GOLD, 2);
  for (const [x, foot] of [[x0, foot0], [x1, foot1]] as const) {
    w.cylinder(x, (foot + 1.05) / 2, z, 0.045, 1.05 - foot);
    w.lump(x, 1.06, z, 0.075, 1, 8, 0);
  }
}

// ---------------------------------------------------------------------------------------------------------------- moving props

/** Heavy sandstone slab closing the cave mouth (2.02 wide, 0.94 high, 0.12 thick). */
function rockSlab(w: Pen) {
  w.use('stone', SANDSTONE, 3);
  w.mesh(plate([[-1, 0], [1, 0], [0.96, 0.72], [0.7, 0.92], [0, 0.98], [-0.7, 0.92], [-0.96, 0.72]], 0.12, 0.03));
  w.use('stone', hex('6f5744'), 5);
  w.box(0, 0.48, 0.05, 1.48, 0.08, 0.04, 0);
  w.use('brass', GOLD, 2);
  w.at(0, 0.52, 0.07, () => upright(w, (p) => star8(p, 0, 0, 0.22, GOLD), 0.004, 0.25));
}

/** Crimson woven flying carpet (1.5 x 1.0 in 12 x 8 pieces), double waves of 0.06, gold geometric border & fringe. */
function carpetMesh(w: Pen) {
  const at = (u: number, v: number, lift = 0): Vec3 => {
    const x = (u - 0.5) * 1.5;
    const z = (v - 0.5) * 1.02;
    const cradle = Math.exp(-((x * x) / 0.18 + (z * z) / 0.14));
    const wave = 0.06 * Math.sin(u * Math.PI * 2.4) * Math.sin(v * Math.PI) + 0.04 * Math.cos(v * Math.PI * 2) * (1 - Math.abs(2 * u - 1));
    // Slight cradle dip in the middle where the ball rests.
    return [x, wave * (1 - cradle) - 0.08 + lift, z];
  };
  w.use('cloth', CRIMSON, 3);
  w.sheet((u, v) => at(u, v), 12, 8);
  // Golden inlaid border & central turquoise-gold geometric medallion (no letters).
  w.use('brass', GOLD, 2);
  for (const s of BOTH) {
    w.tube(times(9, (i) => at(i / 8, s < 0 ? 0.08 : 0.92, 0.004)), 0.018, 4);
    w.tube(times(7, (i) => at(s < 0 ? 0.07 : 0.93, i / 6, 0.004)), 0.018, 4);
    // Golden fringes along front and back edges.
    for (let k = 0; k < 7; k++) {
      const v = 0.08 + (k / 6) * 0.84;
      const a = at(s < 0 ? 0 : 1, v, 0);
      w.rod(a, [a[0] + s * 0.18, a[1] - 0.03, a[2]], 0.014, 4);
    }
  }
  w.at(0, -0.078, 0, () => {
    const p = new Painter(w.cut);
    star8(p, 0, 0, 0.28, GOLD);
    p.rise(1);
    star8(p, 0, 0, 0.16, TURQUOISE);
    p.draw(w, 'satin', 0.002);
  });
}

/** Glazed terracotta oil jar bumper (0.62 wide, 1.05 high) with turquoise glaze shoulder and brass collar. */
export function jarBody(w: Pen) {
  w.use('ceramic', CLAY, 2);
  w.lathe(0, 0, 0, [[0.34, 0], [0.52, 0.18], [0.6, 0.44], [0.56, 0.68], [0.42, 0.86], [0.46, 0.96], [0.38, 0.98], [0.36, 0.86]], 18);
  w.use('enamel', TURQUOISE, 1);
  w.lathe(0, 0.56, 0, [[0.59, 0], [0.57, 0.12], [0.49, 0.24]], 18);
  w.use('brass', GOLD, 3);
  w.lathe(0, 0.54, 0, [[0.61, 0], [0.61, 0.04]], 18);
  w.lathe(0, 0.92, 0, [[0.47, 0], [0.47, 0.05]], 18);
}

/** Terracotta & brass lid seated on an oil jar: jumps by 0.12 when hit, or tilts slightly when eyes peek out. */
export function jarLid(w: Pen) {
  w.use('ceramic', CLAY, 4);
  w.lathe(0, 0, 0, [[0.45, 0], [0.45, 0.06], [0.34, 0.14], [0.14, 0.18], [0, 0.19]], 16);
  w.use('brass', GOLD, 1);
  w.lump(0, 0.24, 0, 0.09, 2, 10, 0);
}

/** Two bright blinking eyes peeking out of the middle oil jar. */
function peeker(w: Pen) {
  w.use('matte', NIGHT, 1);
  w.cylinder(0, 0, 0, 0.34, 0.14);
  eyes(w, 0.12, 0.02, 0.32, 0.075, CREAM, NIGHT);
}

/** Engraved brass oil lamp standing behind the left side target (1.3 long). */
function oilLamp(w: Pen) {
  w.use('brass', GOLD, 2);
  w.lathe(0, 0, 0, [[0.28, 0], [0.22, 0.08], [0.12, 0.18], [0.28, 0.26], [0.36, 0.4], [0.26, 0.56], [0.14, 0.62], [0.18, 0.72], [0, 0.76]], 16);
  // Long curved pouring spout (+x) and scroll handle (-x).
  w.tube([[0.22, 0.38, 0], [0.54, 0.44, 0], [0.76, 0.58, 0]], (t) => 0.13 - 0.075 * t, 8);
  w.tube([[-0.22, 0.54, 0], [-0.46, 0.68, 0], [-0.52, 0.46, 0], [-0.3, 0.32, 0]], 0.045, 6);
  w.use('enamel', TURQUOISE, 1);
  w.lathe(0, 0.36, 0, [[0.37, 0], [0.37, 0.06]], 16);
}

/** Sinbad's monkey sitting behind the right kickback plate, holding a coconut to throw back at the ball. */
function monkeyProp(w: Pen) {
  const fur = hex('6b4a34');
  const face = hex('c9a47a');
  w.use('fur', fur, 3);
  w.scaled(0.85, 1.05, 0.85, () => w.lump(0, 0.36, 0, 0.32, 2, 14, 0.05));
  w.lump(0, 0.78, 0.04, 0.23, 3, 14, 0);
  // Ears & curled tail.
  for (const s of BOTH) w.lump(s * 0.24, 0.8, 0.02, 0.085, 4, 8, 0);
  w.tube([[0, 0.2, -0.26], [0, 0.36, -0.48], [0.16, 0.64, -0.46], [0.22, 0.76, -0.3]], 0.05, 6);
  // Arms raised holding a brown coconut towards the playfield.
  for (const s of BOTH) w.tube([[s * 0.22, 0.54, 0.06], [s * 0.26, 0.5, 0.26], [s * 0.14, 0.46, 0.38]], 0.06, 6);
  w.use('fur', face, 1);
  w.scaled(1, 0.8, 0.7, () => w.lump(0, 0.74, 0.22, 0.15, 1, 10, 0));
  eyes(w, 0.085, 0.82, 0.22, 0.042, CREAM, NIGHT);
  w.use('turned', '5a3620', 2);
  w.lump(0, 0.44, 0.42, 0.14, 5, 10, 0.06);
}

/** Bold downward-pointing amber beacon hovering over the wanted tower during the carpet step (large enough on a 26° wide low screen). */
function towerBeacon(w: Pen) {
  w.use('matte', NIGHT, 0);
  w.mesh(plate([[0, 0], [0.88, 0.82], [0.4, 0.82], [0.4, 1.44], [-0.4, 1.44], [-0.4, 0.82], [-0.88, 0.82]], 0.14, 0));
  w.use('matte', AMBER, 0, 1.6);
  w.at(0, 0, 0.09, () =>
    w.mesh(plate([[0, 0.15], [0.68, 0.78], [0.27, 0.78], [0.27, 1.32], [-0.27, 1.32], [-0.27, 0.78], [-0.68, 0.78]], 0.06, 0)));
}

/** Giant ivory-white egg of the Roc (`r = 0.78`) nestled in woven twigs, with 0..3 glowing golden cracks. */
function rocEgg(w: Pen, crackCount: number) {
  // Low straw twig wreath around the egg base.
  w.use('turned', STRAW, 4);
  for (let i = 0; i < 10; i++) {
    const a = (i * TURN) / 10;
    w.at(Math.cos(a) * 0.74, 0.09, Math.sin(a) * 0.74, () => w.box(0, 0, 0, 0.48, 0.12, 0.1, 0.03), -a + 0.5, 0.12);
  }
  // Lower 75% of the great white egg (its top cap hinges open on told).
  w.use('ceramic', hex('f4ead6'), 2);
  w.lathe(0, 0.04, 0, [[0.52, 0], [0.72, 0.16], [0.79, 0.42], [0.76, 0.66], [0.64, 0.86], [0.56, 0.88], [0.52, 0.74]], 22);
  // Up to three glowing golden cracks across the front shell.
  if (crackCount <= 0) return;
  w.use('matte', AMBER, 0, 1.5);
  const paths: Vec3[][] = [
    [[0.02, 0.82, 0.62], [-0.14, 0.64, 0.76], [0.06, 0.48, 0.79], [-0.08, 0.3, 0.74]],
    [[0.36, 0.78, 0.52], [0.46, 0.58, 0.64], [0.34, 0.4, 0.71]],
    [[-0.38, 0.76, 0.5], [-0.48, 0.54, 0.62], [-0.36, 0.36, 0.7]],
  ];
  for (let i = 0; i < crackCount; i++) w.tube(paths[i], 0.034, 5);
}

/** Upper cap of the Roc's egg, hinged at its back rim `(0, 0.86, -0.58)`. */
function eggCap(w: Pen) {
  w.use('ceramic', hex('f4ead6'), 3);
  w.lathe(0, 0, 0.58, [[0.64, 0], [0.52, 0.16], [0.32, 0.3], [0.12, 0.37], [0, 0.39]], 20);
}

/** Adorable golden Roc chick bigger than the ball, peeking out once the egg hatches! */
function rocChick(w: Pen) {
  w.use('fur', hex('f2c95e'), 2);
  w.lump(0, 0.22, 0, 0.42, 3, 14, 0.06);
  // Fluffy head crest feathers.
  for (let i = -1; i <= 1; i++) w.at(i * 0.11, 0.62, -0.02, () => w.cone(0, 0.12, 0, 0.08, 0.28), 0, -0.15, -i * 0.25);
  eyes(w, 0.16, 0.32, 0.35, 0.085, CREAM, NIGHT);
  w.use('ceramic', hex('e8822a'), 1);
  w.at(0, 0.2, 0.44, () => w.cone(0, 0.12, 0, 0.12, 0.28), 0, Math.PI / 2 + 0.15);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const LANTERN_HALO: [number, number, number, number] = [1, 0.74, 0.34, 0.68];
const SMOKE_HALO: [number, number, number, number] = [SMOKE[0], SMOKE[1], SMOKE[2], 0];
const GOLD_HALO: [number, number, number, number] = [1, 0.78, 0.3, 0];
const [WARM_DAY, WARM_NIGHT]: readonly Vec3[] = [[0.9, 0.48, 0.16], [2.4, 1.28, 0.42]];
const CAVE_GOLD: Vec3 = [1.8, 1.05, 0.3];

export function arabianNights(world: World): Scenery {
  const { byId } = world;
  const terrace = curve(byId.terrace.def.path!, 0.3);
  const jars = JARS.map((id) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], scale: (byId[id].def.r ?? 0.62) / 0.62 }));
  // Two point lamps: cave gold light + left pierced lantern / oil lamp warm glow (boosted in evening at high/medium).
  const caveLamp = { at: [CAVE[0], 0.9, CAVE[1] + 0.45] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 1.5 };
  const sideLamp = { at: [-4.2, 1.0, 13.6] as Vec3, color: [...WARM_DAY] as [number, number, number], reach: 1.8 };
  const spot: [number, number, number, number] = [0, 0, 0, 0];
  const tail: [number, number, number, number] = [0, 0, 0, 0];

  let crackCount = 0;
  let winGlow = 0.9;
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));
  const show = models({
    city,
    windows: (w) => windows(w, winGlow),
    moonArch: (w) => {
      w.use('brass', GOLD, 1);
      w.bar([-0.9, 0], [0.5, 0], 0, 0.05, 0.06);
      w.at(-0.9, 0.4, 0, () => upright(w, (p) => crescent(p, 0, 0, 0.34, SILVER, 10), 0.004, 0.35));
    },
    starDisc: (w) => {
      const p = new Painter(w.cut);
      star8(p, 0, 0, 0.44, AMBER);
      p.draw(w, 'matte', 0.002, 0.85);
    },
    sunArch: (w) => {
      w.use('brass', GOLD, 1);
      w.bar([-0.5, 0], [0.99, 0], 0, 0.05, 0.06);
      w.at(0.99, 0.4, 0, () => upright(w, (p) => sunEmblem(p, 0, 0, 0.32, GOLD), 0.004, 0.35));
    },
    rock: rockSlab,
    carpet: carpetMesh,
    towerBeacon,
    jar: jarBody,
    lid: jarLid,
    peeker,
    lamp: oilLamp,
    monkey: monkeyProp,
    egg: (w) => rocEgg(w, crackCount),
    eggCap,
    chick: rocChick,
  });

  return {
    mood: MOODS[0],
    moodAt: (view) => (view.dark ? EVENING : MOODS[Math.round(STEPS * hour(view))]),
    lamps: [caveLamp, sideLamp],
    trail: hex('ffc766'),
    colors,
    open: ['tower1', 'tower2', 'tower3'],
    portraitFar: 0.84,
    parts: Object.keys(world.table.parts).concat('lamp', 'monkey'),
    floor: tiles,
    shoulders(w) {
      for (const x of LANTERNS) piercedLantern(w, x, 14.1);
    },
    still(w, room = true) {
      // Mother-of-pearl eight-pointed stars inlaid along the top of the dark walnut frame.
      const inlay = new Painter(w.cut);
      const sideCount = [12, 8, 5][w.cut];
      for (const s of BOTH) for (let i = 0; i < sideCount; i++) star8(inlay, s * 5.31, 6 + (i * 14.4) / (sideCount - 1), 0.14, PEARL);
      const archCount = [11, 7, 5][w.cut];
      for (let i = 1; i < archCount; i++) {
        const a = (i * Math.PI) / archCount;
        star8(inlay, Math.cos(a) * 5.31, 5 - Math.sin(a) * 5.31, 0.14, PEARL);
      }
      w.at(0, 0.862, 0, () => inlay.draw(w, 'satin', 0.001));

      plainWalls(w, world, { colors });
      if (room) courtyard(w);
      caveHill(w);
      // Left and right side target strike plates; lamp and monkey stand behind them.
      w.use('enamel', GOLD, 2);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      // Terrace marble stairs & landing platform.
      terraceRamp(w, terrace);
      // Three ivory palace towers behind the arch + brass wire return rails.
      for (const [tx, , tz] of TOWERS) tower(w, tx, tz, 2.35);
      // Support bracket from the middle tower to the wire junction.
      w.use('brass', GOLD, 1);
      w.rod([-0.3, 2.5, -1.45], [-0.3, 2.55, 0.48], 0.055, 6);
      // One landing before the three pairs of wires fan out. The carpet stops over its edge.
      w.use('enamel', TURQUOISE, 2);
      w.sheet((u, v) => [lerp(-0.65, -0.02, u) + v * lerp(-1.12, 0.85, u),
        lerp(2.63, lerp(2.22, 2.48, u), v), lerp(0.40, lerp(1.37, 1.36, u), v)], 8, 4);
      wireRail(w, byId.tower1.def.path!, GOLD, [0.4, 0.63, 0.86], { x: -5, height: 0.85 }, undefined, 7);
      wireRail(w, byId.tower2.def.path!, GOLD, [], undefined, undefined, 6);
      wireRail(w, byId.tower3.def.path!, GOLD, [0.5, 0.67, 0.86], { x: LANE, height: 0.55 }, undefined, 5);
      // Lane arch pillars (on the walls, clear of the lanes).
      lanePillars(w, -5, -4, 6.4, 0.85, 0.42);
      lanePillars(w, 3.2, 4.2, 6.2, 0.42, 0.55);
    },
    // Palms and moonlit domes flanking a wide screen.
    around(w) {
      const chance = dice(19);
      for (const [x, z, turn] of [[-9.2, 5.5, 0.4], [9.6, 5.2, -0.5], [-10.8, 12.5, 1.1], [11.2, 12.8, -0.9]] as const) {
        palm(w, chance, x, -0.55, z, 2.3, 0.24, turn, 1.05, 7);
      }
      for (const [x, z, r, h] of [[-8.4, 9.2, 1.1, 1.4], [8.8, 9.4, 1.15, 1.5], [-12.8, 8.2, 1.3, 1.7], [13.2, 8.5, 1.3, 1.7]] as const) {
        w.use('stone', '34264e', x);
        w.box(x, -0.1, z, r * 2, 1.0, r * 2, 0);
        dome(w, x, 0.4, z, r * 0.88, h, '463266', 10);
      }
    },
    far: {
      state(view) {
        const now = hour(view);
        winGlow = view.dark ? 1.65 : 0.9;
        return Math.round(STEPS * now) + (view.dark ? 100 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        const time = r.keeps ? 0 : view.time;
        winGlow = view.dark ? 1.65 : 0.9;
        if (r.level === 'plain') stand(r, skies[view.dark ? 0 : Math.min(4, Math.round(now))], 0, -5, 0);
        stars(r, view.dark ? 1 : 0.85, time);
        r.push();
        show.city(r);
        show.windows(r, winGlow);
        r.pop();
        // Warm glow around the two pierced shoulder lanterns in the evening (sized < 1, clear of launcher lane).
        if (view.dark) for (const x of LANTERNS) r.halo(x, 0.86, 14.1, 0.84, LANTERN_HALO);
      },
    },
    draw(r, view) {
      const { time } = view;
      const litSigns = signs(view);
      // Three celestial signs: moon arch, star medallion glow, sun arch. Each rises & glows when reached in order.
      const moonOn = litSigns >= 1;
      stand(r, show.moonArch, -4.5, 1.05 + (moonOn ? 0.07 : 0), 6.4, 0, 0, 0, 1, moonOn ? 0.55 + 0.25 * left(view.age('moon'), 0.6) : 0);
      if (litSigns >= 2) stand(r, show.starDisc, -1.35, 0.025, 7.4, time * 0.35, 0, 0, 1 + 0.15 * left(view.age('star'), 0.5));
      const sunOn = litSigns >= 3;
      stand(r, show.sunArch, 3.7, 1.05 + (sunOn ? 0.07 : 0), 6.2, 0, 0, 0, 1, sunOn ? 0.55 + 0.25 * left(view.age('sun'), 0.6) : 0);

      // Rock door slab: shivers with a golden rim when step 1 finishes, shakes on hit, slides up 0.95 when opened.
      const open = opened(view);
      const buzz = shiver(view);
      const hitRock = view.on('rock') ? tremble(view.age('rock')) : 0;
      const rimGlow = Math.abs(buzz) * 1.4 + 0.4 * left(view.age('rock'), 0.3);
      stand(r, show.rock, -1.35 + 0.03 * buzz, 0.01 + 0.95 * open, 5.05, 0, 0, hitRock, 1, rimGlow);
      // Warm gold spill in front of the cave when step 1 completes or when the rock is open.
      const spill = Math.max(open, view.step === 1 && view.told < 0 ? smooth(view.since / 0.4) * 0.45 : 0);
      if (spill > 0.02) {
        GOLD_HALO[3] = 0.52 * spill;
        r.halo(CAVE[0], 0.06, CAVE[1] + 0.72, 1.65, GOLD_HALO, true);
      }

      // Flying carpet: rests rolled/unrolled on the terrace, then flies directly beneath the ball along CARPET.
      const dist = flown(view);
      along(CARPET, dist, spot);
      const ball = view.riding('carpet');
      const spread = unrolled(view);
      const hover = ball ? 0 : 0.04 * Math.sin(time * 2.1) * smooth(dist / 0.8);
      // Gentle banking angle into the aerial sweep. At the end it dips where the ball leaves it: ahead, or on its right.
      const dips = 0.2 * arch(view.age('carpet') / 0.5);
      const bank = ball ? 0.18 * Math.sin((dist / CARPET.long) * Math.PI * 2) : view.riding('tower3') ? -dips : 0;
      r.push();
      r.translate(spot[0], spot[1] + 0.08 + hover, spot[2]);
      r.rotateY(spot[3]);
      // Its tail goes where its middle has been: first over the terrace, its fringe on the last step.
      along(CARPET, Math.max(0, dist - 0.7), tail);
      r.rotateZ(Math.min(0.42, (spot[1] - tail[1] + 0.04 * Math.max(0, 0.7 - dist)) / 0.7) - dips);
      r.rotateX(bank);
      r.scale(spread, 1, 1);
      show.carpet(r);
      r.pop();
      if (ball) {
        GOLD_HALO[3] = 0.45;
        r.halo(spot[0], spot[1] + 0.02, spot[2], 1.15, GOLD_HALO, true);
      }

      // Wanted-tower cue during the carpet step, boosted while the carpet rides so it stays legible even on a 26° wide low screen.
      const wanted = wantedTower(view);
      if (wanted >= 0) {
        const [tx, , tz] = TOWERS[wanted];
        const bob = time > 0 ? (ball ? 0.1 * Math.sin(time * 5) : 0.05 * Math.sin(time * 2.5)) : 0;
        const scale = ball ? (time > 0 ? 1.05 + 0.06 * Math.sin(time * 6) : 1.08) : 0.88;
        stand(r, show.towerBeacon, tx, 3.15 + bob, tz + 0.2, 0, 0, 0, scale);
        GOLD_HALO[3] = ball ? 0.72 : 0.42;
        r.halo(tx, 2.25, tz + 0.35, ball ? 2.5 : 1.6, GOLD_HALO);
        GOLD_HALO[3] = ball ? 0.55 : 0.28;
        r.halo(tx, 3.85 + bob, tz + 0.1, ball ? 2.6 : 1.7, GOLD_HALO);
      }

      // Three glazed oil jars: squash on hit, lid jumps 0.14; eyes peek & blink inside jar2.
      for (let i = 0; i < jars.length; i++) {
        const { id, x, z, scale } = jars[i];
        const age = view.age(id);
        const tall = squash(age);
        const jump = 0.14 * arch(age / 0.22);
        const eyesOpen = i === 1 ? blink(time, age) : 0;
        r.push();
        r.translate(x, 0, z);
        r.scale((1.5 - tall / 2) * scale, tall * scale, (1.5 - tall / 2) * scale);
        r.glow(0.3 * left(age, 0.25));
        show.jar(r);
        if (i === 1) stand(r, show.peeker, 0, 0.74 + 0.22 * eyesOpen, 0, 0, 0, 0, 1);
        stand(r, show.lid, 0, 0.96 + jump + 0.12 * eyesOpen, 0, 0, -0.22 * eyesOpen);
        r.pop();
      }

      // Brass oil lamp: rocks 10° on hit, sends turquoise smoke curling toward the terrace (no genie).
      const rubbed = view.age('lamp');
      stand(r, show.lamp, LAMP[0], 0.14, LAMP[1], 0.65, 0, 1.25 * tilt(rubbed), 0.95, 0.45 * left(rubbed, 0.4));
      const wisp = smoke(view);
      if (wisp > 0.02) {
        for (let i = 0; i < 6; i++) {
          const u = ((time * 0.45 + i / 6) % 1);
          SMOKE_HALO[3] = 0.62 * wisp * Math.sin(Math.PI * u);
          r.halo(
            lerp(LAMP[0] + 0.55, 1.1, u * 0.55) + 0.18 * Math.sin(time * 4 + i * 1.4),
            0.78 + u * 1.65,
            lerp(LAMP[1], 7.4, u * 0.55),
            0.34 + 0.42 * u,
            SMOKE_HALO,
          );
        }
      }

      // Sinbad's monkey behind the right kickback plate: lunges to toss a coconut back at the ball.
      const toss = left(view.age('monkey'), 0.45);
      stand(r, show.monkey, MONKEY[0] - 0.14 * arch(toss), 0.18, MONKEY[1], -0.72, 0.28 * arch(toss) + 0.03 * Math.sin(time * 1.8), 0, 0.78);

      // Step 4: giant white egg of the Roc rises from its flat nest, cracks with gold light, and hatches when told.
      const up = view.up('egg');
      if (up > 0) {
        crackCount = cracks(view);
        const knocked = view.age('egg');
        const answer = left(knocked, 0.34) * Math.sin(knocked * 38) * 0.12;
        const hatch = hatched(view);
        r.push();
        r.translate(EGG[0], -1.1 * (1 - up), EGG[1]);
        r.rotateZ(answer);
        r.glow(0.35 * left(knocked, 0.3));
        show.egg(r, crackCount);
        stand(r, show.eggCap, 0, 0.86, -0.58, 0, -1.15 * hatch);
        if (hatch > 0.04) stand(r, show.chick, 0, 0.42 + 0.44 * hatch, 0.02, 0.2 * Math.sin(time * 3), 0, 0, 0.5 + 0.5 * hatch);
        r.pop();
      }

      // Told: giant Roc wing shadow sweeps across the playfield in 700 ms (uses floor shadow discs: 0 extra draw calls!).
      const sweep = wing(view);
      if (sweep >= 0) {
        const cx = lerp(-6.5, 6.5, sweep);
        const cz = lerp(4.5, 13.5, sweep);
        const fade = Math.sin(Math.PI * sweep);
        for (let i = -2; i <= 2; i++) r.shadow(cx + i * 1.15, 0.05, cz - Math.abs(i) * 0.75, 2.2 * fade, 1.3 * fade);
      }

      // Point lamps: cave gold grows as the rock opens; warm left lamp boosts in evening at high/medium only.
      // Keep steady flicker + flash under FluidRenderer's FAINT (0.12) threshold so the still picture is not redrawn.
      const nightBoost = view.dark && !cutOf(r.level);
      const pulse = 0.97 + 0.03 * Math.sin(time * 7) + (r.keeps ? 0.05 : 0.3) * left(rubbed, 0.35);
      for (let i = 0; i < 3; i++) {
        caveLamp.color[i] = CAVE_GOLD[i] * (0.25 + 0.75 * spill);
        sideLamp.color[i] = (nightBoost ? WARM_NIGHT[i] : WARM_DAY[i]) * pulse;
      }
    },
    icon(w, step) {
      w.use('enamel', INDIGO, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) {
        crescent(p, -0.15, 0, 0.2, SILVER, 8);
        star8(p, 0.14, -0.1, 0.12, GOLD);
        sunEmblem(p, 0.16, 0.16, 0.14, AMBER);
      } else if (step === 1) {
        p.fill([[-0.24, 0.16], [0.22, 0.16], [0.3, 0.02], [-0.18, 0.02]], GOLD);
        p.circle(-0.02, 0.04, 0.14, GOLD, 12);
        p.circle(0.18, -0.14, 0.1, SMOKE, 10);
        p.circle(0.06, -0.24, 0.08, SMOKE, 10);
      } else if (step === 2) {
        p.fill([[-0.28, -0.18], [0.28, -0.18], [0.28, 0.18], [-0.28, 0.18]], CRIMSON);
        p.rise(1);
        star8(p, 0, 0, 0.13, GOLD);
      } else {
        p.circle(0, 0.04, 0.24, CREAM, 16);
        p.rise(1);
        p.line(-0.08, -0.16, 0.06, 0.02, 0.045, AMBER);
        p.line(0.06, 0.02, -0.04, 0.18, 0.045, AMBER);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const flight = view.riding('carpet') ? 2 : view.age('carpet') < 2.5 ? 1 : 0;
      return flight + 4 * (+view.on('rock') + 2 * (+view.on('egg')) + 4 * view.step + (view.since < 2.4 ? 32 : 0) + (view.told > 0.9 ? 64 : 0) + (wantedTower(view) + 1) * 128);
    },
  };
}
