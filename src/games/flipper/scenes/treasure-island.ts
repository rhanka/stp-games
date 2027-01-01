/**
 * Treasure Island: a chart on a beach at sunset, and a ship that carries the ball. A port of docs/design/pinball/pictures/treasure-island.mjs; the
 * places and the numbers are those of section 10.1 of docs/PINBALL.md.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { lensFor } from '../../../gl3d/stage';
import { soup } from '../../../gl3d/surfaces';
import type { Mesh } from '../../../gl3d/shapes';
import type { Vec3 } from '../../../gl3d/types';
import { model, plainWalls } from '../cabinet';
import {
  across, arcOf, between, blend, type Cut, cutOf, dice, dim, field, hex, lerp, LIP, Painter, palm, type Pen, plankRamp, RAD, rocks, sideAt, times, TURN, VEILS,
} from '../kit';
import { arch, left, since, smooth, squash, tilt } from '../motion';
import { curve, LANE, type World } from '../physics';
import { BALL, ROD, steelSeed, WIRE } from '../steel3d';
import type { Place } from '../tables/types';
import type { Scenery, TableView } from './types';

/** The sun is low on the left, behind the sails. */
const SUNSET: Mood = {
  key: { direction: [-0.6, 0.58, -0.55], color: [2.5, 1.62, 0.86], soft: 0.1 }, shadow: 1,
  sky: [0.36, 0.41, 0.66], bounce: [0.34, 0.25, 0.16],
  rim: { direction: [0.6, 0.42, -0.68], color: [0.55, 0.42, 0.62] },
  window: { direction: [-0.42, 0.6, -0.68], outer: 0.9, inner: 0.99, color: [2.6, 1.7, 0.95] },
  occlusion: { radius: 0.55, strength: 0.85 }, exposure: 1.02, saturation: 1.08, vignette: 0.26, shine: 0,
  backdrop: { top: [0.028, 0.069, 0.296], middle: [0.694, 0.191, 0.323], bottom: [1, 0.693, 0.352], horizon: 0.2 },
};

/** The dark theme: the sun has gone, and the lanterns light the chest, the shoulders and the edge of the ball. */
const EVENING: Mood = {
  ...SUNSET, key: { direction: [-0.6, 0.58, -0.55], color: [0.95, 0.85, 1.15], soft: 0.1 }, sky: [0.38, 0.44, 0.78], bounce: [0.26, 0.2, 0.2],
  rim: { direction: [-0.7, 0.35, -0.5], color: [2.6, 1.4, 0.5] }, exposure: 0.66, vignette: 0.5,
};

const ROPE = hex('e6d3a4');
const BRASS = hex('dba94e');
const STONE = hex('9c8a74');
const PLANK = hex('9a6236');
const INK = hex('5a3418');
const RED = hex('b0281e');
const GOLD = hex('f7c840');
const colors = {
  body: 'varnish', quiet: hex('a07a55'),
  wood: hex('4a2b1e'), brass: BRASS, shoulder: hex('6b3f28'), wall: hex('6b3f28'), sling: hex('1f5560'), rope: hex('f0e2bd'),
  flipper: hex('b52f24'), band: hex('f3e6cc'), apron: hex('6b3f28'),
} as const;

/** The sea bends down with the distance: so it has an end, and the sky begins there. It comes down to the beach too. */
const SEA = (z: number) => 0.52 - 0.075 * Math.max(0, -z - 1) ** 2 - 0.68 * smooth((z - 1.8) / 2.4);
const HILL = { x: 1.9, z: 4.4 } as const;
const CROSS: Place = [-0.4, 10.9];
const ROSE: Place = [-0.4, 16.4];
/** Where the ship lies; the ball lands on the tray that hangs on her side. */
const SHIP = { x: -1.55, y: SEA(-2.1) - 0.02, z: -2.1 } as const;
const TRAY = 1.8 - SHIP.y;
/** The end of the gangplank that rises when she leaves. */
const HINGE = 1.9;

// ---------------------------------------------------------------------------------------------------------------- sky, sea, beach

const PITCH = 52 * RAD;
const LENS = lensFor(0.66, 22, PITCH);
/** Where the sky stands, and how high in the picture `t` is there: 0 at the horizon, 1 at the top of a phone of 360 x 640. */
const FAR = -14;
const picture = (y: number, z: number) => (y * Math.cos(PITCH) - (z - 11) * Math.sin(PITCH)) / (1 - LENS * ((z - 11) * Math.cos(PITCH) + y * Math.sin(PITCH)));
const HORIZON = picture(SEA(-4.2), -4.2);
const skyAt = (t: number) => {
  const up = HORIZON + t * 4.74;
  const back = FAR - 11;
  return (up * (1 - LENS * back * Math.cos(PITCH)) + back * Math.sin(PITCH)) / (Math.cos(PITCH) + up * LENS * Math.sin(PITCH));
};
const SUN = { x: -6.7, y: skyAt(0.085) } as const;
/** The clouds of the evening: place, height in the picture, half-sizes, strength. */
const CLOUDS = [
  [4.4, 0.4, 4.1, 0.06, 0.6], [7, 0.45, 2.2, 0.085, 0.55], [1.7, 0.35, 2.6, 0.042, 0.4], [-9, 0.55, 3.9, 0.068, 0.4], [-3.9, 0.72, 3.6, 0.05, 0.3], [10.3, 0.7, 3.1, 0.068, 0.35],
  [-9, 1.2, 4.6, 0.07, 0.16], [5, 1.5, 5, 0.06, 0.13], [-19, 0.42, 5, 0.07, 0.45], [20, 0.5, 6, 0.08, 0.45], [-31, 0.7, 7, 0.09, 0.35], [35, 0.62, 7, 0.08, 0.35],
] as const;

/** Bands that give their own light, on an upright sheet. */
function sky(w: Pen) {
  const steps = [[0, 'ffd9a0'], [0.18, 'f6a86f'], [0.45, 'd9809a'], [0.8, '5b6bb8'], [1.3, '2f4a94'], [3, '1b2f6e']].map(([t, c]) => [t, hex(c as string)] as [number, Color]);
  const p = new Painter(w.cut);
  const bands = w.cut ? 64 : 200;
  const rows = times(bands + 1, (i) => (i / bands) ** 1.4 * 3.2 - 0.02);
  for (let i = 0; i < bands; i++) {
    const t = (rows[i] + rows[i + 1]) / 2;
    const at = Math.max(0, steps.findLastIndex(([from]) => from <= t));
    const [[from, a], [to, b]] = [steps[at], steps[Math.min(steps.length - 1, at + 1)]];
    const [low, high] = [-skyAt(rows[i]), -skyAt(rows[i + 1]) - 0.02];
    p.fill([[-70, low], [70, low], [70, high], [-70, high]], blend(a, b, to > from ? smooth((t - from) / (to - from)) : 0));
  }
  w.at(0, 0, FAR, () => (w.cut > 1 ? p.draw(w, 'matte', 0.0002, 0, true) : p.draw(w, 'matte', 0.0002, 0.72)), 0, Math.PI / 2);
  w.use('matte', 'ffe2b4', 0, w.cut > 1 ? 3 : 1.1);
  w.at(SUN.x, SUN.y, FAR + 1, () => w.scaled(0.84, 1.3, 0.01, () => w.lump(0, 0, 0, 1, 1, 32, 0)));
}

/** All of them in one mesh, on an upright sheet: thin veils on each other, more of them in the middle. Fewer and thicker ones on a weak device. */
const clouds = (cut: Cut) => {
  const sides = [32, 20, 14][cut];
  const points: number[] = [];
  const indices: number[] = [];
  for (const [x, t, wide, tall, strength] of CLOUDS) {
    const [y, high] = [skyAt(t), skyAt(t + tall) - skyAt(t)];
    const veils = Math.max(1, Math.round((strength * 16) / THICK[cut]));
    for (let k = 0; k < veils; k++) {
      const size = Math.sqrt(1 - ((k + 0.5) / veils) ** 1.4);
      const first = points.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = (i * TURN) / sides;
        const along = x + Math.cos(a) * wide * size;
        points.push(along, y + Math.sin(a) * high * size + 0.24 * high * Math.sin(along * 1.7 + x), 0);
        if (i > 1) indices.push(first, first + i - 1, first + i);
      }
    }
  }
  // Without the lights, they take the light of a floor, as the sky does.
  return soup(points, points.map((_, i) => (i % 3 === (cut > 1 ? 1 : 2) ? 1 : 0)), indices);
};

