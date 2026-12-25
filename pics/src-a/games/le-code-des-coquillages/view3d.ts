/** A small beach at the end of the day: rows of shells on packed sand, a plank of driftwood with its pearls, and the sea that breathes behind. */
import { hex, mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { lathe, type Mesh, plate } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Sheet } from '../../grids/game';
import type { Board } from '../../grids/layout';
import { bit, countOf } from '../../grids/logic';
import { drawSolidMarks, solidFrame } from '../../grids/marks';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Solid } from '../../grids/solid';
import { answerOf, type Code, lastRow, rowOf } from './rules';
import { DEEPS, dropOutline, fanOutline, INK, LIGHTS, PEARL, PEBBLE, starOutline, TONES } from './shells';
import { agoOf, edgeOf, jumpOf, pearlAt, plankOf, RING, smallAt, waveOf } from './view';

const SAND = hex(0xe8cb94);
const BED = hex(0xd9b67c);
const HOLLOW = hex(0xc09a62);
const WET = hex(0x9a7347);
const WET_HOLLOW = hex(0x7b5834);
const WOOD = hex(0xb5a48e);
const HOLE = hex(0x4c4036);
const SEA = [hex(0x5cc0c4), hex(0x2f97ab), hex(0x1f7391)];
const FOAM = hex(0xf7fbf8);
const ROPE = hex(0xefe3c6);
const RED = hex(0xd6452f);
const BLUE = hex(0x2f6fa8);
const YELLOW = hex(0xf2b632);
const WHITE = hex(0xf8f4ea);
const TRUNK = hex(0x8a6a48);
const ROCK = hex(0x7d766c);
const LAMP = hex(0xffd98a);
const GLOW: Color = [1, 0.9, 0.6, 0.5];

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const round = once(() => lathe([[0, 0], [0.75, 0.06], [1, 0.4], [0.8, 0.76], [0.42, 0.95], [0, 1]], 12));
const dot = once(() => lathe([[0, 0], [1, 0], [0.7, 0.6], [0, 0.8]], 6));
const fan = once(() => plate(fanOutline, 0.16, 0.06));
const star = once(() => plate(starOutline, 0.15, 0.06));
const drop = once(() => plate(dropOutline, 0.2, 0.08));
/** A long cone with its rounds. */
const turret = once(() => lathe([[0, 0], [0.16, 0.02], [0.2, 0.1], [0.165, 0.2], [0.175, 0.24], [0.145, 0.36], [0.152, 0.4], [0.115, 0.52], [0.12, 0.56], [0.08, 0.68], [0.082, 0.72], [0.035, 0.86], [0, 0.94]], 10));
/** Around a hollow, its section a small hill. */
const ring = once(() => lathe([[0.4, 0], [0.49, 0], [0.485, 0.05], [0.445, 0.07], [0.405, 0.05], [0.4, 0]], 28));
/** A sheet that ends in a wavy line, `back` metres deep. */
const sheetOf = (shift: number, swing: number, back: number) => once(() => plate([
  ...Array.from({ length: 101 }, (_, i): [number, number] => [(i - 50) * 0.36, -edgeOf((i - 50) * 0.8, shift) * swing]), [18, back], [-18, back],
], 0.04, 0.005));
const EDGES = [sheetOf(2, 0.24, 6), sheetOf(0, 0.17, 6), sheetOf(0, 0.17, 24), sheetOf(1.2, 0.2, 24), sheetOf(4, 0.3, 24)];
/** Lying down, its edge towards the player. */
function drawSheet(r3: Renderer3D, edge: number, y: number, z: number, color: Color): void {
  r3.push();
  r3.translate(0, y, z);
  r3.rotateX(-Math.PI / 2);
  r3.mesh(EDGES[edge](), 0, 0, 0, color);
  r3.pop();
}
const cup = once(() => lathe([[0, 0], [0.7, 0], [1, 1], [0.88, 1], [0.62, 0.15], [0, 0.15]], 12));

