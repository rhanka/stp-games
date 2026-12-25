/** A water garden on a hillside: basins of stone in terraces, water that comes up layer after layer, and the stream that feeds them. */
import { hex, mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Sheet } from '../../grids/game';
import type { Board } from '../../grids/layout';
import { drawSolidMarks } from '../../grids/marks';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Solid } from '../../grids/solid';
import { DRY, type Ponds, WATER } from './rules';
import { drawNumber, LIGHT, MIDDLE, numberAt, PETALS, shineOf, toldOf, wallsOf } from './view';

/** Metres from one terrace to the next. */
const STEP = 0.2;
/** The lawn passes under the back of each bed. */
const LAWN_DOWN = STEP / 2 + 0.03;
const WALL = 0.17;
const LAWN = hex(0x7fa04f);
const BEDS = [hex(0xe0d2b2), hex(0xd8c8a4)];
const STONES = [hex(0x9d968a), hex(0x8c867c), hex(0xaaa296)];
const CAP = hex(0xc4bcae);
/** Of the walls: darker than the beds, so that each basin is seen at once. */
const [FACES, TOP] = [[hex(0x66615c), hex(0x5e5a56), hex(0x6f6a64)], hex(0x827c75)];
const PEBBLES = [hex(0xb5a88c), hex(0x9c917a), hex(0xc9bea4)];
const FALL = mix(MIDDLE, LIGHT, 0.55);
const FOAM = hex(0xf2fbfa);
const TWIG = hex(0x6b4a30);
const TRUNK = hex(0x6d4f38);
const LEAVES = [hex(0x5d8f45), hex(0x79a84c), hex(0x4a7a4a), hex(0x93b657)];
const REED = hex(0x7c4a2c);
const SOIL = hex(0x7a5a3e);
const RED = hex(0xc8412f);
const WOOD = hex(0x9a6b42);
const WHITE = hex(0xf7f3ea);
const DARK = hex(0x2b2f36);
const FLAME: Color = [1, 0.8, 0.42, 0.42];

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const round = once(() => lathe([[0, 0], [0.75, 0.08], [1, 0.42], [0.8, 0.8], [0.42, 0.96], [0, 1]], 10));
const cup = once(() => lathe([[0, 0], [0.35, 0.05], [0.8, 0.5], [1, 1], [0.72, 0.6], [0.3, 0.2], [0, 0.18]], 8));
const pad = once(() => lathe([[0, 0], [1, 0], [0.96, 0.5], [0, 0.4]], 10));

const MORNING = { ...DAYLIGHT, key: { ...DAYLIGHT.key, color: [2.2, 1.95, 1.5] as const }, sky: [0.46, 0.54, 0.7] as const };
function look({ dark }: Theme, { halfWidth, halfDepth }: Board): SceneLook {
  return { mood: dark ? NIGHT : MORNING, whole: true, stage: { min: [-halfWidth - 4, -0.8, -halfDepth - 5], max: [halfWidth + 4, 4, halfDepth + 3] } };
}

const groundOf = ({ halfDepth }: Board, z: number) => STEP * (halfDepth - z);
/** Of the bed of a row. */
const bedOf = (board: Board, row: number) => groundOf(board, board.z(row));