const THICK = [1, 2, 4] as const;
/** Made once for every round, when the first one shows them. */
const CLOUD: Mesh[] = [];

function sea(w: Pen) {
  const height = (x: number, z: number) => SEA(z) + 0.05 * Math.sin(x * 1.7 + z * 2.3) + 0.035 * Math.sin(x * 3.1 - z * 1.9 + 1);
  const [near, far] = [hex('1f8f96'), hex('2a5f9c')];
  const rows = between(4.5, -7, [26, 16, 10][w.cut]);
  for (let j = 0; j + 2 < rows.length; j += 2) {
    w.use('water', blend(near, far, Math.min(1, Math.max(0, (-rows[j + 1] - 0.5) / 4))), 1);
    const wide = across([50, 24, 14][w.cut]);
    const some = rows.slice(j, j + 3);
    // With large squares, those that the frame cuts are drawn back to it.
    w.mesh(w.cut ? field(wide, some, height, (x, z) => Math.hypot(x, z - 5) > 4.6, (x, z) => {
      const k = Math.max(1, 5.3 / Math.hypot(x, z - 5));
      return [x * k, 5 + (z - 5) * k];
    }) : field(wide, some, height, (x, z) => Math.hypot(x, z - 5) > 5.42));
  }
  // Crests.
  const chance = dice(4);
  w.use('matte', hex('f2f7ee'));
  if (!w.cut) for (let i = 0; i < 110; i++) {
    const [x, z] = [chance(-17, 17), chance(-4.6, 3.6)];
    if (Math.hypot(x, z - 5) > 5.85) w.box(x, height(x, z) + 0.012, z, chance(0.15, 0.55), 0.02, 0.045, 0.009);
  }
  const foam = arcOf([0, 5], 5.72, 12, 168, w.few(64)).map(([x, z], i): Vec3 => [x, SEA(z) + 0.05 + 0.02 * Math.sin(i * 1.3), z]);
  w.tube(foam, (t) => 0.05 + 0.025 * Math.sin(t * 60), 5);
}

function beach(w: Pen) {
  const height = (x: number, z: number) => -0.12 + 0.05 * Math.sin(x * 1.1 + z * 0.7) + 0.04 * Math.sin(z * 1.9 - x) - 0.65 * Math.max(0, (4.3 - z) / 1.6);
  const outside = (x: number, z: number) => w.cut > 0 || Math.abs(x) > 5 || z < 5 || z > 21.8; // large squares go on under the floor
  w.use('earth', hex('b98f5a'), 2);
  const wide = across([40, 20, 12][w.cut]);
  w.mesh(field(wide, between(4.3, 2.5, 4), height, outside));
  w.use('earth', hex('ecca8e'), 2);
  w.mesh(field(wide, between(32, 4.3, [42, 24, 14][w.cut]), height, outside));
  w.use('matte', hex('fbfaf0'));
  for (const s of [-1, 1]) w.tube(w.thin(times(60, (i): Vec3 => [s * (5.6 + i * 0.26), 0, 4.05 + 0.18 * Math.sin(i * 0.9 + s) + 0.02 * i])), (t) => 0.06 + 0.02 * Math.sin(t * 40), 5);
}

/** What stands outside the frame. */
function around(w: Pen) {
  const chance = dice(31);
  for (let i = 0; i < 70; i++) {
    const z = chance(5.2, 16);
    w.use('stone', blend(hex('d9b98a'), hex('9c8f86'), chance()), i);
    w.at((chance() < 0.5 ? -1 : 1) * chance(5.85, 10), -0.08, z, () => w.scaled(1.2, 0.6, 1, () => w.lump(0, 0, 0, chance(0.03, 0.1), i, 6, 0.1)));
  }
  // What a crew leaves there: starfish, crates, a coil of rope, a small boat.
  for (const [x, z, turn, size, color] of [[-6.55, 10.4, 0.4, 0.34, 'e8663c'], [6.9, 9.8, 1.1, 0.26, 'f0954a']] as const) {
    w.use('leaf', color, 2);
    w.at(x, -0.03, z, () => w.slab(times(10, (i): Place => [Math.cos(i * Math.PI / 5) * size * (i % 2 ? 0.42 : 1), Math.sin(i * Math.PI / 5) * size * (i % 2 ? 0.42 : 1)]), 0, 0.09, 0.035), turn);
  }
  for (const [x, y, z, turn, s] of [[7.35, 0, 6.6, 0.3, 1.1], [8.5, 0, 6.9, -0.2, 0.9], [7.45, 1, 6.55, -0.25, 0.75]] as const) w.at(x, y - 0.1 + s / 2, z, () => {
    w.use('wood', hex('b0793f'), x);
    w.box(0, 0, 0, s * 0.94, s * 0.94, s * 0.94, 0.02);
    w.use('wood', hex('8a5a30'), z);
    for (const u of [-0.45 * s, 0.45 * s]) for (const v of [-0.45 * s, 0.45 * s]) {
      w.box(u, 0, v, s * 0.13, s, s * 0.13, 0.015);
      w.box(0, u, v, s, s * 0.13, s * 0.13, 0.015);
      w.box(u, v, 0, s * 0.13, s * 0.13, s, 0.015);
    }
  }, turn);
  w.use('fur', ROPE, 4);
  w.tube(times(80, (i): Vec3 => [6.75 + Math.cos(i * 0.42) * (0.46 - (i % 40) * 0.004), i * 0.0042, 8.1 + Math.sin(i * 0.42) * (0.46 - (i % 40) * 0.004)]), 0.055, 6);
  w.at(-7.35, 0.12, 7, () => {
    const board = (s: number, t: number): Vec3 =>
      [s * 1.7, 0.42 * (1 - Math.sin(Math.PI * t)) + 0.22 * s * s - 0.1, -Math.cos(Math.PI * t) * 0.62 * Math.max(0, 1 - Math.abs(s) ** 2.4) ** 0.6];
    for (let k = 0; k < 8; k++) {
      w.use('wood', dim(hex(k === 0 || k === 7 ? 'b03a2a' : 'd9c49a'), 0.9 + 0.08 * (k % 2)), k * 3);
      w.sheet((u, v) => board(2 * u - 1, (k + v) / 8), 16, 1);
    }
    w.use('wood', hex('8a5a34'), 3);
    for (const x of [-0.6, 0.35]) w.box(x, 0.28, 0, 0.28, 0.05, 1.02, 0.01);
  }, 1.15, 0.22);
}

// ---------------------------------------------------------------------------------------------------------------- floor

const SEA_INK = hex('74aaa4');
const LAND = hex('e6c98f');
/** The blue of the chart, on paper. */
const WASH = hex('86b0a3');