/** Lying on the sand, about 0.8 wide. */
function drawShell3d(r3: Renderer3D, kind: number, small = false): void {
  const [tone, light, deep] = [TONES[kind], LIGHTS[kind], DEEPS[kind]];
  r3.material('enamel');
  if (kind === 0) {
    r3.push();
    r3.translate(0, 0.1, 0.02);
    r3.rotateX(-Math.PI / 2 + 0.1);
    r3.mesh(fan(), 0, 0, 0, tone);
    if (!small) for (let i = -3; i <= 3; i++) {
      r3.push();
      r3.translate(0, -0.22, 0.075);
      r3.rotateZ(-i * 0.36);
      r3.box(0, 0.26, 0, 0.032, 0.4, 0.035, i % 2 ? light : deep, 0.012);
      r3.pop();
    }
    r3.pop();
  } else if (kind === 1) {
    r3.push();
    r3.translate(-0.3, 0.17, 0.31);
    r3.rotateY(-0.8);
    r3.rotateX(-Math.PI / 2);
    r3.mesh(turret(), 0, 0, 0, tone);
    if (!small) for (let i = 0; i < 4; i++) r3.cylinder(0, 0.215 + i * 0.16, 0, 0.176 - i * 0.03, 0.028, deep);
    r3.pop();
  } else if (kind === 2) {
    r3.push();
    r3.translate(0, 0.08, 0.02);
    r3.push();
    r3.rotateX(-Math.PI / 2);
    r3.mesh(star(), 0, 0, 0, tone);
    r3.pop();
    if (!small) for (let arm = 0; arm < 5; arm++) {
      r3.push();
      r3.rotateY((arm * 2 * Math.PI) / 5);
      for (let i = 0; i < 3; i++) {
        r3.push();
        r3.translate(0, 0.07, -0.09 - i * 0.1);
        r3.scale(0.032 - i * 0.005);
        r3.mesh(dot(), 0, 0, 0, light);
        r3.pop();
      }
      r3.pop();
    }
    r3.pop();
  } else if (kind === 3) {
    // Each round is smaller, and sits on the one before.
    for (const [x, y, z, reach, tall, color] of TURNS) {
      if (small && y > 0.2) continue;
      r3.push();
      r3.translate(x, y, z);
      r3.scale(reach, tall, reach);
      r3.mesh(round(), 0, 0, 0, color ? light : tone);
      r3.pop();
    }
    r3.push();
    r3.translate(-0.22, 0.02, 0.22);
    r3.rotateY(-0.78);
    r3.scale(0.24, 0.24, 0.2);
    r3.mesh(round(), 0, 0, 0, light);
    r3.scale(0.66, 0.8, 0.5);
    r3.mesh(round(), 0, 0.35, 0.9, deep);
    r3.pop();
  } else if (kind === 4) {
    r3.push();
    r3.translate(0, 0.1, 0);
    r3.rotateX(-Math.PI / 2);
    r3.mesh(drop(), 0, 0, 0, tone);
    r3.scale(0.66);
    r3.mesh(drop(), 0, 0, 0.09, light);
    r3.scale(0.6);
    r3.mesh(drop(), 0.02, -0.04, 0.17, tone);
    r3.pop();
  } else {
    r3.push();
    r3.scale(0.31, 0.36, 0.31);
    r3.mesh(round(), 0, 0, 0, tone);
    r3.pop();
    // Spines all around: its outline is known without its colour.
    for (let i = 0; i < 8; i++) {
      r3.push();
      r3.rotateY(i * 0.3927);
      r3.box(0, 0.13, 0, 0.88, 0.04, 0.045, deep, 0);
      r3.pop();
    }
    if (!small) for (let i = 0; i < 8; i++) {
      r3.push();
      r3.rotateY(i * 0.7854);
      for (const [far, high, reach] of SPINES) {
        r3.push();
        r3.translate(0, high, far);
        r3.scale(reach);
        r3.mesh(dot(), 0, 0, 0, PEARL);
        r3.pop();
      }
      r3.pop();
    }
    r3.push();
    r3.translate(0, 0.345, 0);
    r3.scale(0.05);
    r3.mesh(dot(), 0, 0, 0, PEARL);
    r3.pop();
  }
}
const TURNS = [[0.07, 0, -0.05, 0.32, 0.32, 0], [0.11, 0.19, -0.04, 0.23, 0.2, 1], [0.09, 0.31, -0.02, 0.155, 0.15, 0], [0.1, 0.4, -0.03, 0.085, 0.11, 1]] as const;
const SPINES = [[0.29, 0.2, 0.034], [0.22, 0.29, 0.03], [0.13, 0.335, 0.025]] as const;

