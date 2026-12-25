import { hex, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { lathe } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { Board } from '../../grids/layout';
import { drawSolidMarks, solidFrame } from '../../grids/marks';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Solid } from '../../grids/solid';
import { sides } from '../../lines/flow';
import { clay, damp, foam, hollow, lawn, leaf, lip, petals, pollen, pool, soil, stone, timber } from './view';
import { flower, type Patch, quarter, reach, type Water } from './water';

const seed = lathe([[0, 0], [0.78, 0.14], [1, 0.45], [0.8, 0.8], [0, 1]], 8);
const blade = lathe([[0, 0], [0.35, 0.14], [1, 0.68], [0.82, 0.9], [0, 1]], 8);
const moss = hex(0xa7c94b);
const bark = hex(0xbb7944);
const slate = hex(0x68646a);

function pebble(r: Renderer3D, x: number, y: number, z: number, a: number, b: number, c: number, color: Color) {
  r.push();
  r.translate(x, y, z);
  r.scale(a, b, c);
  r.mesh(seed, 0, 0, 0, color);
  r.pop();
}

/** Five cupped petals tip away from the stalk, revealing a heart of pollen. */
function bloom(r: Renderer3D, at: number, open: number) {
  r.material('leaf', at);
  r.cylinder(0, 0.014, 0, 0.035, 0.18, leaf);
  for (const way of [-1, 1]) pebble(r, way * 0.105, 0.03, 0, 0.115, 0.065, 0.078, moss);
  r.translate(0, 0.065 + open * 0.045, 0);
  r.material('satin');
  r.rotateY(at);
  for (let i = 0; i < 5; i++) {
    r.push();
    r.rotateY(i * Math.PI * 0.4);
    r.translate(0, 0, 0.024);
    r.rotateX(0.22 + open * 1.09);
    r.scale(0.067 + 0.02 * open, 0.15 + open * 0.03, 0.047);
    r.mesh(blade, 0, 0, 0, petals[at % 3]);
    r.pop();
  }
  if (open) pebble(r, 0, 0.012, 0, open * 0.089, open * 0.08, open * 0.089, pollen);
}

/** The open channel lies between two raised clay lips. Local north runs towards negative z. */
function arm(r: Renderer3D, fixed: boolean, incoming: boolean, fill: number, leak: boolean, time: number) {
  r.material(fixed ? 'stone' : 'ceramic');
  r.box(0, -0.055, -0.354, 0.41, 0.137, 0.292, fixed ? stone : clay, 0.012);
  for (const side of [-1, 1]) {
    r.box(side * 0.164, 0.019, -0.354, 0.083, 0.041, 0.292, fixed ? stone : lip, 0);
    r.box(side * 0.177, 0, -0.445, 0.105, 0.092, 0.055, fixed ? slate : clay, 0);
  }
  r.material('matte');
  r.box(0, 0.0165, -0.3125, 0.245, 0.009, 0.375, hollow, 0);
  const length = reach(fill, incoming) / 2;
  if (length > 0.001) {
    const z = incoming ? -0.5 + length / 2 : -length / 2;
    r.material('water');
    r.box(0, 0.026, z, 0.212, 0.012, length, pool, 0);
    r.material('matte');
    // Keep a broad raised dash outside the hub, even during the wave.
    const run = incoming ? Math.min(length, 0.34) : length - 0.16;
    if (run > 0.001) {
      const start = incoming ? -0.5 : -length;
      r.box(0, 0.039, start + run * (0.5 + 0.16 * Math.sin(time * 4)), 0.079, 0.012, run * 0.49, foam, 0);
    }
  }
  if (!leak) return;
  r.material('matte');
  for (const side of [-1, 1]) {
    r.push();
    r.translate(side * 0.137, 0.085, -0.396);
    r.rotateY(-side * 0.84);
    r.box(0, 0, 0, 0.105, 0.046, 0.224, hollow, 0);
    r.box(0, 0.026, 0, 0.052, 0.014, 0.17, foam, 0);
    r.pop();
  }
  pebble(r, 0, 0.057 + 0.02 * Math.sin(time * 5), -0.425, 0.065, 0.106, 0.065, foam);
}