/** The chart: an island, the way to the cross, the monsters of the margins. */
function chart(p: Painter) {
  const soft = (color: Color, ink: Color, share: number) => blend(color, ink, share);
  const coast = (grow: number) => {
    const shift = [4.139, 4.636, 1.319, 3.739];
    return times(90, (i): Place => {
      const a = (i * TURN) / 90;
      const d = 1 + 0.16 * (Math.sin(a * 2 + shift[0]) * 0.6 + Math.sin(a * 3 + shift[1]) * 0.5 + Math.sin(a * 5 + shift[2]) * 0.35 + Math.sin(a * 9 + shift[3]) * 0.18);
      return [-0.4 + Math.cos(a) * (3.75 + grow * 0.16) * d, 8.6 + Math.sin(a) * (5.9 + grow * 0.17) * d];
    });
  };
  const inside = (places: Place[]) => places.map(([x, z]): Place => [Math.max(-4.96, Math.min(4.96, x)), z]);
  const least = p.cut > 1;
  p.fill([...arcOf([0, 5], 5, 180, 0, 44), [5, 21.4], [-5, 21.4]], WASH, [0, 8]);
  // Lines of the winds, from the rose.
  const wind = soft(WASH, INK, 0.2);
  for (let i = 0; i < 16; i++) {
    const [x, z] = [Math.cos((i * TURN) / 16), Math.sin((i * TURN) / 16)];
    const far = Math.min(x ? ((x > 0 ? 4.95 : -4.95) - ROSE[0]) / x : 99, z > 0.01 ? (21.3 - ROSE[1]) / z : 99, 12);
    p.line(ROSE[0], ROSE[1], ROSE[0] + x * far, ROSE[1] + z * far, 0.022, wind);
  }
  for (let i = 5; i > 0; i--) p.fill(inside(coast(i)), soft(WASH, LAND, 0.1 + (5 - i) * 0.09), CROSS);
  const line = soft(LAND, SEA_INK, 0.45);
  // The land needs more room than one layer above the shore: its long triangles would mix with those under it.
  if (least) p.rise(3);
  else for (let k = 3; k > 0; k--) p.path(inside(coast(k * 1.1)), 0.035, soft(line, INK, 0.5 - k * 0.1), true, [7 - k, 2 + k]);
  p.fill(coast(0), LAND, CROSS);
  p.path(coast(0), 0.075, soft(LAND, INK, 0.75), true);
  // Waves.
  const chance = dice(12);
  const wave = soft(WASH, INK, 0.42);
  for (let i = 0; i < (least ? 0 : 60); i++) {
    const [x, z] = [chance(-4.6, 4.1), chance(2, 21)];
    if (Math.hypot((x + 0.4) / 4.6, (z - 8.6) / 7) < 1.05 || Math.hypot(x + 0.4, z - 16.4) < 1.5) continue;
    p.path(times(7, (k): Place => [x + k * 0.07, z - Math.abs(Math.sin(k * 1.05)) * 0.07]), 0.028, wave);
  }
  const [hill, tree] = [hex('cfa868'), hex('8c9650')];
  for (const [x, z, s] of [[-1.9, 12.7, 0.75], [-1.35, 12.95, 0.6], [1.35, 12.2, 0.7], [1, 9, 0.55], [-2.35, 10.3, 0.5]] as const) {
    const top = ([[-0.5, 0], [-0.16, -0.62], [0, -0.74], [0.2, -0.5], [0.5, 0]] as const).map(([a, b]): Place => [x + a * s, z + b * s]);
    p.fill(top, hill, [x, z - 0.2 * s]);
    p.path(top, 0.045, INK);
    for (let i = 0; i < 4; i++) p.line(x + (0.05 + i * 0.09) * s, z - (0.55 - i * 0.12) * s, x + (0.12 + i * 0.09) * s, z - 0.06 * s, 0.025, INK);
  }
  for (const [x, z] of [[-0.9, 8.1], [-0.55, 8.35], [-0.95, 8.55], [0.35, 8], [1.9, 11.2], [2.2, 11.45], [-1.7, 9.4], [0.9, 13.2], [0.55, 13.45], [-0.7, 13.6]]) {
    p.line(x, z, x, z - 0.24, 0.04, INK);
    p.circle(x, z - 0.33, 0.14, tree, 12);
  }
  for (let i = 0; i + 4 < WAY.length; i += 8) p.line(WAY[i][0], WAY[i][2], WAY[i + 4][0], WAY[i + 4][2], 0.09, RED);
  for (const s of [-0.36, 0.36]) p.line(CROSS[0] - 0.36, CROSS[1] - s, CROSS[0] + 0.36, CROSS[1] + s, 0.15, RED);
  // The graduated edge of a chart.
  const paper = hex('f0dfb8');
  for (const edge of [arcOf([0, 5], 4.9, 180, 0, 30), ...[-4.9, 4.07].map((x) => times(33, (i): Place => [x, 21.2 - i * 0.506]))]) {
    p.path(edge, 0.13, INK);
    p.path(edge, 0.13, paper, false, [1, 1]);
  }
  for (const [x, z, s] of [[-4, 15.6, 0.62], [2.95, 13.3, 0.55]]) {
    p.fill([[x - 0.5 * s, z], [x + 0.5 * s, z], [x + 0.34 * s, z + 0.2 * s], [x - 0.36 * s, z + 0.2 * s]], INK);
    for (const [dx, h] of [[-0.18, 0.62], [0.14, 0.72]]) p.fill([[x + dx * s, z - h * s], [x + (dx + 0.3) * s, z - 0.34 * s], [x + dx * s, z - 0.1 * s]], paper);
  }
  // A whale, a sea serpent.
  const whale = hex('3f7074');
  p.fill(times(30, (i): Place => [2.6 + Math.cos((i * TURN) / 30) * 0.62, 19.35 + Math.sin((i * TURN) / 30) * 0.24 - 0.1 * Math.cos((i * TURN) / 30)]), whale);
  p.fill([[1.95, 19.2], [1.6, 18.95], [1.62, 19.25], [1.5, 19.5], [1.9, 19.4]], whale, [1.75, 19.28]);
  for (let k = 0; k < 3; k++) p.path(arcOf([-4 + k * 0.62, 19.4], 0.28, 0, 180, 12), 0.1, hex('4f7f6c'));
}
/** The red dashes, from the chest to the cross. */
const WAY = curve([[-4.3, 0, 12.4], [-3, 0, 12.6], [-2.2, 0, 11.3], [-1.2, 0, 11.9], [-0.55, 0, 11.35]], 0.05);

/** The rose of the winds, around its own middle: it turns once when the fort is taken. */
function rose(p: Painter) {
  p.circle(0, 0, 1.12, hex('ead2a0'), 40);
  for (const [radius, width] of [[1.12, 0.05], [0.98, 0.024]]) p.path(arcOf([0, 0], radius, 0, 351, 39), width, INK, true);
  for (const [far, near, color, turn, count] of [[1, 0.24, 'b98a3c', TURN / 16, 8], [1.36, 0.36, '8c2f22', 0, 4], [1.05, 0.3, '2f5a5c', TURN / 8, 4]] as const) {
    const dark = hex(color);
    const light = blend(dark, hex('f6e7c4'), 0.62);
    for (const s of [-1, 1]) for (let i = 0; i < count; i++) {
      const a = turn + (i * TURN) / count;
      const b = a + (s * Math.PI) / count;
      p.fill([[0, 0], [Math.cos(b) * near, Math.sin(b) * near], [Math.cos(a) * far, Math.sin(a) * far]], s < 0 ? dark : light);
    }
  }
  p.circle(0, 0, 0.16, hex('e8c25a'), 16);
}

// ---------------------------------------------------------------------------------------------------------------- island

/** Behind the ball that lies in its hole. */
const CAVE = { x: 1.72, z: HILL.z + 0.9 } as const;
/** Of a ball on its rods, from the middle of the way: out, then up. The two rods that carry it, then the two that keep it in. */
const RODS = [[0.2, 0], [0.43, 0.44]] as const;
/** The turn around the palms, by the points of the way: half of the hoops there. */
const HILL_TURN = [12, 60] as const;
/** Half of a hoop, from the upper rod to under the lower ones. */
const HOOP = [[0.47, 0.44], [0.44, 0.17], [0.28, -0.04], [0, -0.09]] as const;
/**
 * The ramp of wire of a real table: four round rods of steel, the hoops that hold them, and posts under these hoops, which every level has, each with its foot. It
 * is a mirror as the ball is. It ends where the way takes the shape of a fall, and a ball on the floor passes under the last hoop.
 */