function drawBasins(r3: Renderer3D, sheet: Sheet<Ponds>): void {
  const { board, puzzle, values, before, since, finish, time } = sheet;
  const { columns, rows, basin } = puzzle;
  const calm = r3.reducedMotion;
  for (let at = 0; at < values.length; at++) {
    const [column, row] = [at % columns, Math.floor(at / columns)];
    const [x, z, bed] = [board.x(column), board.z(row), bedOf(board, row)];
    r3.material('earth', at % 7);
    r3.box(x, bed - 0.2, z, 1, 0.4, 1, BEDS[(column + row) % 2], 0);
    const wet = values[at] === WATER;
    if (values[at] === DRY) {
      // Two crossed twigs: nothing will come here.
      r3.material('wood');
      for (const way of [-1, 1]) {
        r3.push();
        r3.translate(x, bed + 0.035 + way * 0.012, z + 0.04);
        r3.rotateY(way * 0.78);
        r3.box(0, 0, 0, 0.5, 0.05, 0.065, TWIG, 0);
        r3.pop();
      }
    } else if (!wet) {
      r3.material('stone', at % 5);
      for (let i = 0; i < 3; i++) {
        const spot = at * 3 + i;
        r3.box(x + (((spot * 37) % 11) / 11 - 0.45) * 0.66, bed + 0.012, z + (((spot * 53) % 13) / 13 - 0.4) * 0.6, 0.09, 0.04, 0.07, PEBBLES[spot % 3], 0);
      }
    }
    const share = calm ? (wet ? 1 : 0) : wet ? Math.min(1, since[at] * 3.2) : before[at] === WATER ? Math.max(0, 1 - since[at] * 4) : 0;
    if (share <= 0) continue;
    const tall = 0.12 * share;
    r3.material('water');
    r3.box(x, bed + tall / 2, z, 1, tall, 1, MIDDLE, 0);
    const below = at + columns;
    if (row < rows - 1 && basin[below] === basin[at]) {
      // Over the edge of the terrace, into the layer below.
      r3.box(x, bed + tall / 2 - STEP / 2 + 0.02, z + 0.505, 1, STEP + tall - 0.03, 0.03, FALL, 0);
      r3.material('matte');
      for (let i = 0; i < 4; i++) {
        // 0.37: no simple part of 1, so that neighbours are never together.
        const drop = calm ? 0.5 : (time * 0.9 + i * 0.37 + at * 0.21) % 1;
        r3.box(x - 0.36 + i * 0.24, bed + tall - 0.02 - drop * STEP, z + 0.53, 0.05, 0.05, 0.012, FOAM, 0);
      }
      r3.box(x, bed - STEP + 0.13, z + 0.56, 0.94, 0.012, 0.06, FOAM, 0);
    }
    if (above(puzzle, values, at)) continue;
    // Light on the open water.
    r3.material('matte');
    const drift = calm ? 0 : Math.sin(time * 0.9 + at) * 0.07;
    r3.box(x - 0.14 + drift, bed + tall + 0.004, z - 0.16, 0.3, 0.006, 0.026, LIGHT, 0);
    r3.box(x + 0.17 - drift, bed + tall + 0.004, z + 0.14, 0.2, 0.006, 0.022, LIGHT, 0);
    const bloom = at % 2 === (row & 1) ? shineOf(finish, row, rows, calm) : 0;
    if (bloom <= 0) continue;
    r3.push();
    r3.translate(x, bed + tall, z);
    drawLily(r3, bloom, at);
    r3.pop();
    if (r3.theme.dark || at % 3 === 0) r3.halo(x, bed + 0.3, z, 0.8 * bloom, FLAME);
  }
  // The walls: along the rows in one piece, up the hill one terrace after the other.
  for (const { column, row, long, across } of wallsOf(puzzle)) {
    if (across) {
      const foot = row < rows ? bedOf(board, row) : bedOf(board, rows - 1) - STEP;
      const top = bedOf(board, Math.max(0, row - 1)) + WALL + (row === 0 ? 0.03 : 0);
      wallAt(r3, board.x(column + long / 2 - 0.5), board.z(row - 0.5), long + 0.13, 0.13, foot - 0.05, top, row + column);
    } else for (let i = 0; i < long; i++) wallAt(r3, board.x(column - 0.5), board.z(row + i), 0.13, 1.02, bedOf(board, row + i) - STEP, bedOf(board, row + i) + WALL, row + i + column);
  }
}
const above = ({ above: over, columns }: Ponds, values: ArrayLike<number>, at: number) => over[at].some((one) => one < at - (at % columns) && values[one] === WATER);