function garden(r: Renderer3D, { halfWidth: w, halfDepth: d }: Board) {
  r.material('grass');
  r.box(0, -0.48, 0, 60, 0.44, 60, lawn, 0);
  r.material('wood');
  solidFrame(r, 0, -0.32, 2 * w, 2 * d, 0.093, bark, 0.3);
  solidFrame(r, 0, -0.2, 2 * w + 0.01, 2 * d + 0.01, 0.04, timber, 0.05);
  for (const sign of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      r.material('stone', i + 6);
      pebble(r, sign * (w + 0.47 + Math.sin(i) * 0.12), -0.3, i * 0.55, 0.29, 0.16, 0.235, i % 2 ? stone : slate);
      r.material('leaf', i + 6);
      const x = sign * (w + 1.2 + Math.cos(i * 3) * 0.21);
      pebble(r, x, -0.33, i * 0.61, 0.48, 0.44 + 0.13 * Math.cos(i), 0.45, i % 2 ? leaf : moss);
    }
    // Twin lanterns behind the bed. A path of stepping stones stays low at the foot.
    const x = sign * (w - 0.37);
    r.material('brass');
    r.cylinder(x, -0.11, -d - 0.7, 0.22, 0.31, timber);
    r.cylinder(x, 0.34, -d - 0.7, 0.24, 0.05, timber);
    r.cone(x, 0.44, -d - 0.7, 0.26, 0.17, clay);
    r.push();
    r.material('enamel');
    r.glow(r.theme.dark ? 0.9 : 0.1);
    r.cylinder(x, 0.17, -d - 0.7, 0.148, 0.29, pollen);
    if (r.theme.dark) r.halo(x, 0.2, -d - 0.7, 1.3, [1, 0.6, 0.19, 0.45]);
    r.pop();
  }
  r.material('stone');
  for (let i = -7; i <= 7; i++) pebble(r, i * 0.57, -0.32, d + 0.65 + 0.09 * Math.sin(i), 0.28, 0.13, 0.31, i % 3 ? stone : slate);
  r.material('leaf');
  for (let i = -9; i <= 9; i++) pebble(r, i * 0.48, -0.4, -d - 1.45, 0.44, 0.74 + 0.24 * Math.cos(i * 2), 0.46, i % 3 ? leaf : moss);
}

export const solid: Solid<Patch> = {
  tallest: 0.32, pitch: 68 * Math.PI / 180, converge: 0.93,
  look: ({ dark }, { halfWidth: w, halfDepth: d }) => ({
    whole: true, mood: dark ? NIGHT : DAYLIGHT,
    stage: { min: [-w - 2, -0.6, -d - 2], max: [w + 2, 1, d + 1] },
    lamps: dark ? [-1, 1].map((s) => ({ at: [s * (w - 0.37), 0.6, -d - 0.5], reach: 1.4, color: [1.2, 0.58, 0.23] })) : [],
  }),
  draw(r, sheet) {
    const water = sheet as Water;
    const { puzzle, values, board, network } = water;
    garden(r, board);
    values.forEach((mask, at) => {
      const x = board.x(at % puzzle.columns), z = board.z(Math.floor(at / puzzle.columns));
      const { angle, time, fill, open } = water.pose(at, r.reducedMotion);
      const fixed = puzzle.fixed[at];
      r.push();
      r.translate(x, 0, z);
      r.material(mask ? 'earth' : 'grass', at);
      r.box(0, -0.225, 0, 0.993, 0.23, 0.993, mask ? mix(soil, damp, fill) : lawn, 0.024);
      if (mask) {
        if (fixed) for (const a of [-0.34, 0.34]) for (const b of [-0.34, 0.34]) {
          r.material('stone', at);
          r.box(a, -0.062, b, 0.19, 0.12, 0.19, stone, 0.012);
          r.material('steel');
          r.box(a, 0.008, b, 0.085, 0.035, 0.085, hollow, 0);
        }
        r.rotateY(-angle);
        r.material(fixed ? 'stone' : 'ceramic');
        r.cylinder(0, -0.049, 0, 0.252, 0.135, fixed ? stone : clay);
        r.cylinder(0, 0.019, 0, 0.145, 0.008, hollow);
        sides.forEach((s, k) => {
          if (!(mask & s)) return;
          r.push();
          r.rotateY(-k * quarter);
          arm(r, fixed, water.inlet[at] === s, fill, !!(network.leaks[at] & s), time + at);
          if (flower(mask) && at !== puzzle.source) {
            r.translate(0, 0, 0.1);
            bloom(r, at, open);
          }
          r.pop();
        });
        if (fill >= 0.5) {
          r.material('water');
          r.cylinder(0, 0.03, 0, 0.156, 0.009, pool);
        }
        if (at === puzzle.source) {
          r.cylinder(0, 0.042, 0, 0.215, 0.018, pool);
          r.material('matte');
          r.glow(0.36);
          for (let i = 0; i < 3; i++) {
            const t = i * 2.1;
            pebble(r, 0.076 * Math.cos(t), 0.05, 0.076 * Math.sin(t), 0.054, 0.124 + 0.045 * Math.sin(time * 5 + t), 0.054, foam);
          }
          if (r.theme.dark) r.halo(0, 0.11, 0, 0.85, [0.5, 0.94, 1, 0.3]);
        }
      }
      r.pop();
    });
    drawSolidMarks(r, water, () => -0.105);
  },
};