function wireRamp(w: Pen, path: readonly Vec3[], posts: readonly number[]) {
  const points = curve(path, 0.24).filter(([, y]) => y > LIP);
  const at = (i: number, side: number, up: number): Vec3 => {
    const [nx, nz] = sideAt(points, i);
    // The rods open at their end, where the ball leaves them.
    const out = side * (1 + 0.45 * Math.max(0, (i - points.length + 6) / 5) ** 2);
    return [points[i][0] + nx * out, points[i][1] + up, points[i][2] + nz * out];
  };
  w.use('steel', BALL, steelSeed('ile-au-tresor') & WIRE);
  // At every level a rod keeps the places of the hoops, and those of the bends: a long chord there would cross the ball.
  // The schooner's tray supports the ball until it meets the first hoop.
  let last = 4;
  const kept = points.map((_, i) => i).filter((i) => {
    if (i < 4) return false;
    const [[ax, az], [bx, bz]] = [sideAt(points, last), sideAt(points, i + 1 < points.length ? i + 1 : i)];
    const keep = !w.cut || i % 4 === 1 || i === 4 || i === points.length - 1 || ax * bx + az * bz < 0.97;
    if (keep) last = i;
    return keep;
  });
  for (const [out, up] of RODS) for (const side of [-1, 1]) {
    // Inside a bend tighter than the ramp is wide a rod would fold over itself: the places too near to the ball go, and the corner that is left is made round.
    const clear = Math.hypot(out, up - 0.36) - 0.004;
    let line = kept.map((i) => at(i, side * out, up)).filter((a) => points.every((b) => Math.hypot(a[0] - b[0], a[1] - b[1] - 0.36, a[2] - b[2]) > clear));
    for (let round = 0; round < 3; round++) line = line.map((b, i) => {
      const [a, c] = [line[i - 1] ?? b, line[i + 1] ?? b];
      const [p, q] = [[b[0] - a[0], b[2] - a[2]], [c[0] - b[0], c[2] - b[2]]];
      return p[0] * q[0] + p[1] * q[1] < 0.8 * Math.hypot(...p) * Math.hypot(...q) ? [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3) as unknown as Vec3 : b;
    });
    w.tube(line, ROD, 8);
  }
  const hoop = [...HOOP, ...HOOP.slice(0, -1).reverse().map(([out, up]) => [-out, up] as const)];
  for (let i = 5; i < points.length; i += w.cut > 1 || (i > HILL_TURN[0] && i < HILL_TURN[1]) ? 8 : 4) w.tube(hoop.map(([out, up]) => at(i, out, up)), 0.038, 6);
  for (const i of posts) {
    const [x, y, z] = at(i, 0, -0.09);
    // Beside the wall of the lane, which starts at LANE_TOP, it leans on it, so that the lane stays free.
    const [foot, low] = Math.abs(LANE - x) < 1.2 ? [LANE, 0.55] : [x, 0];
    if (foot !== x) w.rod([x, y, z], [foot, y, z], 0.06, 8);
    w.lathe(foot, low, z, [[0, y - low + 0.06], [0.07, y - low + 0.04], [0.07, 0.1], [0.1, 0.08], [low ? 0.11 : 0.17, 0.05], [low ? 0.11 : 0.17, 0]].reverse() as [number, number][], 12);
  }
}

/** Spy-glass Hill: rock, grass, palms, and the mouth of the cave. Its top is narrow: the wire goes all around it, and the ball touches no leaf. */
function hill(w: Pen) {
  const { x, z } = HILL;
  const chance = dice(8);
  for (const [y, wide, high, lift, radius, seed, sides, amount, material, color] of [
    [0, 1.27, 1.1, 0.2, 0.98, 22, 22, 0.1, 'stone', 'a3907a'], [0.75, 0.84, 1, 0.3, 0.92, 33, 18, 0.14, 'stone', '94866f'], [1.75, 0.45, 0.42, 0.35, 0.8, 44, 18, 0.16, 'leaf', '7f9c3c'],
  ] as const) {
    w.use(material, color, seed);
    // The lowest rock covers the wall behind it, and ends before the ball that lies in the cave.
    w.at(x, y, z - (y ? 0 : 0.12), () => w.scaled(wide, high, y ? wide : 1.16, () => w.lump(0, lift, 0, radius, seed, sides, amount)));
  }
  for (let i = 0; i < w.few(26); i++) {
    const [a, d] = [chance(0, TURN), chance(0.6, 1.1)];
    w.use('leaf', blend(hex('6f8f35'), hex('9db84a'), chance()), i);
    w.at(x + Math.cos(a) * d, d > 0.95 ? chance(0.35, 0.8) : chance(0.95, 1.3), z + Math.sin(a) * d, () => w.scaled(1, 0.6, 1, () => w.lump(0, 0, 0, chance(0.08, 0.2), i + 60, 8, 0.3)));
  }
  palm(w, chance, x - 0.15, 2, z - 0.1, 1.6, 0.28, 0.6, 1);
  palm(w, chance, x + 0.32, 1.95, z + 0.05, 1.25, 0.3, -1.1, 0.9);
  palm(w, chance, x - 0.2, 2, z, 1.4, 0.05, 2.7, 0.6);
  w.use('matte', '120a08');
  w.at(CAVE.x, 0.02, CAVE.z + 0.02, () => w.scaled(0.66, 1.06, 0.2, () => w.lump(0, 0, 0, 1, 1, 18, 0)));
  for (let i = 0; i <= 8; i++) {
    const a = (i * Math.PI) / 8;
    w.use('stone', dim(hex('b09c84'), chance(0.85, 1.15)), i * 3);
    w.at(CAVE.x + Math.cos(a) * 0.7, 0.06 + Math.sin(a) * 1.02, CAVE.z + 0.1 + 0.28 * Math.min(0, Math.cos(a)), () => w.scaled(0.42, 0.36, 0.36, () => w.lump(0, 0, 0, 0.58, i + 9, 10, 0.2)), i);
  }
}
/** A bed of coins: the ball that falls in the hole of the cave lies in it. */
function gold(w: Pen) {
  const chance = dice(3);
  for (let i = 0; i < w.few(48); i++) {
    const [a, d] = [chance(0, TURN), Math.sqrt(chance()) * 0.56];
    w.use('brass', i % 7 ? GOLD : hex('e9eef2'), i);
    w.at(Math.cos(a) * d, chance(0.02, 0.05), Math.sin(a) * d * 0.7, () => coin(w), 0, chance(-0.4, 0.4), chance(-0.4, 0.4));
  }
}
const coin = (w: Pen) => w.lathe(0, -0.014, 0, [[0, 0], [0.085, 0], [0.085, 0.028], [0, 0.028]], 9);

function pier(w: Pen, from: number, to: number) {
  const chance = dice(from);
  const places = arcOf([0, 5], 4, from, to, 18);
  places.forEach(([x, z], i) => {
    if (i % 2) return;
    w.use('varnish', dim(hex('7a4b2a'), chance(0.85, 1.15)), i);
    w.lathe(x, 0, z, [[0.085, 0], [0.085, 0.46], [0.06, 0.48], [0, 0.48]], 10);
    w.use('fur', ROPE, 1);
    w.lathe(x, 0.385, z, [[0.085, 0], [0.105, 0.02], [0.105, 0.05], [0.085, 0.07]], 10);
  });
  for (const y of [0.2, 0.42]) {
    w.use('varnish', '8a5a34', y * 9);
    w.tube(w.thin(places).map(([x, z]) => [x, y, z]), 0.05);
  }
}

// ---------------------------------------------------------------------------------------------------------------- things that move