function wallAt(r3: Renderer3D, x: number, z: number, wide: number, deep: number, foot: number, top: number, kind: number): void {
  r3.material('stone', kind % 9);
  r3.box(x, (foot + top) / 2, z, wide, top - foot, deep, FACES[kind % 3], 0);
  r3.box(x, top + 0.012, z, wide + 0.03, 0.04, deep + 0.03, TOP, 0.012);
}

/** A leaf on the water and its flower. */
function drawLily(r3: Renderer3D, open: number, kind: number): void {
  r3.material('leaf', kind);
  r3.push();
  r3.scale(0.3 * open, 0.02, 0.3 * open);
  r3.mesh(pad(), 0, 0, 0, LEAVES[kind % 2]);
  r3.pop();
  r3.material('satin');
  r3.push();
  r3.translate(0.04, 0.02, 0);
  r3.rotateY(kind);
  r3.push();
  r3.scale(0.19 * open, 0.14 * open, 0.19 * open);
  r3.mesh(cup(), 0, 0, 0, PETALS[kind % 2]);
  r3.pop();
  r3.scale(0.11 * open, 0.18 * open, 0.11 * open);
  r3.mesh(cup(), 0, 0, 0, PETALS[(kind % 2) ^ 1]);
  r3.pop();
}

/** The stones that hold the numbers. A right one burns. */
function drawLanterns(r3: Renderer3D, sheet: Sheet<Ponds>): void {
  const { board, puzzle, finish } = sheet;
  for (let part = 0; part < puzzle.lines.length; part++) {
    const [column, row] = numberAt(puzzle, part);
    const [x, z] = [board.x(column), board.z(row)];
    const y = groundOf(board, z);
    const lit = finish >= 0 || toldOf(sheet, part) === 'right';
    r3.material('stone', part);
    r3.cylinder(x, y - 0.02, z, 0.38, 0.28, STONES[part % 3]);
    r3.cylinder(x, y + 0.13, z, 0.33, 0.05, CAP);
    if (lit) r3.halo(x, y + 0.3, z, r3.theme.dark ? 1.15 : 0.8, FLAME);
  }
}