function look({ dark }: Theme, { halfWidth, halfDepth }: Board): SceneLook {
  return { mood: dark ? NIGHT : DAYLIGHT, whole: true, stage: { min: [-halfWidth - 4, -0.3, -halfDepth - 5], max: [halfWidth + 4, 3, halfDepth + 2] } };
}

function drawRows(r3: Renderer3D, sheet: Sheet<Code>): void {
  const { board, puzzle, values, without, since, right, finish, cursor, hint, time } = sheet;
  const { columns, rows, tries, kinds } = puzzle;
  const calm = r3.reducedMotion;
  const now = finish >= 0 ? lastRow(puzzle, values) : rowOf(puzzle, values);
  const middle = board.x((columns - 1) / 2);
  const plank = board.x(columns - 0.5) + 0.24 + plankOf(columns) / 2;
  r3.push();
  r3.material('wood', 4);
  r3.box(plank, 0.05, 0, plankOf(columns), 0.14, rows + 0.24, WOOD, 0.06);
  r3.pop();
  for (let row = 0; row < rows; row++) {
    const z = board.z(row);
    const own = row === now;
    const later = now >= 0 && row > now;
    r3.material('earth', row);
    r3.box(middle, own ? -0.05 : later ? -0.08 : -0.03, z, columns + 0.1, 0.12, 0.93, own ? WET : BED, 0.05);
    if (row === tries) {
      r3.material('straw');
      r3.box(middle, 0.03, z - 0.5, columns + 0.2, 0.07, 0.06, ROPE, 0.03);
    }
    if (right[row] >= 0) {
      r3.push();
      r3.material('matte');
      r3.glow(0.7);
      solidFrame(r3, middle, 0.02, z, columns + 0.12, 0.95, 0.07, LAMP, 0.05);
      r3.pop();
    }
    for (let i = 0; i < columns; i++) {
      const at = row * columns + i;
      const value = values[at];
      r3.push();
      r3.translate(board.x(i), own ? 0.01 : 0.03, z);
      if (at === cursor && !hint && finish < 0) {
        // The cell to fill: a ring of light, as round as its hollow.
        r3.push();
        r3.material('matte');
        r3.glow(calm ? 0.4 : 0.4 + Math.sin(time * 2.6) * 0.14);
        r3.mesh(ring(), 0, 0, 0, RING);
        r3.pop();
      }
      if (value < 0) {
        r3.material('earth', at);
        r3.cylinder(0, later ? -0.05 : 0.002, 0, 0.38, 0.012, own ? WET_HOLLOW : HOLLOW);
        if (own && without[at]) {
          const open = ((1 << kinds) - 1) & ~without[at];
          const count = countOf(open);
          for (let kind = 0, index = 0; kind < kinds; kind++) if (open & bit(kind)) {
            const [sx, sy] = smallAt(index++, count);
            r3.push();
            r3.translate(sx, 0.01, sy);
            r3.scale(count > 4 ? 0.37 : 0.44);
            drawShell3d(r3, kind, true);
            r3.pop();
          }
        }
      } else {
        const fall = calm ? 0 : Math.max(0, 1 - since[at] * 3.6);
        const jump = own && finish >= 0 ? jumpOf(finish, i, calm) : 0;
        r3.translate(0, fall * fall * 1.1 + jump * 0.6, 0);
        if (jump) r3.rotateY(jump * 0.8);
        drawShell3d(r3, value);
      }
      r3.pop();
    }
    const answer = answerOf(puzzle, values, row);
    for (let i = 0; i < columns; i++) {
      const what = !answer ? 0 : i < answer.pearls ? 1 : i < answer.pearls + answer.pebbles ? 2 : 0;
      // The answer comes one stone after the other.
      const shown = row < tries || calm || finish >= 0 || agoOf(sheet, row) > 0.7 + i * 0.18;
      const x = board.x(columns - 1) + 0.5 + pearlAt(i);
      r3.material('matte');
      r3.cylinder(x, 0.122, z, what === 1 && shown ? 0.175 : 0.09, 0.008, HOLE);
      if (!what || !shown) continue;
      r3.push();
      r3.translate(x, 0.11, z);
      if (what === 1) {
        r3.material('ceramic');
        if (right[row] >= 0 || (own && finish >= 0)) r3.glow(0.35);
        r3.sphere(0, 0.12, 0, 0.155, PEARL);
        if (own && finish >= 0) r3.halo(0, 0.14, 0, 0.7, GLOW);
      } else {
        r3.material('stone', row + i);
        // Flat and long: a pearl is a ball.
        r3.rotateY(0.12 - (i % 2) * 0.24);
        r3.scale(0.187, 0.13, 0.1);
        r3.mesh(round(), 0, 0, 0, PEBBLE);
      }
      r3.pop();
    }
  }
}