const LONG = 4.7;
const BEAM = 1.35;
const FORE = 0.21 * LONG;
const MAIN = -0.13 * LONG;
const SPAR = hex('b07a45');
/** Schooner, bow to the right. Water line at y = 0. */
function hull(w: Pen) {
  const beam = (s: number) => (BEAM / 2) * (s < 0 ? 1 - 0.24 * s * s : Math.max(0, 1 - s ** 2.3) ** 0.72);
  const sheer = (s: number) => 0.86 + (s > 0 ? 0.42 * s * s + 0.08 * s : 0.22 * s * s);
  const along = (s: number, t: number) => (s * LONG) / 2 + (s > 0.8 ? (s - 0.8) * 2.2 * (t - 0.55) : 0) + (s < -0.85 ? (-0.85 - s) * -0.9 * (t - 0.4) : 0);
  const side = (s: number, t: number, way: number): Vec3 =>
    [along(s, t), -0.18 + t * (sheer(s) + 0.18), way * beam(s) * (0.7 + 0.3 * Math.sin((Math.min(1, t * 1.25) * Math.PI) / 2) - 0.05 * Math.max(0, t - 0.7))];
  const deck = (s: number) => sheer(s) - 0.17;
  for (const way of [-1, 1]) {
    for (const [from, to, color] of [[0, 0.24, '7a2a22'], [0.24, 0.62, '3b2418'], [0.62, 0.7, 'e6b450'], [0.7, 0.88, '23525c'], [0.88, 1, '3b2418']] as const) {
      w.use(from === 0.62 ? 'brass' : 'varnish', color, 3);
      w.sheet((u, v) => side(2 * u - 1, lerp(from, to, way > 0 ? v : 1 - v), way), 18, to - from > 0.3 ? 2 : 1);
    }
    w.use('varnish', '8a5a34', 2);
    w.tube(w.thin(times(19, (i) => side(-1 + i / 9, 1.015, way)), 8), 0.042, 5);
  }
  w.use('varnish', '3b2418', 9);
  w.sheet((u, v) => side(-1, v, 1 - 2 * u), 2, 3);
  for (let i = 0; i < 18; i++) {
    w.use('wood', dim(hex('c79a63'), 0.92 + 0.1 * (i % 2)), i * 0.37);
    w.sheet((u, v) => {
      const s = -1 + (i + u) / 9;
      return [along(s, 0.85), deck(s), (1 - 2 * v) * beam(s) * 0.93];
    }, 1, 1);
  }
  // Cabin, hatch, guns; then the tray of the ball.
  const stern = -0.36 * LONG;
  w.use('varnish', '6b3f28', 6);
  w.box(stern, deck(-0.72) + 0.17, 0, 0.72, 0.34, BEAM * 0.62, 0.04);
  w.use('wood', 'b98a55', 7);
  w.box(stern, deck(-0.72) + 0.36, 0, 0.8, 0.05, BEAM * 0.7, 0.02);
  w.use('matte', 'ffc766', 0, 1.5);
  for (const x of [-0.2, 0.05, 0.28]) w.box(stern + x - 0.02, deck(-0.72) + 0.19, BEAM * 0.312, 0.13, 0.13, 0.02, 0.005);
  w.use('wood', 'a4713f', 3);
  w.box(LONG * 0.02, deck(0) + 0.05, 0, 0.5, 0.1, 0.5, 0.02);
  const [x, z] = [-1.05, 0.6];
  w.use('wood', 'c08a52', 5);
  for (let i = -2; i <= 2; i++) w.box(x + i * 0.19, TRAY - 0.035, z - 0.06, 0.175, 0.07, 0.86, 0.012);
  w.use('varnish', '6b3f28', 4);
  for (const s of [-1, 1]) {
    w.box(x + s * 0.5, TRAY + 0.03, z - 0.06, 0.06, 0.16, 0.9, 0.015);
    w.cylinder(x + s * 0.4, (TRAY + 0.7) / 2, z - 0.3, 0.05, TRAY - 0.75);
    w.rod([x + s * 0.4, 0.55, z - 0.02], [x + s * 0.4, TRAY - 0.07, z + 0.3], 0.04);
  }
  // Masts and ropes.
  w.use('varnish', SPAR, 4);
  for (const [at, high] of [[MAIN, 4.35], [FORE, 4]]) w.tube([[at, 0.4, 0], [at - 0.05, high * 0.6, 0], [at - 0.12, high, 0]], (t) => 0.062 - 0.03 * t, 8);
  const bow: Vec3 = [LONG * 0.45 + 1.25, sheer(1) + 0.42, 0];
  w.rod([LONG * 0.45, sheer(0.9) + 0.02, 0], bow, 0.045);
  w.use('fur', '6a5236', 1);
  for (const [a, b] of [[[MAIN - 0.12, 4.3, 0], [FORE - 0.12, 3.95, 0]], [[FORE - 0.12, 3.95, 0], bow], [[MAIN - 0.12, 4.3, 0], [-LONG * 0.48, 1.05, 0]]] as [Vec3, Vec3][]) w.rod(a, b, 0.014, 4);
  for (const [at, high] of [[MAIN, 3.5], [FORE, 3.3]]) for (const dx of [-0.28, 0, 0.28]) w.rod([at - 0.09, high, 0], [at + dx, sheer(0), -BEAM * 0.47], 0.012, 4);
  w.use('matte', 'ffd080', 0, 2);
  w.lump(-LONG * 0.5 + 0.02, 1.3, 0, 0.09, 1, 8, 0);
}
/** They fill in the wind: their belly is along z. */
function sails(w: Pen) {
  for (const [at, boom, gaff, low, high, seed] of [[MAIN, 1.55, 1, 1.28, 2.85, 1], [FORE, 1.35, 0.9, 1.3, 2.7, 2]]) {
    const at2 = (u: number, v: number): Vec3 => [
      lerp(lerp(at - 0.08, at - boom, u), lerp(at - 0.12, at - 0.1 - gaff, u), v), lerp(low + 0.05 * u, high + 0.52 * u, v),
      0.2 * Math.sin(Math.PI * Math.min(1, u * 1.05)) * Math.sin(Math.PI * (0.12 + 0.8 * v)),
    ];
    w.use('varnish', SPAR, seed);
    w.rod([at + 0.02, low - 0.03, 0], [at - boom - 0.1, low + 0.02, 0], 0.034);
    w.rod([at, high - 0.02, 0], [at - 0.18 - gaff, high + 0.55, 0], 0.03);
    w.use('sail', 'f4e6c4', seed);
    w.sheet(at2, 9, 7);
    w.use('fur', 'c9b48a', 2);
    if (!w.cut) for (const v of [0.33, 0.62]) w.tube(times(8, (i) => {
      const [x, y, z] = at2(i / 7, v);
      return [x, y, z + 0.02];
    }), 0.014, 4);
  }
  for (const [x0, y0, x1, y1, x2, y2] of [[FORE + 0.12, 1.35, LONG * 0.45 + 0.65, 1.42, FORE - 0.06, 3.55], [FORE + 0.62, 1.42, LONG * 0.45 + 1.2, 1.55, FORE - 0.02, 3.86]]) {
    w.use('sail', 'f7ebcf', x0);
    w.sheet((u, v) => [lerp(lerp(x0, x1, u), x2, v), lerp(lerp(y0, y1, u), y2, v), 0.2 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.02))], 7, 7);
  }
}
const pennant = (w: Pen, color: string, long: number) => {
  w.use('cloth', color, 1);
  w.sheet((u, v) => [-u * long, -v * 0.2 * (1 - u * 0.75) - 0.05 * u, 0.07 * Math.sin(u * 7)], 9, 2);
};

function barrel(w: Pen) {
  const wide = (v: number) => 0.5 + 0.12 * Math.sin(Math.PI * (0.06 + 0.88 * v));
  const chance = dice(8);
  for (let i = 0; i < 14; i++) {
    w.use('varnish', dim(hex('b9793a'), chance(0.72, 1.14)), i * 1.3);
    const [from, to] = [(i * TURN) / 14, ((i + 0.94) * TURN) / 14];
    w.sheet((u, v) => {
      const a = lerp(to, from, u);
      return [Math.cos(a) * wide(v), 0.96 * v, Math.sin(a) * wide(v)];
    }, 1, 4);
  }
  w.use('varnish', '6b3f1f', 2);
  w.lathe(0, 0, 0, [[0.49, 0], [0.49, 0.9], [0.515, 0.96], [0.45, 0.97], [0.43, 0.88], [0, 0.88]], 18);
  w.use('steel', '6a5a52', 1);
  for (const v of [0.13, 0.33, 0.69, 0.87]) w.lathe(0, 0.96 * v - 0.028, 0, [[wide(v) - 0.02, 0], [wide(v) + 0.018, 0], [wide(v) + 0.018, 0.056], [wide(v) - 0.02, 0.056]], 18);
  for (let i = 0; i < 9; i++) {
    const [a, d] = [i * 2.4, i ? 0.1 + 0.27 * Math.sqrt(i / 9) : 0];
    w.use('enamel', i % 4 === 2 ? 'b9c23c' : 'c93a2c', i);
    w.lump(Math.cos(a) * d, 0.95 + chance(0, 0.04) + (i ? 0 : 0.09), Math.sin(a) * d, 0.125, i, 9, 0.02);
  }
}

/** Three posts and two ropes, their foot at the origin. */
function stake(w: Pen) {
  for (let k = 0; k < 3; k++) {
    const high = 0.95 + 0.08 * (k % 2);
    w.use('turned', dim(hex('9a6a3c'), 0.88 + 0.12 * k), k * 5);
    w.lathe((k - 1) * 0.215, 0, 0, [[0.095, 0], [0.105, 0.3], [0.1, high - 0.2], [0.012, high]], 9);
  }
  w.use('fur', ROPE, 2);
  for (const y of [0.3, 0.62]) w.rod([-0.34, y, 0.1], [0.34, y, 0.1], 0.035);
}