/** The hill around. Everything stands upright on its slope. */
function drawAround(r3: Renderer3D, { board, gifts, time }: Sheet<Ponds>): void {
  const { halfWidth: w, halfDepth: d } = board;
  const calm = r3.reducedMotion;
  const wide = r3.width > r3.height;
  const size = wide ? 1 : w / 3.4;
  const now = calm ? 0 : time;
  const at = (x: number, z: number, scale: number, draw: () => void) => {
    r3.push();
    r3.translate(x, groundOf(board, z) - LAWN_DOWN, z);
    r3.scale(scale);
    draw();
    r3.pop();
  };
  r3.push();
  r3.translate(0, -LAWN_DOWN, d);
  r3.rotateX(Math.atan(STEP));
  r3.material('grass');
  r3.box(0, -0.35, 0, 90, 0.7, 70, LAWN, 0);
  // The stream that feeds the basins comes across, behind them.
  const back = -(2 * d + 1.15 * size) * 1.02;
  r3.material('stone', 3);
  for (let i = -14; i <= 14; i++) for (const side of [-1, 1]) {
    r3.push();
    r3.translate(i * 0.62 + side * 0.2, -0.04, back + side * 0.56 * size);
    r3.scale(0.36, 0.13 + ((i * 5 + 40) % 3) * 0.03, 0.22);
    r3.mesh(round(), 0, 0, 0, STONES[(i + 30) % 3]);
    r3.pop();
  }
  r3.material('water');
  r3.box(0, -0.01, back, 60, 0.06, 1.02 * size, MIDDLE, 0);
  r3.material('matte');
  for (let i = -9; i < 9; i++) r3.box(((i * 1.1 + now * 0.5 + 60) % 19.8) - 9.9, 0.028, back + ((i & 3) - 1.5) * 0.2 * size, 0.42, 0.008, 0.035, LIGHT, 0);
  // Daisies in the grass, all around.
  for (let i = 0; i < 150; i++) {
    // The golden ratio less one: its multiples, without their whole part, are spread evenly. 0.3541: origin not found.
    const [x, z] = [(((i * 0.618) % 1) - 0.5) * (2 * w + (wide ? 11 : 1)), 2.4 - ((i * 0.3541) % 1) * (2 * d + (wide ? 3.4 : 9))];
    if ((Math.abs(x) < w && z < 0.1 && z > -2 * d - 0.3) || Math.abs(z - back) < 0.9 * size) continue;
    r3.box(x, 0.03, z, 0.13, 0.05, 0.05, PETALS[i % 3], 0);
    r3.box(x, 0.03, z, 0.05, 0.05, 0.13, PETALS[i % 3], 0);
    r3.box(x, 0.05, z, 0.05, 0.05, 0.05, PETALS[(i + 2) % 3], 0);
  }
  if (wide) {
    // A bed of flowers on each side of the garden, and a way that goes up to the bridge.
    for (const side of [-1, 1]) {
      const x = side * (w + 0.5);
      r3.material('earth');
      r3.box(x, 0.02, -d, 0.56, 0.12, 2 * d - 0.8, SOIL, 0.04);
      r3.material('leaf', 2);
      for (let i = 0; i < 4 * d - 1; i++) {
        const [px, pz] = [x + ((i % 2) - 0.5) * 0.26, -0.7 - (i * (2 * d - 1.4)) / (4 * d - 1)];
        r3.box(px, 0.16, pz, 0.16, 0.2, 0.05, LEAVES[i % 3], 0);
        r3.push();
        r3.translate(px, 0.22, pz);
        r3.scale(0.11, 0.17, 0.11);
        r3.mesh(cup(), 0, 0, 0, PETALS[(i >> 1) % 3]);
        r3.pop();
      }
    }
    r3.material('stone', 6);
    for (let i = 0; 1.4 - i * 0.74 > back + 0.6; i++) r3.cylinder(w + 1.6 + Math.sin(i * 0.9) * 0.16, 0.02, 1.4 - i * 0.74, 0.29 - (i & 1) * 0.04, 0.05, STONES[i % 3]);
  }
  r3.pop();
  for (const [across, down, scale, kind] of wide ? WIDE : UPRIGHT) {
    const x = wide ? across + Math.sign(across) * w : across * w;
    const z = wide ? d + down : down < 0 ? -d + down * size : d + down * size;
    at(x, z, scale * size, () => THINGS[kind](r3, now, Math.round(Math.abs(across * 7 + down * 3))));
  }
  GIFTS.slice(0, gifts).forEach(({ upright, flat, draw }) => {
    // On a tablet, the capsule and the message lie over the far corner at the left: what is on that bank comes nearer.
    const near = flat[0] < 0 && flat[1] > 0 && r3.width < 1.9 * r3.height ? 2.6 : 0;
    const [x, z, scale] = wide ? [flat[0] + Math.sign(flat[0]) * w, -d + flat[1] + near, flat[2]] : [upright[0] * w, (upright[1] < 0 ? -d : d) + upright[1] * size, upright[2] * size];
    at(x, z, scale, () => draw(r3, now));
  });
}