/** The beach around. The things keep their size on the screen, whatever the code. */
function drawAround(r3: Renderer3D, sheet: Sheet<Code>): void {
  const { board: { halfWidth: w, halfDepth: d }, gifts, time } = sheet;
  const calm = r3.reducedMotion;
  const breath = calm ? 0 : Math.sin(time * 0.75);
  const size = w / 3.25;
  // Held flat, the screen has room on the sides: the water comes nearer, and the things go left and right.
  const wide = r3.width > r3.height;
  const shore = -d - (wide ? 0.5 : 1.75 * size);
  r3.push();
  r3.material('earth');
  r3.box(0, -0.4, 14 + shore / 2, 90, 0.7, 28 - shore, SAND, 0);
  r3.material('earth', 3);
  drawSheet(r3, 0, -0.055, shore + 0.62 * size, mix(SAND, WET, 0.45));
  r3.pop();
  r3.push();
  r3.translate(0, -0.06, shore);
  // The wave that brings an answer comes up the wet sand.
  const reach = breath * 0.1 + (calm ? 0 : waveOf(sheet) * 0.55 * size);
  r3.material('matte');
  drawSheet(r3, 1, 0.02, reach + 0.1, FOAM);
  r3.material('water');
  drawSheet(r3, 2, 0.03, reach, SEA[0]);
  drawSheet(r3, 3, 0.04, reach * 0.6 - 1.1, SEA[1]);
  drawSheet(r3, 4, 0.05, -2.6 - breath * 0.08, SEA[2]);
  r3.material('matte');
  for (let i = -8; i <= 8; i++) {
    const row = i & 3;
    r3.push();
    r3.translate(i * 1.1 + breath * 0.2, 0.075, -0.8 - row * 0.62);
    for (let k = 0; k < 4; k++) {
      r3.push();
      r3.translate((k - 1.5) * 0.2, 0, k % 2 ? 0.035 : -0.035);
      r3.box(0, 0, 0, 0.21, 0.012, 0.04, FOAM, 0);
      r3.pop();
    }
    r3.pop();
  }
  r3.pop();
  drawBeach(r3, w, d, wide, size);
  if (gifts <= 0) return;
  r3.push();
  r3.translate(0, -0.05, -d);
  GIFTS.slice(0, gifts).forEach(([x, z, turn, draw, side, along, own]) => {
    r3.push();
    if (wide) r3.translate(side ? Math.sign(side) * w + side : 0, 0, along);
    else r3.translate(x * size, 0, z * size);
    r3.scale(wide ? own : size);
    r3.rotateY(turn);
    draw(r3, calm ? 0 : time);
    r3.pop();
  });
  r3.pop();
}

/** What lies on the beach from the first round. */
function drawBeach(r3: Renderer3D, w: number, d: number, wide: boolean, size: number): void {
  for (const [across, down, turn, scale, draw] of wide ? WIDE : UPRIGHT) {
    r3.push();
    if (wide) r3.translate(across + Math.sign(across) * w, -0.05, d + down);
    else r3.translate(across * w, -0.05, down < 0 ? down * size - d : down * size + d);
    r3.rotateY(turn);
    r3.scale(scale * (wide ? 1 : size));
    draw(r3);
    r3.pop();
  }
  // Dunes, low and wide, so that the sand is not one plain.
  r3.material('earth', 6);
  for (const [x, z, reach] of DUNES) {
    r3.push();
    r3.translate(Math.sign(x) * w + x, -0.12, z);
    r3.scale(reach, 0.2, reach * 0.62);
    r3.mesh(mound(), 0, 0, 0, DUNE);
    r3.pop();
  }
  // The steps of somebody who has gone by in front of the rows.
  for (let i = 0; i < 26; i++) {
    r3.push();
    r3.translate(-w - 5 + i * 0.62, -0.047, d + 0.95 + Math.sin(i * 0.35) * 0.3 + (i & 1) * 0.26);
    r3.rotateY(-0.12);
    r3.scale(0.17, 0.012, 0.085);
    r3.mesh(round(), 0, 0, 0, HOLLOW);
    r3.pop();
  }
}
const DUNE = hex(0xf0d9a6);
const DUNES = [[-3.4, 0.4, 2.2], [-1.9, 3.3, 1.7], [3, 1.9, 2.3], [5.4, -2.6, 1.3], [-4.6, -1.6, 1.6], [4.8, 3.6, 2]] as const;
const mound = once(() => lathe([[0, 0], [1, 0], [0.72, 0.5], [0.36, 0.88], [0, 1]], 14));