const CHEST = { wide: 1.42, deep: 0.74 } as const;
function chest(w: Pen) {
  const { wide, deep } = CHEST;
  w.use('varnish', '8a4a26', 2);
  w.box(0, 0.3, 0, wide, 0.6, deep, 0.03);
  w.use('brass', 'e0b060', 1);
  for (const x of [-wide / 2 + 0.12, 0, wide / 2 - 0.12]) w.box(x, 0.3, 0.005, 0.09, 0.61, deep + 0.02, 0.01);
  w.use('matte', '3a1d10', 1);
  w.box(0, 0.6, 0, wide - 0.14, 0.02, deep - 0.14, 0.005);
  for (let i = 0; i < 16; i++) {
    w.use('brass', 'f2c14e', i);
    w.at(-0.55 + ((i * 0.377) % 1.1), 0.62 + 0.02 * (i % 3), -0.22 + ((i * 0.23) % 0.44), () => coin(w), 0, (i % 5) * 0.2 - 0.4);
  }
}
/** A barrel cut flat, its hinge at the origin. */
function lid(w: Pen) {
  const { wide, deep } = CHEST;
  const half = (radius: number, from: number, to: number) => w.sheet((u, v) => [lerp(from, to, v), 0.75 * radius * Math.sin(u * TURN), deep / 2 + radius * Math.cos(u * TURN)], 20, 1);
  w.use('varnish', dim(hex('8a4a26'), 1.12), 6);
  half(deep / 2, wide / 2, -wide / 2);
  for (const s of [-1, 1]) w.sheet((u, v) => [s * wide / 2, 0.75 * (deep / 2) * Math.sin(u * Math.PI) * (2 * v - 1), deep / 2 + (deep / 2) * Math.cos(u * Math.PI)], 12, 1);
  w.use('brass', 'e0b060', 1);
  for (const x of [-wide / 2 + 0.12, 0, wide / 2 - 0.12]) half(deep / 2 + 0.012, x + 0.045, x - 0.045);
}
function lock(w: Pen) {
  w.use('brass', 'e0b060', 2);
  w.box(0, 0, 0, 0.15, 0.17, 0.06, 0.02);
  w.tube(times(7, (i): Vec3 => [0.05 * Math.cos((i * Math.PI) / 6), 0.08 + 0.06 * Math.sin((i * Math.PI) / 6), 0]), 0.014, 5);
}
function scroll(w: Pen) {
  w.use('matte', 'f0dcae', 1);
  for (const s of [-1, 1]) w.at(0, s * 0.21, 0, () => w.lathe(0, -0.45, 0, [[0, 0], [0.05, 0], [0.05, 0.9], [0, 0.9]], 10), 0, 0, Math.PI / 2);
  w.box(0, 0, -0.03, 0.84, 0.42, 0.012, 0);
  w.use('matte', RED, 1);
  for (const s of [-1, 1]) w.at(0.12, 0.02, -0.02, () => w.box(0, 0, 0, 0.2, 0.045, 0.012, 0), 0, 0, (s * Math.PI) / 4);
}

/** The helm hangs over the left lane on its axle, high enough for the ball to roll under its handles. */
const HELM = 1.24;
function helm(w: Pen) {
  w.use('varnish', '8a4a26', 3);
  w.at(0, 0, 0, () => w.lathe(0, -0.04, 0, [[0.29, 0], [0.36, 0], [0.36, 0.08], [0.29, 0.08], [0.29, 0]], 20), 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) w.rod([0, 0, 0], [Math.cos((i * TURN) / 8) * 0.47, Math.sin((i * TURN) / 8) * 0.47, 0], 0.03);
  w.use('brass', BRASS, 1);
  w.lump(0, 0, 0, 0.085, 1, 10, 0);
}

function goat(w: Pen) {
  const fur = hex('efe6d6');
  w.use('fur', fur, 1);
  for (const x of [-0.2, 0.2]) for (const z of [-0.1, 0.1]) w.cylinder(x, 0.13, z, 0.045, 0.3);
  w.at(0, 0.42, 0, () => w.scaled(1.45, 1, 1, () => w.lump(0, 0, 0, 0.23, 3, 14, 0.05)));
  w.at(-0.36, 0.62, 0.02, () => w.scaled(1.25, 0.85, 0.85, () => w.lump(0, 0, 0, 0.145, 1, 14, 0)), 0, 0, 0.5);
  w.at(-0.5, 0.545, 0.02, () => w.scaled(1.1, 0.8, 0.8, () => w.lump(0, 0, 0, 0.09, 1, 10, 0)));
  // Ears.
  for (const s of [-1, 1]) w.at(-0.3, 0.68, 0.02 + s * 0.14, () => w.scaled(0.5, 0.35, 1, () => w.lump(0, 0, 0, 0.09, 2, 8, 0)), 0, s * 0.4);
  w.use('fur', dim(fur, 0.8), 2);
  w.at(-0.52, 0.42, 0.02, () => w.cone(0, 0, 0, 0.045, 0.18), 0, 0, 0.2 + Math.PI);
  w.use('turned', '5a4632', 2);
  for (const s of [-1, 1]) w.tube([[-0.31, 0.72, 0.02 + s * 0.05], [-0.24, 0.86, 0.02 + s * 0.09], [-0.1, 0.9, 0.02 + s * 0.13], [0, 0.82, 0.02 + s * 0.15]], (t) => 0.042 - 0.03 * t, 7);
  w.use('ceramic', '201510', 1);
  for (const s of [-1, 1]) w.lump(-0.43, 0.67, 0.02 + s * 0.1, 0.028, 1, 6, 0);
  w.use('fur', fur, 4);
  w.at(0.34, 0.55, 0, () => w.cone(0, 0.06, 0, 0.05, 0.16), 0, 0, -0.7);
  w.use('fur', RED, 1);
  w.at(-0.26, 0.5, 0.01, () => w.lathe(0, 0, 0, [[0.15, 0], [0.175, 0.03], [0.15, 0.06], [0.14, 0.03], [0.15, 0]], 14), 0, 0, 0.7);
}

function parrot(w: Pen) {
  const [green, red, blue] = [hex('2f9e4f'), hex('d8402c'), hex('2f6fd0')];
  w.at(0, 0.32, 0, () => {
    w.use('fur', green, 2);
    w.scaled(0.82, 1.3, 0.8, () => w.lump(0, 0, 0, 0.16, 1, 12, 0));
    w.use('fur', red, 1);
    w.lump(0, 0.25, 0.03, 0.115, 1, 12, 0);
    w.use('ceramic', 'f2c14e', 1);
    w.at(0, 0.225, 0.14, () => w.cone(0, 0.03, 0, 0.045, 0.12), 0, 2.2);
    for (const s of [-1, 1]) {
      w.use('fur', 'fbf0dc', 1);
      w.lump(s * 0.06, 0.26, 0.09, 0.045, 1, 7, 0);
      w.use('ceramic', '17120f', 1);
      w.lump(s * 0.072, 0.265, 0.125, 0.017, 1, 6, 0);
      w.use('fur', blue, 3);
      w.at(s * 0.135, 0, -0.03, () => w.scaled(0.32, 1.25, 0.72, () => w.lump(0, 0, 0, 0.16, 1, 9, 0)), 0, 0, s * 0.22);
    }
    w.use('fur', red, 4);
    w.at(0, -0.3, -0.12, () => w.box(0, 0, 0, 0.11, 0.34, 0.03, 0.012), 0, 0.35);
  }, 0, -0.22);
}
const gull = (w: Pen) => {
  w.use('matte', 'fdf6e8', 0, 0.2);
  for (const s of [-1, 1]) w.sheet((u, v) => [s * u * 0.42, 0.16 * Math.sin(u * 2.4), (s * (v - 0.5)) * 0.2 * (1 - u * 0.8) + u * 0.08], 5, 1);
  w.scaled(1, 0.8, 2.6, () => w.lump(0, 0, 0, 0.06, 1, 8, 0));
};

// ---------------------------------------------------------------------------------------------------------------- the scene

const PINK = THICK.map((k): Color => [1, 0.85, 0.77, 0.085 * k]);
const GLOW: Color = [1, 0.62, 0.28, 0.55];
const HAZE: Color = [1, 0.6, 0.3, 0.32];
const FLAME: Color = [1, 0.72, 0.36, 0.7];
const LANTERNS = [-4.6, 3.82] as const;
const STORM: Vec3 = [3, 1.65, 0.6];
/** Of the cave: its strength grows. */
const GATE: [number, number, number, number] = [0.66, 0.56, 0.04, 0];
const LIGHT: Color = [1, 0.72, 0.3, 1];
const SAND: Color = [0.93, 0.8, 0.55, 0.6];
const FOAM: Color = [0.85, 0.95, 0.95, 0.5];

