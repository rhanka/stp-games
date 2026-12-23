/** Slabs above a flower bed, a wooden block that tips over, and a robin that watches. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Shown, View } from '../../tiles/game';
import { type Board, DX, DY } from '../../tiles/rules';
import { type Block, blockOf, type Garden } from './rules';
import { C, drawFlat, drawGround, ease, hash, slabOf } from './view2d';

const QUARTER = Math.PI / 2;
/** Height of the earth under the slabs. */
const EARTH = -0.42;

let looks: { theme: Theme; look: SceneLook } | null = null;
function lookFor(theme: Theme) {
  if (looks?.theme === theme) return looks.look;
  const { dark } = theme;
  looks = {
    theme,
    look: {
      background: dark ? C.grassNight : C.grassLight,
      light: dark ? [0.5, 0.85, 0.3] : [-0.55, 0.8, 0.4],
      stage: { min: [-6, -1, -6.5], max: [6, 2.4, 6.5] },
      ...(dark && { lamp: { at: [-3.2, 1.8, -3.4], color: [2.2, 1.6, 0.7], reach: 4.5 } as const }),
      fog: { near: 10, far: 32 },
      whole: true,
    },
  };
  return looks.look;
}

function drawFlower3d(r3: Renderer3D, x: number, y: number, z: number, size: number, color: Color, turn = 0) {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateY(turn);
  r3.scale(size);
  r3.material('leaf');
  r3.cylinder(0, 0.22, 0, 0.035, 0.44, C.leaf);
  r3.translate(0, 0.46, 0);
  r3.rotateX(0.35);
  r3.material('cloth');
  for (let i = 0; i < 5; i++) r3.sphere(Math.sin(i * 1.257) * 0.15, 0, Math.cos(i * 1.257) * 0.15, 0.105, color);
  r3.sphere(0, 0.05, 0, 0.09, C.heart);
  r3.pop();
}