function drawTowel(r3: Renderer3D): void {
  r3.material('felt');
  for (let i = 0; i < 7; i++) r3.box(0, 0.03, (i - 3) * 0.32, 1.25, 0.05, 0.32, [BLUE, WHITE, YELLOW][i % 3], 0);
  r3.box(0, 0.1, -0.86, 0.8, 0.14, 0.36, WHITE, 0.06);
}
function drawBall(r3: Renderer3D): void {
  r3.material('enamel');
  r3.sphere(0, 0.36, 0, 0.36, WHITE);
  for (let i = 0; i < 3; i++) {
    r3.push();
    r3.translate(0, 0.36, 0);
    r3.rotateY(i * 1.047 + 0.3);
    r3.rotateX(0.5);
    r3.scale(0.365, 0.365, 0.16);
    r3.sphere(0, 0, 0, 1, [RED, BLUE, YELLOW][i]);
    r3.pop();
  }
}
function drawGrass(r3: Renderer3D): void {
  r3.material('leaf');
  for (let i = 0; i < 14; i++) {
    r3.push();
    r3.rotateY(i * 2.4);
    r3.translate(0, 0, 0.05 + (i % 4) * 0.07);
    r3.rotateX(0.18 + (i % 5) * 0.13);
    r3.box(0, 0.3, 0, 0.045, 0.62 + (i % 3) * 0.14, 0.02, GRASS[i % 3], 0);
    r3.pop();
  }
}
const GRASS = [hex(0x7f9c4a), hex(0x9db45c), hex(0x5f8446)];
function drawRocks(r3: Renderer3D): void {
  r3.material('stone', 5);
  for (const [x, z, reach] of [[0, 0, 0.42], [0.5, 0.18, 0.28], [-0.42, 0.22, 0.24]] as const) {
    r3.push();
    r3.translate(x, -0.06, z);
    r3.scale(reach, reach * 0.7, reach * 0.8);
    r3.mesh(round(), 0, 0, 0, ROCK);
    r3.pop();
  }
}
function drawKite(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.5) * 0.25, 1.1 + Math.sin(time * 0.8) * 0.12, 0);
  r3.rotateX(-0.7);
  r3.rotateZ(0.35 + Math.sin(time * 0.9) * 0.12);
  r3.material('sail');
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.scale(i % 2 ? -1 : 1, i > 1 ? -1.5 : 1, 1);
    r3.mesh(quarter(), 0, 0, 0, i === 0 || i === 3 ? RED : YELLOW);
    r3.pop();
  }
  for (let i = 1; i < 6; i++) r3.box(Math.sin(i * 1.3 + time * 1.6) * 0.09, -0.75 - i * 0.17, 0, 0.13, 0.07, 0.02, i % 2 ? BLUE : WHITE, 0);
}
const quarter = once(() => plate([[0, 0], [0.42, 0], [0, 0.5]], 0.03, 0.005));
function drawTurtle(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.25) * 0.3, 0, 0);
  r3.material('ceramic');
  r3.push();
  r3.scale(0.42, 0.3, 0.36);
  r3.mesh(round(), 0, 0.12, 0, SHELL);
  r3.scale(0.62, 1.12, 0.62);
  r3.mesh(round(), 0, 0.14, 0, GRASS[0]);
  r3.pop();
  for (const way of [-1, 1]) for (const side of [-1, 1]) {
    r3.push();
    r3.translate(way * 0.27, 0.05, side * 0.3);
    r3.rotateY(way * side * (0.6 + Math.sin(time * 1.6 + way + side) * 0.2));
    r3.box(0, 0, 0, 0.13, 0.05, 0.3, GRASS[1], 0.02);
    r3.pop();
  }
  r3.push();
  r3.translate(0.5, 0.1, 0);
  r3.scale(0.15, 0.15, 0.12);
  r3.mesh(round(), 0, 0, 0, GRASS[1]);
  r3.pop();
  for (const side of [-1, 1]) r3.sphere(0.58, 0.2, side * 0.08, 0.025, INK);
}
const SHELL = hex(0x6d6a34);