export function treasureIsland(world: World): Scenery {
  const { byId } = world;
  const path = curve(byId.plank.def.path!, 0.3);
  const hinge = path.findIndex(([, , z]) => z < HINGE);
  const [flat, flap] = [path.slice(0, hinge + 1), path.slice(hinge)];
  const [hx, hy, hz] = flap[0];
  const stakes = ['stake1', 'stake2', 'stake3', 'stake4'].map((id) => {
    const [a, b] = byId[id].def.p!;
    return { id, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  });
  const barrels = ['barrel1', 'barrel2', 'barrel3'].map((id, i) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], turn: i * 1.7 }));
  const [ca, cb] = byId.chest.def.p!;
  const box = { x: (ca[0] + cb[0]) / 2, z: (ca[1] + cb[1]) / 2, turn: Math.atan2(Math.abs(ca[1] - cb[1]), ca[0] - cb[0]) };
  /** Its light grows when the ball has crossed the sea. */
  const cave = { at: [CAVE.x, 0.7, 5.95] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 0.75 };

  /** The storm lantern beside the chest, in the evening. */
  const storm = { at: [-3.7, 1.4, 13.5] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 1.9 };

  const show = {
    hull: model('hull', hull), sails: model('sails', sails), flap: model('flap', (w) => plankRamp(w, flap.map(([x, y, z]) => [x - hx, y - hy, z - hz]), 1.12, PLANK, ROPE, 9)),
    red: model('red flag', (w) => pennant(w, 'c0392b', 0.95)), yellow: model('yellow flag', (w) => pennant(w, 'e6b450', 0.7)),
    barrel: model('barrel', barrel), stake: model('stake', stake), chest: model('chest', chest), lid: model('lid', lid), lock: model('lock', lock),
    scroll: model('scroll', scroll), helm: model('helm', helm), goat: model('goat', goat), parrot: model('parrot', parrot), gull: model('gull', gull),
    gold: model('gold', gold),
    ember: model('ember', (w) => {
      w.use('matte', 'c85a08');
      w.scaled(0.5, 0.32, 0.12, () => w.lump(0, 0, 0, 1, 1, 14, 0));
    }),
    rose: model('rose', (w) => {
      const p = new Painter(w.cut);
      rose(p);
      p.draw(w, 'satin', 0.0003);
    }),
    pit: model('pit', (w) => {
      w.use('matte', '2a170c');
      w.lathe(0, 0, 0, [[0.5, 0], [0, 0.001]], 28);
      w.use('brass', GOLD, 1);
      w.at(0.08, 0.02, 0.1, () => coin(w));
    }),
    mound: model('mound', (w) => {
      w.use('earth', 'c99a5c', 3);
      w.lathe(0, 0, 0, [[0.66, -0.02], [0.58, 0.05], [0.5, 0]], 28);
    }),
  };
  /** How far the ship is on her way, from 0 to 1. */
  const sailed = (view: TableView) => {
    const ball = view.riding('crossing');
    return ball ? ball.s / ball.rail!.len : smooth(1 - view.age('crossing') / 4);
  };

  return {
    mood: SUNSET, moodAt: (view) => (view.dark ? EVENING : SUNSET), lamps: [cave, storm], trail: hex('ffa63a'), colors,
    open: ['wire'],
    parts: ['helm', 'plank', 'crossing', 'wire', 'stake1', 'stake2', 'stake3', 'stake4', 'cave', 'barrel1', 'barrel2', 'barrel3', 'pit', 'chest', 'goat'],
    floor: chart,
    still(w, room = true) {
      if (room) {
        sky(w);
        sea(w);
        beach(w);
      } else {
        // Display shelf beneath the ship where the sea would be.
        w.use('varnish', colors.wood);
        w.box(SHIP.x, -0.14, -1.13, 4.7, 0.78, 2.8, 0.07);
      }
      pier(w, 120, 178);
      pier(w, 32, 58);
      rocks(w, [[-3.72, 5.95], [-3.72, 6.8], [-3.72, 7.5], [-3.64, 8.1]], STONE, 0.55, 0.8, 8);
      rocks(w, [[0.62, 5.3], [3, 4.88]], STONE, 0.35, 0.45, 5);
      plainWalls(w, { ...world, table: { ...world.table, arcs: [] } }, { colors });
      plankRamp(w, flat, 1.12, PLANK, ROPE, 5, 1.5);
      curve(byId.plank.def.path!, 0.9).forEach(([x, y, z], i, all) => {
        if (z > -0.8 || i === all.length - 1) return; // a ball rolls under the high part, and boards close the low one
        for (const s of [-1, 1]) {
          w.use('varnish', '5a3a24', i + s);
          w.cylinder(x + s * 0.44, y / 2 - 0.05, z, 0.07, y);
        }
      });
      hill(w);
      wireRamp(w, byId.wire.def.path!, [5, 69, 77, 85]);
      w.use('stone', '9c8a74', 3);
      // The rock of the goat, flat on its top, between the soft wall, its target and the lane.
      w.slab([[3.5, 11.76], [3.7, 11.46], [4.1, 11.42], [4.13, 12.2], [4, 12.37], [3.67, 12.25], [3.48, 12]], 0.1, 0.2, 0.05);
      w.slab([[3.56, 11.78], [3.74, 11.53], [4.06, 11.5], [4.09, 12.14], [3.97, 12.3], [3.7, 12.2], [3.55, 12]], 0.26, 0.14, 0.03);
      w.use('brass', BRASS, 1);
      w.rod([-4.97, HELM, 6.4], [-4.03, HELM, 6.4], 0.026);
      w.use('varnish', '6b3f28', 1);
      w.cylinder(3.2, 0.45, 7.3, 0.065, 0.2);
    },
    around,
    far: {
      state: () => 0,
      draw(r, view) {
        // The lanterns. Their glow ends before the ways of the ball.
        if (view.dark) for (const x of LANTERNS) r.halo(x, 0.72, 14.1, 0.9, FLAME);
        // The clouds, then the light of the sun.
        r.push();
        r.material('matte');
        r.glow(0.7);
        const cut = cutOf(r.level);
        r.mesh((CLOUD[cut] ??= clouds(cut)), 0, 0, FAR + 0.6, PINK[cut]);
        r.pop();
        r.halo(SUN.x, SUN.y, FAR + 1.1, 9, GLOW);
        r.halo(SUN.x, SUN.y, FAR + 1.1, 26, HAZE);
      },
    },
    draw(r, view) {
      const { time } = view;
      const cut = cutOf(r.level);

      // The ship: her deck stays under the ball.
      const ball = view.riding('crossing');
      const way = sailed(view);
      const weight = ball ? smooth(Math.min(ball.wait, 3 - ball.wait) / 0.3) : 0;
      r.push();
      r.translate(SHIP.x + 4.3 * way, SHIP.y + (ball ? 0 : 0.025 * Math.sin(time * 1.1)), SHIP.z + (ball ? ball.z + 1.5 : 0));
      r.rotateX(0.02 + (ball ? 0 : 0.012 * Math.sin(time * 0.9)) + 0.035 * weight);
      show.hull(r);
      r.push();
      r.translate(MAIN - 0.12, 4.38, 0);
      r.rotateY(0.18 * Math.sin(time * 2.6));
      r.scale(1 + smooth(view.told / 0.8)); // it flies wide at the end of the story
      show.red(r);
      r.pop();
      r.push();
      r.translate(FORE - 0.12, 4.03, 0);
      r.rotateY(0.2 * Math.sin(time * 2.9 + 1));
      show.yellow(r);
      r.pop();
      const told = view.told;
      r.scale(1, 1, 1 + 0.7 * weight);
      r.translate(0, 0.38, 0);
      show.sails(r);
      r.pop();
      if (weight > 0) for (let i = 0; i < 3; i++) r.halo(SHIP.x + 4.3 * way + 2.1 - i * 0.5, 0.5, SHIP.z + 0.65, 1.2 + i * 0.5, FOAM);
      r.push();
      r.translate(hx, hy, hz);
      r.rotateX(20 * RAD * (ball ? smooth((ball.wait - 0.9) / 0.3) : way));
      show.flap(r);
      r.pop();

      for (let i = 0; i < barrels.length; i++) {
        const { id, x, z, turn } = barrels[i];
        const age = view.age(id);
        const size = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - size / 2, size, 1.5 - size / 2);
        r.rotateY(turn);
        r.glow(0.3 * left(age, 0.16));
        show.barrel(r);
        r.pop();
      }
      for (let i = 0; i < stakes.length; i++) {
        const { id, x, z, turn } = stakes[i];
        const lying = 1 - view.up(id);
        r.push();
        r.translate(x, -0.06 * lying, z); // half in the sand once it lies there: a ball rolls over it
        r.rotateY(turn);
        r.rotateX(-90 * RAD * lying);
        show.stake(r);
        r.pop();
      }

      // The chest: a lock falls at each shot, then it opens on a map.
      const open = since(view, 0);
      const closed = view.step === 0 && told < 0 ? Math.min(3, view.left('chest')) : 0;
      const hit = view.age('chest');
      r.push();
      r.translate(box.x, 0, box.z);
      r.rotateY(box.turn);
      r.translate(0.05, 0, -CHEST.deep / 2 - 0.04);
      r.glow(0.25 * left(hit, 0.16));
      show.chest(r);
      r.push();
      r.translate(0, 0.62, -CHEST.deep / 2);
      r.rotateX(-55 * RAD * smooth(open / 0.5) - 6 * RAD * arch(hit / 0.14));
      show.lid(r);
      r.pop();
      for (let i = 0; i < 3; i++) {
        const fallen = i < closed ? 0 : i === closed && open < 0 ? smooth(hit / 0.2) : 1;
        r.push();
        r.translate((i - 1) * 0.29, 0.46 - 0.4 * fallen, CHEST.deep / 2 + 0.03 + 0.06 * fallen);
        r.rotateX(-1.4 * fallen);
        show.lock(r);
        r.pop();
      }
      if (open >= 0) {
        const up = smooth(open / 0.7) - smooth((open - 3.2) / 0.6); // then it rests on the gold
        r.push();
        r.translate(0.05, 0.7 + 0.8 * up, 0.04);
        r.scale(1, Math.max(0.12, smooth((open - 0.5) / 0.6) * up), 1);
        r.rotateX(-0.45);
        show.scroll(r);
        r.pop();
      }
      r.pop();
      // The way of the map lights up, from the chest.
      if (open >= 0 && open < 2.4) for (let i = 0; i < WAY.length; i += 8) {
        const on = left(Math.abs(open - 0.35 - 0.9 * (i / WAY.length)), 0.5);
        if (on > 0) r.halo(WAY[i][0], 0.06, WAY[i][2], 0.9, LIGHT, true);
      }

      // The cave, the gold, the birds.
      const lit = smooth(since(view, 1) / 0.6);
      const glow = 0.25 + 0.75 * lit;
      cave.color[0] = 1.5 * glow;
      cave.color[1] = 0.85 * glow;
      cave.color[2] = 0.28 * glow;
      for (let i = 0; i < 3; i++) storm.color[i] = view.dark && !cut ? STORM[i] : 0;
      r.push();
      r.translate(CAVE.x, 0.02, CAVE.z + 0.17);
      r.glow(0.12 + 0.5 * lit);
      show.ember(r);
      r.pop();
      r.push();
      r.translate(CAVE.x, 0, 5.86 + 0.4 * smooth(told / 0.6));
      r.scale(1 + 0.35 * smooth(told / 0.6), 1, 1 + 0.35 * smooth(told / 0.6));
      show.gold(r);
      r.pop();
      const veil = VEILS[cut];
      GATE[3] = 0.2 * glow * veil.strong;
      r.push();
      r.translate(CAVE.x, 0.5, CAVE.z + 0.24);
      r.rotateX(1.35);
      r.scale(0.64, 1, 0.98);
      r.material('matte');
      r.glow(0.8);
      r.mesh(veil.mesh, 0, 0, 0, GATE);
      r.pop();
      const flight = since(view, 1);
      if (!view.arcade && flight > 0 && flight < 3) for (let i = 0; i < 3; i++) {
        r.push();
        r.translate(HILL.x + (i - 1) * 0.5 + flight * (1.6 - i * 0.9), 2.6 + flight * 1.5, HILL.z - flight * (2 + i * 0.4));
        r.rotateY(-0.5 + i * 0.4);
        r.rotateZ(0.3 * Math.sin(flight * 14 + i));
        show.gull(r);
        r.pop();
      }

      // The rose turns once and points at the cross; the pit under it.
      const found = since(view, 2);
      r.push();
      r.translate(ROSE[0], 0.013, ROSE[1]);
      r.rotateY(TURN * smooth(found / 1.2));
      show.rose(r);
      r.pop();
      if (view.on('pit')) {
        // Sand around the cross, then the hole that was under it.
        r.push();
        r.translate(CROSS[0], 0.025, CROSS[1]);
        show.mound(r);
        if (view.left('pit') === 0) show.pit(r);
        r.pop();
        const dug = view.age('pit');
        if (dug < 0.6) for (let i = 0; i < 8; i++) r.halo(CROSS[0] + Math.cos(i * 0.8) * (0.4 + dug), 0.1 + 2.4 * dug - 4 * dug * dug, CROSS[1] + Math.sin(i * 0.8) * (0.4 + dug), 0.5, SAND);
      }

      r.push();
      r.translate(-4.5, HELM, 6.4);
      r.rotateZ(TURN * view.turns('helm'));
      show.helm(r);
      r.pop();

      // Ben Gunn's goat butts, and jumps at the end. It looks at the player from behind its target, clear of the rods, of the ball and of the lane.
      const butt = tilt(view.age('goat'));
      r.push();
      r.translate(3.87, 0.35 + (told > 0 ? 0.3 * (arch(told / 0.5) + arch((told - 0.6) / 0.5)) : 0), 11.9);
      r.rotateY(1.5);
      r.rotateZ(butt * 1.5);
      r.scale(1.05);
      show.goat(r);
      r.pop();
      r.push();
      r.translate(3.16, 0.42, 7.25);
      r.rotateY(-0.5 + 0.5 * smooth(4 * Math.sin(time * 0.35) - 2.5));
      r.scale(1.25);
      show.parrot(r);
      r.pop();
    },
    icon(w, step) {
      const paper = hex('f3e2b4');
      const gild = hex('e8b84a');
      w.use('enamel', gild, 1);
      if (step === 0) {
        w.box(0, 0.02, 0.08, 0.56, 0.05, 0.28, 0.02);
        w.slab(arcOf([0, -0.1], 0.28, 0, 180, 12), 0.02, 0.05, 0.015);
        w.use('enamel', '7a2a22', 1);
        w.box(0, 0.05, 0.02, 0.1, 0.03, 0.14, 0.01);
      } else if (step === 1) {
        w.slab([[-0.36, 0.14], [0.36, 0.14], [0.24, 0.3], [-0.26, 0.3]], 0.02, 0.05, 0.015);
        w.use('enamel', paper, 1);
        w.slab([[-0.04, -0.36], [-0.04, 0.08], [-0.32, 0.08]], 0.02, 0.04, 0.01);
        w.slab([[0.04, -0.3], [0.04, 0.08], [0.32, 0.08]], 0.02, 0.04, 0.01);
      } else if (step === 2) {
        for (const x of [-0.27, -0.09, 0.09, 0.27]) w.slab([[x - 0.07, 0.3], [x - 0.07, -0.16], [x, -0.32], [x + 0.07, -0.16], [x + 0.07, 0.3]], 0.02, 0.05, 0.015);
        w.use('enamel', paper, 1);
        w.box(0, 0.05, 0.06, 0.7, 0.03, 0.06, 0.01);
      } else {
        w.use('enamel', 'd8402c', 1);
        for (const s of [-1, 1]) w.at(0, 0.03, 0, () => w.box(0, 0, 0, 0.7, 0.05, 0.15, 0.015), (s * Math.PI) / 4);
      }
    },
    settled(view) {
      let state = Math.round(4 * sailed(view));
      for (let i = 0; i < stakes.length; i++) if (view.on(stakes[i].id)) state += 8 << i;
      return state;
    },
  };
}