export function gardenView(board: Board, rules: Garden): View {
  const { width, height, tiles } = board;
  const [halfX, halfZ] = [width / 2, height / 2];
  const x3 = (cell: number) => (cell % width) + 0.5 - halfX;
  const z3 = (cell: number) => Math.floor(cell / width) + 0.5 - halfZ;

  /** Flowers in each hole: a large garden has enough with one. */
  const beds = Array.from(tiles).filter((tile) => tile === '_').length > 12 ? 1 : 2;

  /** Upright around the origin, its foot at 0. */
  function drawBody(r3: Renderer3D) {
    r3.material('wood', 3);
    r3.box(0, 0.98, 0, 0.88, 1.5, 0.88, C.wood, 0.05);
    r3.box(0, 0.98, 0, 0.9, 0.05, 0.9, C.woodDark, 0.01);
    r3.material('enamel');
    for (const y of [0.16, 1.8]) r3.box(0, y, 0, 0.92, 0.3, 0.92, C.end, 0.07);
    for (const y of [0.012, 1.952]) r3.cylinder(0, y, 0, 0.24, 0.02, C.dot);
  }
  function drawBlock(r3: Renderer3D, { cell, pose }: Block, s: Shown, angle: number, sink: number) {
    const [long, deep] = [pose === 'h' ? 2 : 1, pose === 'v' ? 2 : 1];
    const [x, z] = [x3(cell) + (long - 1) / 2, z3(cell) + (deep - 1) / 2];
    r3.push();
    if (angle > 0) {
      // Around the edge that stays on the ground.
      const [px, pz] = [x + (DX[s.dir] * long) / 2, z + (DY[s.dir] * deep) / 2];
      r3.translate(px, 0, pz);
      if (DX[s.dir]) r3.rotateZ(-DX[s.dir] * angle);
      else r3.rotateX(DY[s.dir] * angle);
      r3.translate(-px, 0, -pz);
    }
    r3.translate(x, -sink * 2.05, z);
    if (pose === 'h') {
      r3.translate(0.98, 0.46, 0);
      r3.rotateZ(QUARTER);
    } else if (pose === 'v') {
      r3.translate(0, 0.46, -0.98);
      r3.rotateX(QUARTER);
    }
    drawBody(r3);
    r3.pop();
  }

  function drawRobin(r3: Renderer3D, s: Shown, look: number) {
    const still = r3.reducedMotion;
    const hop = s.joy >= 0 && !still ? Math.abs(Math.sin(s.joy * 12)) * 0.22 : 0;
    r3.push();
    r3.translate(halfX + 0.16, 0.02 + hop, -halfZ - 0.16);
    r3.rotateY(look);
    r3.scale(1.25);
    r3.material('cloth');
    r3.push();
    r3.translate(0, 0.2, 0);
    r3.scale(1, 0.95, 1.15);
    r3.sphere(0, 0, 0, 0.17, C.bird);
    r3.sphere(0, -0.01, 0.055, 0.14, C.breast);
    r3.pop();
    r3.sphere(0, 0.4, 0.06, 0.125, C.bird);
    r3.sphere(0, 0.375, 0.1, 0.105, C.breast);
    r3.box(0, 0.22, -0.26, 0.1, 0.03, 0.2, C.bird, 0.01);
    r3.material('ceramic');
    for (const side of [-1, 1]) r3.sphere(side * 0.075, 0.435, 0.15, 0.02, C.eye);
    r3.push();
    r3.translate(0, 0.39, 0.22);
    r3.rotateX(QUARTER);
    r3.cone(0, 0, 0, 0.03, 0.09, C.beak);
    r3.pop();
    r3.pop();
  }

  return {
    rim: 0.32,
    high: 1.1,
    draw3d(r3, s, begin) {
      begin(lookFor(r3.theme));
      const still = r3.reducedMotion;
      const { dark } = r3.theme;
      const t = still ? 1 : ease(s.t);
      const [from, to] = [blockOf(s.from), blockOf(s.to)];
      r3.material('leaf');
      r3.box(0, -1, 0, 70, 0.2, 70, dark ? C.grassNight : C.grassLight, 0);
      for (let i = 0; i < 10; i++) {
        const [side, far] = [i % 2 ? 1 : -1, 0.7 + hash(i) * 1.6];
        drawFlower3d(r3, side * (halfX + far), -0.9, (hash(i + 30) - 0.5) * (height + 3), 1, C.petal[i % 4], i);
      }
      // The planter, with its earth and its leaves.
      r3.material('wood', 2);
      for (const side of [-1, 1]) {
        r3.box(0, -0.5, side * (halfZ + 0.2), width + 0.64, 0.92, 0.24, C.planter, 0.03);
        r3.box(side * (halfX + 0.2), -0.5, 0, 0.24, 0.92, height + 0.64, C.planter, 0.03);
      }
      r3.material('leaf');
      r3.box(0, EARTH - 0.1, 0, width + 0.2, 0.2, height + 0.2, dark ? C.blade : C.leaf, 0);

      for (let cell = 0; cell < tiles.length; cell++) {
        const [x, z, tile] = [x3(cell), z3(cell), tiles[cell]];
        if (tile === '_') {
          for (let i = 0; i < beds; i++) {
            const n = cell * 3 + i;
            if (hash(n + 21) < 0.62) drawFlower3d(r3, x + (hash(n) - 0.5) * 0.6, EARTH, z + (hash(n + 50) - 0.5) * 0.6, 0.62 + 0.25 * hash(n + 9), C.petal[n % 4], n);
          }
          continue;
        }
        if (tile === 'o' || tile === 'O') {
          const isOpen = (turned: boolean) => (rules.isOpen(cell, turned) ? 1 : 0);
          const open = isOpen(from.turned) + (isOpen(to.turned) - isOpen(from.turned)) * t;
          r3.material('steel');
          for (const side of [-0.44, 0.44]) for (const foot of [-0.44, 0.44]) r3.cylinder(x + side, -0.22, z + foot, 0.05, 0.44, C.hinge);
          r3.material('enamel');
          r3.push();
          r3.translate(x - 0.44, -0.06, z);
          r3.rotateZ(-(1 - open) * 1.45);
          for (let i = 0; i < 4; i++) r3.box(0.44, 0, (i - 1.5) * 0.225, 0.88, 0.09, 0.2, C.red, 0.02);
          r3.pop();
          continue;
        }
        r3.material('stone', cell % 9);
        r3.box(x, -0.26, z, 0.4, 0.34, 0.4, C.stem, 0.04);
        if (tile === 'x') {
          // Four sides around a hole: the block goes down between them.
          r3.material('enamel');
          for (const side of [-1, 1]) {
            r3.box(x + side * 0.46, -0.05, z, 0.07, 0.14, 0.99, C.pot, 0.02);
            r3.box(x, -0.05, z + side * 0.46, 0.99, 0.14, 0.07, C.pot, 0.02);
          }
          r3.material('matte');
          r3.box(x, -0.09, z, 0.88, 0.03, 0.88, C.soil, 0);
          r3.box(x, -0.07, z, 0.6, 0.02, 0.6, C.hole, 0);
          r3.halo(x, 0.03, z, 1.5, [1, 0.8, 0.3, dark ? 0.35 : 0.22], true);
          continue;
        }
        const isClay = tile === '~';
        r3.material(isClay ? 'matte' : 'stone', cell % 7);
        r3.box(x, -0.08, z, 0.94, 0.16, 0.94, isClay ? C.clay : slabOf(cell), 0.03);
        if (isClay) {
          for (const [dx, dz, turn, long] of [[-0.18, -0.24, 0.8, 0.4], [-0.1, 0.1, -0.9, 0.42], [0.2, -0.1, 0.25, 0.42], [0.06, 0.33, 0.7, 0.3]]) {
            r3.push();
            r3.translate(x + dx, 0.002, z + dz);
            r3.rotateY(turn);
            r3.box(0, 0, 0, 0.035, 0.008, long, C.crack, 0);
            r3.pop();
          }
        }
        if (tile === 's') {
          const isDown = rules.under(t > 0.6 ? s.to : s.from).includes(cell);
          r3.material('steel');
          r3.cylinder(x, 0.005, z, 0.34, 0.03, C.hinge);
          r3.material('enamel');
          r3.cylinder(x, isDown ? 0.01 : 0.05, z, 0.27, isDown ? 0.03 : 0.1, isDown ? C.redDark : C.red);
        }
      }

      const sink = s.joy < 0 ? 0 : still ? 1 : ease(Math.min(1, s.joy * 2));
      if (sink < 1) drawBlock(r3, t < 1 ? from : to, s, t < 1 ? t * QUARTER : 0, sink);
      else {
        // It was a seed: a sunflower comes out.
        const grow = still ? 1 : Math.min(1, s.joy * 2 - 1);
        drawFlower3d(r3, x3(to.cell), -0.1, z3(to.cell), 0.3 + 2.3 * ease(grow), C.petal[0], 0.2);
      }
      if (s.joy < 0) for (const cell of rules.under(t > 0.5 ? s.to : s.from)) r3.shadow(x3(cell), 0.02, z3(cell), 1.1, 1.1);
      const robin = Math.atan2(x3(to.cell) - halfX, z3(to.cell) + halfZ + 0.3);
      drawRobin(r3, s, robin + (still ? 0 : 0.25 * Math.sin(s.time * 0.7)));

      // Two butterflies by day, fireflies in the evening.
      for (let i = 0; i < (still ? 0 : dark ? 5 : 2); i++) {
        const [a, b] = [s.time * (0.35 + 0.1 * i) + i * 2.4, s.time * (0.5 + 0.07 * i) + i];
        const [x, y, z] = [Math.sin(a) * (halfX + 0.5), 0.9 + 0.35 * Math.sin(b * 2), Math.cos(b) * (halfZ + 0.2)];
        if (dark) r3.halo(x, y * 0.6, z, 0.4, [1, 0.9, 0.4, 0.6 + 0.3 * Math.sin(b * 5)]);
        else {
          const flap = 0.5 + 0.6 * Math.abs(Math.sin(s.time * 9 + i));
          r3.push();
          r3.translate(x, y, z);
          r3.rotateY(a * 2);
          r3.material('cloth');
          for (const side of [-1, 1]) {
            r3.push();
            r3.rotateZ(side * flap);
            r3.box(side * 0.09, 0, 0, 0.16, 0.012, 0.15, C.petal[i + 1], 0.005);
            r3.pop();
          }
          r3.box(0, 0, 0, 0.025, 0.025, 0.15, mix(C.heart, C.eye, 0.5), 0.01);
          r3.pop();
        }
      }
    },
    ground2d: drawGround,
    draw2d: (r, s, grid) => drawFlat(r, s, grid, board, rules),
  };
}