function drawTree(r3: Renderer3D, _: number, kind: number): void {
  r3.material('wood', kind);
  r3.cylinder(0, 0.25, 0, 0.07, 0.5, TRUNK);
  r3.material('leaf', kind);
  for (const [x, y, z, reach] of [[0, 0.72, 0, 0.42], [0.26, 0.6, 0.16, 0.27], [-0.25, 0.62, -0.05, 0.29]]) r3.sphere(x, y, z, reach, LEAVES[kind % 4]);
}
function drawBush(r3: Renderer3D, _: number, kind: number): void {
  r3.material('leaf', kind);
  for (const [x, z, reach] of [[0, 0, 0.3], [0.32, 0.08, 0.22], [-0.3, 0.05, 0.24]]) {
    r3.push();
    r3.translate(x, 0, z);
    r3.scale(reach, reach * 1.1, reach);
    r3.mesh(round(), 0, 0, 0, LEAVES[(kind + 2) % 4]);
    r3.pop();
  }
  for (let i = 0; i < 7; i++) r3.box(Math.cos(i * 2.4) * 0.3, 0.2 + (i % 3) * 0.05, Math.sin(i * 2.4) * 0.16 + 0.1, 0.07, 0.07, 0.07, PETALS[(i + kind) % 3], 0);
}
function drawReeds(r3: Renderer3D, time: number, kind: number): void {
  r3.material('leaf', kind);
  for (let i = 0; i < 9; i++) {
    const [x, z] = [Math.cos(i * 2.4) * 0.05 * i, Math.sin(i * 2.4) * 0.03 * i];
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateZ(Math.sin(time * 0.8 + i) * 0.05 + (i % 3 - 1) * 0.12);
    r3.box(0, 0.36, 0, 0.035, 0.72 + (i % 4) * 0.12, 0.02, LEAVES[i % 3], 0);
    if (i % 3 === 0) r3.cylinder(0, 0.82, 0, 0.045, 0.24, REED);
    r3.pop();
  }
}
function drawRocks(r3: Renderer3D, _: number, kind: number): void {
  r3.material('stone', kind % 8);
  for (const [x, z, reach] of [[0, 0, 0.36], [0.42, 0.14, 0.24], [-0.34, 0.2, 0.2]]) {
    r3.push();
    r3.translate(x, -0.05, z);
    r3.scale(reach, reach * 0.72, reach * 0.8);
    r3.mesh(round(), 0, 0, 0, STONES[kind % 3]);
    r3.pop();
  }
}
/** Flat stones, one after the other: a way through the grass. */
function drawPath(r3: Renderer3D, _: number, kind: number): void {
  r3.material('stone', kind % 8);
  for (let i = -5; i <= 5; i++) r3.cylinder(i * 0.72, 0.02, Math.sin(i * 0.9) * 0.22, 0.27 + (i & 1) * 0.04, 0.05, STONES[(i + 9) % 3]);
}
const THINGS = [drawTree, drawBush, drawReeds, drawRocks, drawPath] as const;
type Thing = readonly [across: number, down: number, scale: number, kind: number];
/** Held flat: from the side of the garden and from its near edge. Upright: across, in halves of the garden, and from its far or its near edge. */
const WIDE: readonly Thing[] = [
  [-4.7, -4.5, 1, 0], [-2.2, -3.4, 0.85, 1], [-4.9, -2.6, 1.1, 0], [-1.9, -1.8, 0.8, 3], [-3.4, -0.9, 0.9, 1], [-5.4, -5.4, 0.9, 2], [-1.7, 0.6, 0.8, 1], [-5.6, 0.6, 1, 0],
  [3.4, -4.2, 1.05, 0], [4.6, -5.5, 0.9, 1], [5.5, -4, 1, 0], [2.7, -2.9, 0.9, 3], [4, -2.1, 0.9, 1], [4.9, -0.7, 1.1, 0], [2.6, -0.9, 0.75, 1], [3.6, 0.6, 0.9, 2], [-0.2, 0.9, 1, 4],
];
const UPRIGHT: readonly Thing[] = [
  [-0.95, -2.5, 0.95, 0], [-0.5, -2.9, 0.8, 0], [0.05, -2.45, 0.75, 1], [0.55, -2.8, 0.9, 0], [1, -2.4, 0.85, 0], [-0.28, -3.7, 0.9, 0], [0.3, -3.9, 1, 0], [0.8, -3.9, 0.9, 0], [-0.8, -3.9, 1, 0], [-1, -5, 1, 0], [-0.5, -5.2, 0.9, 1], [0.05, -4.9, 1, 0], [0.55, -5.1, 0.9, 0], [1.05, -4.9, 1, 0], [0.92, -0.55, 0.7, 2], [-0.92, -0.5, 0.65, 2],
  [0, 3.5, 0.9, 4], [-0.85, 4.1, 0.8, 1], [0.85, 4.2, 0.85, 1], [0.2, 4.6, 0.8, 3], [-0.4, 5.4, 1, 0], [0.7, 5.8, 1, 0],
];