function drawBucket(r3: Renderer3D): void {
  r3.material('enamel');
  r3.push();
  r3.scale(0.3, 0.46, 0.3);
  r3.mesh(cup(), 0, 0, 0, RED);
  r3.pop();
  r3.cylinder(0, 0.36, 0, 0.26, 0.04, SAND);
  r3.box(0.52, 0.03, 0.1, 0.07, 0.05, 0.5, YELLOW, 0.02);
  r3.box(0.52, 0.04, -0.28, 0.24, 0.05, 0.3, YELLOW, 0.06);
}
function drawCastle(r3: Renderer3D): void {
  r3.material('earth', 8);
  r3.box(0, 0.16, 0, 1, 0.36, 0.7, BED, 0.04);
  for (const [x, z, tall] of [[-0.48, 0.3, 0.62], [0.48, 0.3, 0.62], [-0.48, -0.32, 0.62], [0.48, -0.32, 0.62], [0, -0.05, 0.95]] as const) {
    r3.cylinder(x, tall / 2, z, 0.17, tall, BED);
    r3.cone(x, tall + 0.13, z, 0.21, 0.28, HOLLOW);
  }
  r3.box(0, 0.12, 0.36, 0.2, 0.26, 0.03, WET_HOLLOW, 0);
  r3.material('matte');
  r3.box(0, 1.34, -0.05, 0.025, 0.34, 0.025, TRUNK, 0);
  r3.box(0.12, 1.43, -0.05, 0.22, 0.13, 0.02, RED, 0);
}
function drawParasol(r3: Renderer3D): void {
  r3.material('wood');
  r3.rotateZ(-0.16);
  r3.cylinder(0, 0.75, 0, 0.035, 1.5, WHITE);
  r3.material('sail');
  for (let i = 0; i < 8; i++) {
    r3.push();
    r3.rotateY(i * 0.7854);
    r3.translate(0, 1.44, 0.4);
    r3.rotateX(0.42);
    r3.box(0, 0, 0, 0.62, 0.035, 0.86, i % 2 ? WHITE : BLUE, 0);
    r3.pop();
  }
  r3.sphere(0, 1.65, 0, 0.06, RED);
}
function drawCrab(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.7) * 0.18, 0, 0);
  r3.material('enamel');
  r3.push();
  r3.scale(0.26, 0.22, 0.19);
  r3.mesh(round(), 0, 0.15, 0, RED);
  r3.pop();
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 3; leg++) r3.box(side * 0.3, 0.05, -0.08 + leg * 0.1, 0.2, 0.035, 0.035, RED, 0);
    r3.push();
    r3.translate(side * 0.3, 0.12 + Math.max(0, Math.sin(time * 2.2 + side)) * 0.07, 0.2);
    r3.scale(0.11, 0.12, 0.13);
    r3.mesh(round(), 0, 0, 0, RED);
    r3.pop();
    r3.cylinder(side * 0.08, 0.27, 0.1, 0.015, 0.12, RED);
    r3.sphere(side * 0.08, 0.34, 0.1, 0.045, WHITE);
    r3.sphere(side * 0.08, 0.35, 0.135, 0.024, INK);
  }
}
function drawBoat(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.16) * 0.5, 0.02 + Math.sin(time * 1.3) * 0.03, 0);
  r3.rotateZ(Math.sin(time * 1.1) * 0.05);
  r3.material('wood');
  r3.box(0, 0.12, 0, 1.1, 0.2, 0.36, RED, 0.08);
  r3.box(0, 0.235, 0, 1.14, 0.04, 0.4, WHITE, 0.02);
  r3.cylinder(0, 0.8, 0, 0.022, 1.2, TRUNK);
  r3.material('sail');
  r3.mesh(sail(), 0.04, 0.32, 0, WHITE);
  r3.mesh(jib(), -0.04, 0.36, 0, YELLOW);
}
const sail = once(() => plate([[0, 0], [0.55, 0], [0, 1.02]], 0.03, 0.005));
const jib = once(() => plate([[0, 0], [0, 0.82], [-0.42, 0]], 0.03, 0.005));
function drawLighthouse(r3: Renderer3D): void {
  r3.material('stone', 2);
  for (const [x, z, reach] of [[0, 0, 0.7], [-0.6, 0.15, 0.4], [0.55, 0.2, 0.45]] as const) {
    r3.push();
    r3.translate(x, -0.12, z);
    r3.scale(reach, reach * 0.6, reach * 0.8);
    r3.mesh(round(), 0, 0, 0, ROCK);
    r3.pop();
  }
  r3.material('enamel');
  for (let i = 0; i < 4; i++) r3.cylinder(0, 0.45 + i * 0.34, 0, 0.27 - i * 0.03, 0.34, i % 2 ? WHITE : RED);
  r3.push();
  r3.glow(1);
  r3.cylinder(0, 1.76, 0, 0.13, 0.2, LAMP);
  r3.halo(0, 1.76, 0, r3.theme.dark ? 2.6 : 1.3, GLOW);
  r3.pop();
  r3.cone(0, 1.96, 0, 0.2, 0.22, RED);
}
/** On the strip between the rows and the water, then on the sea. On a screen held flat: how far from the side of the rows, how far down, and its size. */
const GIFTS: readonly (readonly [x: number, z: number, turn: number, draw: (r3: Renderer3D, time: number) => void, side: number, along: number, own: number])[] = [
  [-1.5, -0.55, 0.3, drawKite, -1.9, 0.75, 0.8], [0.4, -0.8, 0.2, drawCastle, 1.35, 1.1, 0.95], [2.7, -0.95, 0.5, drawTurtle, -1.5, 2, 0.9], [1.65, -0.45, -0.2, drawCrab, 1.1, 2.3, 1],
  [-0.9, -2.9, 0.25, drawBoat, 0, -0.9, 0.5], [2.4, -3, 0, drawLighthouse, 1.5, -0.95, 0.5],
];

/** Held flat: from the side of the tray and from its near edge. Upright: across, in halves of the tray, and from its far or its near edge. Then the way it is turned, and its size. */
type Thing = readonly [across: number, down: number, turn: number, scale: number, draw: (r3: Renderer3D) => void];
const WIDE: readonly Thing[] = [
  [2.5, -4.1, -0.28, 1.05, drawTowel], [3.9, -4.6, 0.2, 1.25, drawParasol], [1.5, -2.2, 0.4, 0.95, drawBucket], [3.4, 0.35, 0.4, 0.95, drawBall], [1.6, 0.4, 0.1, 1, drawGrass], [5, -2.4, 0, 1.1, drawGrass],
  [-4.4, -3.7, 0, 1.1, drawGrass], [-1.2, 0.5, 0, 0.9, drawGrass], [-2.6, -5.2, 0, 0.9, drawRocks], [-3.6, 0.6, 0.5, 1, drawRocks],
];
const UPRIGHT: readonly Thing[] = [
  [-0.86, -0.62, 0.2, 0.72, drawParasol], [-0.62, 3.6, 0.3, 0.8, drawBucket], [0.5, 3.62, 1.45, 0.75, drawTowel], [-0.12, 3.6, 0.4, 0.7, drawBall], [1.02, 3.5, 0, 0.9, drawGrass], [-1.04, 3.4, 0, 0.9, drawGrass], [1.06, 1.2, 0, 0.7, drawRocks],
  [-0.8, 5.6, 0, 1, drawGrass], [0.7, 6, 0, 0.9, drawRocks],
];

export const solid: Solid<Code> = {
  tallest: 0.5,
  look,
  draw(r3, sheet) {
    drawAround(r3, sheet);
    drawRows(r3, sheet);
    drawSolidMarks(r3, sheet, (at) => (sheet.values[at] >= 0 ? 0.05 : 0.03), -1);
  },
};