function drawPads(r3: Renderer3D): void {
  for (const [x, z, kind] of [[-0.35, 0, 0], [0.2, 0.12, 1], [0.5, -0.14, 2], [-0.02, -0.2, 3]]) {
    r3.push();
    r3.translate(x, 0.05, z);
    drawLily(r3, 0.95, kind);
    r3.pop();
  }
}
function drawFrog(r3: Renderer3D, time: number): void {
  drawRocks(r3, 0, 1);
  r3.translate(0, 0.2 + Math.max(0, Math.sin(time * 1.1) - 0.9) * 1.6, 0.02);
  r3.material('satin');
  for (const [x, y, z, a, b, c, color] of FROG) {
    r3.push();
    r3.translate(x, y, z);
    r3.scale(a, b, c);
    r3.mesh(round(), 0, 0, 0, color);
    r3.pop();
  }
  for (const side of [-1, 1]) {
    r3.sphere(side * 0.1, 0.25, 0.1, 0.055, WHITE);
    r3.sphere(side * 0.1, 0.26, 0.145, 0.03, DARK);
  }
}
const [GREEN, PALE] = [hex(0x62b33e), hex(0xc7e08c)];
const FROG = [[0, 0, 0, 0.2, 0.23, 0.22, GREEN], [0, 0.02, 0.09, 0.14, 0.13, 0.14, PALE], [-0.17, 0, 0.02, 0.1, 0.12, 0.15, GREEN], [0.17, 0, 0.02, 0.1, 0.12, 0.15, GREEN]] as const;
function drawBridge(r3: Renderer3D): void {
  r3.material('enamel');
  for (let i = -4; i <= 4; i++) {
    const lift = 0.42 * Math.cos((i / 4.6) * (Math.PI / 2));
    r3.push();
    r3.translate(0, lift, i * 0.17);
    r3.rotateX((i / 4.6) * 0.62);
    r3.box(0, 0, 0, 0.8, 0.05, 0.16, i % 2 ? WOOD : mix(WOOD, WHITE, 0.16), 0);
    for (const side of [-1, 1]) r3.box(side * 0.38, 0.24, 0, 0.05, i % 2 ? 0.05 : 0.46, 0.05, RED, 0);
    for (const side of [-1, 1]) r3.box(side * 0.38, 0.46, 0, 0.06, 0.05, 0.19, RED, 0);
    r3.pop();
  }
}
function drawDuck(r3: Renderer3D, head: Color): void {
  r3.material('fur');
  r3.push();
  r3.scale(0.23, 0.17, 0.16);
  r3.mesh(round(), 0, 0, 0, DUCK);
  r3.pop();
  r3.sphere(0.17, 0.23, 0, 0.09, head);
  r3.material('satin');
  r3.box(0.28, 0.21, 0, 0.1, 0.03, 0.07, PETALS[2], 0);
  for (const side of [-1, 1]) r3.box(0.21, 0.26, side * 0.075, 0.025, 0.025, 0.02, DARK, 0);
}
const DUCK = hex(0xd9cdb8);
function drawDucks(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.22) * 0.5, 0.04 + Math.sin(time * 1.7) * 0.01, 0);
  drawDuck(r3, hex(0x2f7a56));
  for (let i = 1; i < 4; i++) {
    r3.push();
    r3.translate(-0.1 - i * 0.3, 0, Math.sin(i * 2 + time * 0.8) * 0.06);
    r3.scale(0.55);
    drawDuck(r3, PETALS[2]);
    r3.pop();
  }
}
function drawMill(r3: Renderer3D, time: number): void {
  r3.material('matte');
  r3.box(0, 0.42, -0.1, 0.8, 0.84, 0.66, WHITE, 0);
  r3.box(0, 0.24, 0.24, 0.2, 0.42, 0.03, WOOD, 0);
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.25, 1, -0.1);
    r3.rotateZ(-side * 0.72);
    r3.box(0, 0, 0, 0.72, 0.06, 0.86, RED, 0);
    r3.pop();
  }
  r3.translate(0.5, 0.36, 0.05);
  r3.rotateX(time * 0.7);
  r3.material('wood');
  for (let i = 0; i < 8; i++) {
    r3.push();
    r3.rotateX(i * 0.7854);
    r3.box(0, 0.22, 0, 0.05, 0.44, 0.05, TRUNK, 0);
    r3.box(0, 0.42, 0, 0.2, 0.05, 0.3, WOOD, 0);
    r3.pop();
  }
}
function drawHeron(r3: Renderer3D, time: number): void {
  r3.material('fur');
  for (const side of [-1, 1]) r3.cylinder(side * 0.05, 0.28, 0, 0.018, 0.56, DARK);
  r3.push();
  r3.translate(0, 0.52, 0);
  r3.rotateZ(0.25);
  r3.scale(0.3, 0.2, 0.14);
  r3.mesh(round(), 0, 0, 0, HERON);
  r3.pop();
  r3.push();
  r3.translate(0.2, 0.68, 0);
  r3.rotateZ(-0.12 + Math.sin(time * 0.5) * 0.08);
  r3.box(0, 0.2, 0, 0.055, 0.46, 0.055, WHITE, 0.02);
  r3.sphere(0.03, 0.45, 0, 0.075, WHITE);
  r3.box(-0.06, 0.5, 0, 0.16, 0.025, 0.03, DARK, 0);
  r3.box(0.2, 0.43, 0, 0.26, 0.03, 0.03, PETALS[2], 0);
  r3.pop();
}
const HERON = hex(0x8fa3b5);
/** Upright: across in halves of the garden, from its far edge, size. Held flat: from its side, from its far edge, size. */
const GIFTS: readonly { upright: readonly [number, number, number]; flat: readonly [number, number, number]; draw: (r3: Renderer3D, time: number) => void }[] = [
  { upright: [-0.5, -1.1, 1], flat: [-1.4, -1.1, 1], draw: drawPads }, { upright: [0.62, -0.52, 0.85], flat: [2.7, 0.55, 0.9], draw: drawFrog }, { upright: [0.12, -1.15, 1.05], flat: [1.6, -1.1, 1.1], draw: drawBridge },
  { upright: [0.75, -1.15, 1], flat: [3.6, -1.15, 1], draw: drawDucks }, { upright: [-0.95, -1.75, 0.95], flat: [-3.2, 0.4, 1.1], draw: drawMill }, { upright: [-0.42, -0.5, 0.95], flat: [-1.2, 1.3, 1], draw: drawHeron },
];

export const solid: Solid<Ponds> = {
  tallest: 0.35,
  rise: STEP,
  pitch: (58 * Math.PI) / 180,
  look,
  draw(r3, sheet) {
    drawAround(r3, sheet);
    drawLanterns(r3, sheet);
    drawBasins(r3, sheet);
    const { board, puzzle: { columns } } = sheet;
    // On the walls: they would hide the near side of a frame.
    drawSolidMarks(r3, sheet, (at) => bedOf(board, Math.floor(at / columns)) + WALL);
  },
  over(r, sheet, see, least) {
    const { board, puzzle, finish } = sheet;
    for (let part = 0; part < puzzle.lines.length; part++) {
      const [column, row] = numberAt(puzzle, part);
      const z = board.z(row);
      const { x, y, unit } = see(board.x(column), groundOf(board, z) + 0.17, z);
      drawNumber(r, finish >= 0 ? 'right' : toldOf(sheet, part), puzzle.clues[part], x, y, Math.max(unit * 0.3, least * 0.72), least);
    }
  },
};
