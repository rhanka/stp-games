/** A model town on its square: houses of one to six floors, a bird on a post at the end of each street, and what comes behind, town after town. */
import { hex } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Sheet } from '../../grids/game';
import type { Board } from '../../grids/layout';
import { drawSolidMarks } from '../../grids/marks';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { See, Solid } from '../../grids/solid';
import { BIRDS, DOOR, type Feather, INK, isLit, LIT, PANE, perchOf, TERRACE, TRIMS, WALLS, WHITE } from './houses';
import type { Town } from './rules';
import { BOLD, drawNotes, drawSign, hopOf, NOTE_STEP, signOf } from './view';

const FLOOR = 0.155;
/** Of the signs, above the ground. */
const SIGN = 0.42;
const JOINT = hex(0x6f6259);
/** Of the slabs of the square: no two side by side are alike. */
const SLABS = [hex(0xa08c7a), hex(0x94826f), hex(0xab9683), hex(0x9a8476), hex(0x8c7d70)];
const EARTH = hex(0x5d4332);
const FLOWERS = [hex(0xe2574c), hex(0xf2b632), hex(0xf3ece0), hex(0xc05fa0)];
const LAWN = hex(0x6f9650);
const STREET = hex(0x8c92a6);
const KERB = hex(0xe8e4dc);
const PLOTS = [hex(0x9dba7c), hex(0x8dac6c)];
const POST = hex(0x494f63);
const STONE = hex(0xd8d2c8);
const WATER = hex(0x5cc4dc);
const TRUNK = hex(0x71513a);
const CROWNS = [hex(0x6fa04a), hex(0x8ab250), hex(0x5c9158)];
const RED = hex(0xd9483b);
const CREAM = hex(0xf6ead2);
const FAR = [hex(0xe6c4b4), hex(0xd9cfae), hex(0xb9ccc9), hex(0xc3bcd9)];
const FAR_ROOF = [hex(0xa86a5c), hex(0x8b7f6a), hex(0x64808a), hex(0x786f9c)];
const HALO: Color = [1, 0.75, 0.35, 0.34];

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const round = once(() => lathe([[0, 0], [0.7, 0.08], [1, 0.45], [0.78, 0.85], [0, 1]], 10));
const basin = once(() => lathe([[0, 0], [0.86, 0], [1, 0.3], [0.88, 0.3], [0.8, 0.12], [0, 0.12]], 14));
const envelope = once(() => lathe([[0.12, 0], [0.62, 0.42], [0.8, 0.95], [0.62, 1.42], [0, 1.62]], 12));

function look({ dark }: Theme, { halfWidth, halfDepth }: Board): SceneLook {
  return { mood: dark ? NIGHT : MORNING, whole: true, stage: { min: [-halfWidth - 4, -0.3, -halfDepth - 6], max: [halfWidth + 4, 3, halfDepth + 2] } };
}
const MORNING = { ...DAYLIGHT, key: { ...DAYLIGHT.key, color: [2.15, 1.88, 1.5] as const }, sky: [0.5, 0.54, 0.72] as const };

function drawHouse(r3: Renderer3D, height: number, at: number, lit: boolean, grown: number): void {
  const tall = FLOOR * (height + 1);
  const trim = TRIMS[height];
  r3.push();
  r3.scale(1, grown, 1);
  r3.material('matte');
  r3.box(0, tall / 2, 0, 0.68, tall, 0.68, WALLS[height], 0);
  r3.box(0, tall + 0.02, 0, 0.75, 0.05, 0.75, trim, 0);
  r3.box(0, tall + 0.035, 0, 0.64, 0.04, 0.64, TERRACE, 0);
  // A chimney, or a small garden, at the back of the roof.
  if (at % 3) r3.box(-0.26 + (at % 2) * 0.5, tall + 0.11, -0.26, 0.11, 0.18, 0.11, trim, 0);
  else {
    r3.material('leaf', at);
    r3.box(0.18, tall + 0.09, -0.28, 0.26, 0.09, 0.07, CROWNS[at % 2], 0);
  }
  r3.material('matte');
  r3.box(0, 0.055, 0.335, 0.11, 0.11, 0.03, DOOR, 0);
  r3.material(lit ? 'matte' : 'glass');
  r3.push();
  if (lit) r3.glow(0.85);
  // Each bar goes through the house: a window on both sides.
  for (let floor = 0; floor <= height; floor++) for (const way of [-1, 1]) {
    r3.box(way * 0.2, FLOOR * (floor + 0.52), 0, 0.13, 0.08, 0.696, lit ? LIT : PANE, 0);
    r3.box(0, FLOOR * (floor + 0.52), way * 0.17, 0.696, 0.08, 0.13, lit ? LIT : PANE, 0);
  }
  r3.pop();
  r3.pop();
}

/** Looks along +x. */
function drawBird(r3: Renderer3D, { back, chest, beak }: Feather, nod: number): void {
  r3.material('fur');
  r3.push();
  r3.scale(0.17, 0.2, 0.13);
  r3.mesh(round(), 0, 0, 0, back);
  r3.pop();
  r3.push();
  r3.translate(0.06, 0.015, 0);
  r3.scale(0.12, 0.15, 0.105);
  r3.mesh(round(), 0, 0, 0, chest);
  r3.pop();
  r3.push();
  r3.translate(-0.18, 0.12, 0);
  r3.rotateZ(-0.35);
  r3.box(0, 0, 0, 0.17, 0.025, 0.09, back, 0);
  r3.pop();
  r3.push();
  r3.translate(0.08, 0.17, 0);
  r3.rotateZ(-nod * 0.5);
  r3.push();
  r3.scale(0.1, 0.17, 0.1);
  r3.mesh(round(), 0, 0, 0, back);
  r3.pop();
  r3.material('satin');
  r3.push();
  r3.translate(0.12, 0.08, 0);
  r3.rotateZ(-Math.PI / 2);
  r3.cone(0, 0, 0, 0.03, 0.09, beak);
  r3.pop();
  for (const side of [-1, 1]) r3.box(0.06, 0.1, side * 0.075, 0.03, 0.03, 0.03, INK, 0);
  r3.pop();
}

function drawTown(r3: Renderer3D, sheet: Sheet<Town>): void {
  const { board, puzzle, values, since, right, finish, time } = sheet;
  const { columns, birds } = puzzle;
  const calm = r3.reducedMotion;
  const middle = board.x((columns - 1) / 2);
  const deep = board.z((columns - 1) / 2);
  r3.material('stone', 2);
  r3.box(middle, -0.07, deep, columns + 0.34, 0.12, columns + 0.34, KERB, 0.04);
  r3.box(middle, -0.035, deep, columns + 0.14, 0.08, columns + 0.14, STREET, 0);
  for (let at = 0; at < values.length; at++) {
    const [column, row] = [at % columns, Math.floor(at / columns)];
    r3.push();
    r3.translate(board.x(column), 0, board.z(row));
    r3.material('grass', at);
    r3.box(0, 0, 0, 0.86, 0.05, 0.86, PLOTS[(column + row) % 2], 0);
    if (values[at] >= 0) {
      const lit = isLit(sheet, at);
      const time = since[at] * 2.6;
      // It comes up from the ground, a little too far.
      const grown = calm || time > 1 ? 1 : 1 - (1 - time) ** 2 * Math.cos(time * 5.5);
      r3.translate(0, 0.02 + hopOf(finish, column + row, calm) * 0.1, 0);
      drawHouse(r3, values[at], at, lit, Math.max(0.05, grown));
      if (lit) r3.halo(0, 0.16, 0.3, finish >= 0 || r3.theme.dark ? 1.1 : 0.7, HALO);
    }
    r3.pop();
  }
  for (let bird = 0; bird < birds.length; bird++) {
    if (!birds[bird]) continue;
    const [column, row, way] = perchOf(columns, bird);
    const glad = right[bird >> 1];
    const hop = calm ? 0 : finish >= 0 ? hopOf(finish, bird, calm) : glad >= 0 && glad < 1 ? Math.abs(Math.sin(glad * 9)) * (1 - glad) : 0;
    r3.push();
    r3.translate(board.x(column), 0, board.z(row));
    r3.material('steel');
    r3.cylinder(0, SIGN / 2 - 0.04, 0, 0.035, SIGN, POST);
    r3.translate(0, SIGN + 0.17 + hop * 0.22, -0.16);
    r3.rotateY((-way * Math.PI) / 2);
    r3.scale(1.25);
    drawBird(r3, BIRDS[bird % BIRDS.length], calm ? 0 : Math.max(0, Math.sin(time * 1.4 + bird * 2.3) - 0.8) * 3);
    r3.pop();
  }
}

function drawTree(r3: Renderer3D, kind: number): void {
  r3.material('wood', kind);
  r3.cylinder(0, 0.2, 0, 0.05, 0.4, TRUNK);
  r3.material('leaf', kind);
  r3.sphere(0, 0.62, 0, 0.3, CROWNS[kind % 3]);
}

/** The square, the park and the old town behind. The things keep their size on the screen, whatever the town. */
function drawAround(r3: Renderer3D, { board: { halfWidth: w, halfDepth: d }, gifts, time }: Sheet<Town>): void {
  const calm = r3.reducedMotion;
  const night = r3.theme.dark;
  const wide = r3.width > r3.height;
  const size = w / 3.4;
  r3.material('stone', 1);
  r3.box(0, -0.42, 0, 90, 0.6, 70, JOINT, 0);
  // Rows of slabs, each one shifted from the next. The town hides those under it.
  for (let row = 0; row < 19; row++) for (let i = -8; i <= 8; i++) {
    const [x, z] = [i * 1.5 + (row & 1) * 0.75, -d - 1.6 + row * 0.86];
    if (Math.abs(x) < w - 1.6 && Math.abs(z) < d - 1.3) continue;
    r3.box(x, -0.125, z, 1.44, 0.05, 0.8, SLABS[(i * 3 + row * 2 + 40) % 5], 0);
  }
  for (const way of [-1, 1]) {
    for (const z of [-d + 0.6, d - 0.9]) drawBed(r3, way * (w + 3.3), z, 1.7, 1.2, way + 1);
    drawBed(r3, way * (w * 0.5 + 0.2), d + 2.9, w * 0.72, 0.8, way + 2);
  }
  r3.push();
  r3.translate(0, -0.1, -d);
  if (!wide) r3.scale(size);
  r3.material('grass');
  r3.box(0, -0.04, -8.7, 90, 0.1, 15, LAWN, 0);
  for (let i = -5; i <= 5; i++) {
    const kind = (i * i + 3) % 4;
    const tall = 1.5 + ((i * 7 + 50) % 5) * 0.28;
    r3.push();
    r3.translate(i * 1.5, 0, -4.4 - (i & 1) * 0.5);
    r3.material('matte');
    r3.box(0, tall / 2, 0, 1.3, tall, 1, FAR[kind], 0);
    r3.push();
    r3.translate(0, tall, 0);
    r3.scale(1, 0.62, 0.9);
    r3.rotateY(Math.PI / 4);
    r3.cone(0, 0.36, 0, 0.86, 0.75, FAR_ROOF[kind]);
    r3.pop();
    if (night) r3.glow(0.8);
    for (const x of [-0.32, 0.32]) for (let y = tall - 0.35; y > 0.3; y -= 0.45) r3.box(x, y, 0.51, 0.2, 0.24, 0.02, night && (i + Math.round(y * 9)) % 3 ? LIT : PANE, 0);
    r3.pop();
  }
  for (let i = 0; i < 9; i++) {
    r3.push();
    r3.translate(-6.1 + i * 1.5, 0, -1.75 + (i & 1) * 0.16);
    r3.scale(0.85 + (i % 3) * 0.12);
    drawTree(r3, i);
    r3.pop();
  }
  r3.pop();
  if (gifts <= 0) return;
  r3.push();
  r3.translate(0, -0.1, -d);
  GIFTS.slice(0, gifts).forEach(([x, z, draw, side, along, own]) => {
    r3.push();
    if (wide) r3.translate(side ? Math.sign(side) * w + side : 0, 0, along);
    else r3.translate(x * size, 0, z * size);
    r3.scale(wide ? own : size);
    draw(r3, calm ? 0 : time);
    r3.pop();
  });
  r3.pop();
}

/** Earth in a kerb of stone, a low hedge and its flowers. */
function drawBed(r3: Renderer3D, x: number, z: number, wide: number, deep: number, kind: number): void {
  r3.push();
  r3.translate(x, -0.1, z);
  r3.material('stone', 4);
  r3.box(0, 0.06, 0, wide, 0.14, deep, KERB, 0.02);
  r3.material('earth');
  r3.box(0, 0.09, 0, wide - 0.16, 0.12, deep - 0.16, EARTH, 0);
  r3.material('leaf', kind);
  const across = Math.floor((wide - 0.2) / 0.32);
  for (let i = 0; i < across; i++) for (let k = 0; k < 2; k++) {
    const at = i * 2 + k;
    r3.push();
    r3.translate((i - (across - 1) / 2) * 0.32, 0.12, (k - 0.5) * deep * 0.42);
    r3.scale(0.17, 0.2 + (at % 3) * 0.04, 0.17);
    r3.mesh(round(), 0, 0, 0, CROWNS[at % 3]);
    r3.pop();
    r3.box((i - (across - 1) / 2) * 0.32 + 0.05, 0.33 + (at % 3) * 0.04, (k - 0.5) * deep * 0.42 + 0.05, 0.1, 0.06, 0.1, FLOWERS[(at + kind) % 4], 0);
  }
  r3.pop();
}

function drawFountain(r3: Renderer3D, time: number): void {
  r3.material('stone', 3);
  r3.push();
  r3.scale(0.5, 0.6, 0.5);
  r3.mesh(basin(), 0, 0, 0, STONE);
  r3.pop();
  r3.cylinder(0, 0.25, 0, 0.06, 0.5, STONE);
  r3.push();
  r3.translate(0, 0.44, 0);
  r3.scale(0.24, 0.32, 0.24);
  r3.mesh(basin(), 0, 0, 0, STONE);
  r3.pop();
  r3.material('water');
  r3.cylinder(0, 0.13, 0, 0.42, 0.02, WATER);
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) {
    // Drops that fall from the upper bowl.
    const t = (time * 0.9 + k / 3 + i * 0.13) % 1;
    r3.push();
    r3.rotateY(i * 0.7854);
    r3.translate(0, 0.62 + t * 0.35 - t * t * 0.8, 0.05 + t * 0.32);
    r3.scale(0.03);
    r3.mesh(round(), 0, 0, 0, WATER);
    r3.pop();
  }
}
function drawTram(r3: Renderer3D, time: number): void {
  r3.material('steel');
  for (const z of [-0.14, 0.14]) r3.box(0, 0.015, z, 40, 0.02, 0.03, POST, 0);
  r3.translate(time ? Math.sin(time * 0.17) * 3.2 : -0.8, 0, 0);
  r3.material('enamel');
  r3.box(0, 0.2, 0, 1.5, 0.22, 0.36, RED, 0.05);
  r3.box(0, 0.42, 0, 1.46, 0.24, 0.34, CREAM, 0.05);
  r3.box(0, 0.57, 0, 1.54, 0.06, 0.38, RED, 0.02);
  if (r3.theme.dark) r3.glow(0.8);
  for (let i = -2; i <= 2; i++) r3.box(i * 0.28, 0.43, 0, 0.2, 0.15, 0.36, r3.theme.dark ? LIT : PANE, 0);
}
function drawClock(r3: Renderer3D, time: number): void {
  r3.material('stone', 7);
  r3.box(0, 0.85, 0, 0.5, 1.7, 0.5, CREAM, 0.02);
  r3.box(0, 1.72, 0, 0.62, 0.08, 0.62, STONE, 0);
  r3.box(0, 0.12, 0, 0.6, 0.24, 0.6, STONE, 0);
  r3.push();
  r3.translate(0, 1.76, 0);
  r3.rotateY(Math.PI / 4);
  r3.cone(0, 0.32, 0, 0.42, 0.64, FAR_ROOF[2]);
  r3.pop();
  r3.push();
  r3.translate(0, 1.4, 0.25);
  r3.rotateX(Math.PI / 2);
  if (r3.theme.dark) r3.glow(0.7);
  r3.cylinder(0, 0.01, 0, 0.2, 0.03, WHITE);
  for (const [turn, long] of [[time * 0.4, 0.15], [time * 0.033 + 2, 0.1]] as const) {
    r3.push();
    r3.rotateY(-turn);
    r3.box(0, 0.035, -long / 2, 0.025, 0.01, long, INK, 0);
    r3.pop();
  }
  r3.pop();
}
function drawMill(r3: Renderer3D, time: number): void {
  r3.material('grass');
  r3.push();
  r3.scale(1, 0.35, 0.7);
  r3.mesh(round(), 0, 0, 0, LAWN);
  r3.pop();
  r3.material('matte');
  for (let i = 0; i < 3; i++) r3.cylinder(0, 0.45 + i * 0.3, 0, 0.29 - i * 0.045, 0.31, WHITE);
  r3.cone(0, 1.34, 0, 0.27, 0.3, FAR_ROOF[0]);
  r3.translate(0, 1.14, 0.26);
  r3.rotateZ(time * 0.6 + 0.4);
  r3.material('wood');
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.rotateZ((i * Math.PI) / 2);
    r3.box(0, 0.36, 0, 0.03, 0.7, 0.03, TRUNK, 0);
    r3.box(0.07, 0.42, 0, 0.12, 0.52, 0.015, CREAM, 0);
    r3.pop();
  }
}
function drawWheel(r3: Renderer3D, time: number): void {
  r3.material('steel');
  for (const way of [-1, 1]) {
    r3.push();
    r3.rotateZ(way * 0.3);
    r3.box(0, 0.6, 0, 0.05, 1.25, 0.05, POST, 0);
    r3.pop();
  }
  r3.translate(0, 1.18, 0);
  r3.material('enamel');
  for (let i = 0; i < 10; i++) {
    const angle = i * 0.6283 + time * 0.22;
    r3.push();
    r3.rotateZ(angle);
    r3.box(0.46, 0, 0, 0.92, 0.022, 0.022, WHITE, 0);
    r3.translate(0.9, 0, 0);
    r3.box(0, 0.28, 0, 0.035, 0.6, 0.035, RED, 0);
    r3.rotateZ(-angle);
    r3.box(0, -0.11, 0, 0.2, 0.19, 0.2, WALLS[i % 6], 0.03);
    r3.pop();
  }
}
function drawBalloon(r3: Renderer3D, time: number): void {
  r3.translate(Math.sin(time * 0.23) * 0.3, 1.1 + Math.sin(time * 0.6) * 0.12, 0);
  r3.material('sail');
  r3.push();
  r3.scale(0.72);
  r3.mesh(envelope(), 0, 0.3, 0, RED);
  r3.pop();
  r3.cylinder(0, 0.9, 0, 0.583, 0.13, CREAM);
  r3.material('straw');
  r3.box(0, 0, 0, 0.22, 0.17, 0.22, TRUNK, 0.02);
  for (const x of [-0.09, 0.09]) for (const z of [-0.09, 0.09]) r3.box(x, 0.16, z, 0.012, 0.2, 0.012, INK, 0);
}
/** Behind the town. On a screen held flat: how far from the side of the town, how far down, and its size. */
const GIFTS: readonly (readonly [x: number, z: number, draw: (r3: Renderer3D, time: number) => void, side: number, along: number, own: number])[] = [
  [-1.3, -0.75, drawFountain, -1.6, 2.35, 1.1], [0, -1.35, drawTram, 0, -0.62, 0.9], [2.1, -0.85, drawClock, -0.9, 1, 0.8],
  [-3, -2.4, drawMill, -2.35, 0.85, 0.75], [0.75, -2.7, drawWheel, 1.5, 0.65, 0.75], [2.9, -2.6, drawBalloon, 1.4, 2.6, 0.7],
];

const SIDES = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
/** The highest and the lowest of its sides on the screen. */
function edgesOf(see: See, x: number, height: number, z: number, half: number): [top: number, bottom: number] {
  const ys = SIDES.map(([across, down]) => see(x + across * half, height, z + down * half).y);
  return [Math.min(...ys), Math.max(...ys)];
}

export const solid: Solid<Town> = {
  tallest: 1.1,
  // Higher than over the other grids: the plot behind a tall house has to show its notes.
  pitch: (68 * Math.PI) / 180,
  look,
  draw(r3, sheet) {
    drawAround(r3, sheet);
    drawTown(r3, sheet);
    drawSolidMarks(r3, sheet, () => 0.03);
  },
  over(r, sheet, see, least) {
    const { board, values, without, puzzle: { columns, birds }, since, finish } = sheet;
    if (finish < 0) for (let at = 0; at < values.length; at++) {
      const value = values[at];
      const [column, row] = [board.x(at % columns), board.z(Math.floor(at / columns))];
      if (value >= 0) {
        if (since[at] < 0.35 && !r.reducedMotion) continue;
        const { x, y, unit } = see(column, 0.08 + FLOOR * (value + 1), row + 0.05);
        r.text(String(value + 1), x, y, Math.max(13, unit * 0.44), INK, BOLD);
      } else if (without[at]) {
        const [top, foot] = edgesOf(see, column, 0.03, row, 0.43);
        let bottom = foot;
        // The roof of a tall house hides the foot of the plot behind it. Which one is in front depends on how the town is turned.
        for (const [across, down] of SIDES) {
          const [other, beside] = [at + across + down * columns, (at % columns) + across];
          if (beside < 0 || beside >= columns || !(values[other] >= 0)) continue;
          if (see(column + across, 0.03, row + down).y < foot) continue;
          const [roof] = edgesOf(see, column + across, FLOOR * (values[other] + 1) + 0.05, row + down, 0.375);
          if (roof > top) bottom = Math.min(bottom, roof);
        }
        const { x, unit } = see(column, 0.03, row);
        drawNotes(r, without[at], columns, x, top, bottom, unit * NOTE_STEP, Math.max(least, unit * 0.31), INK);
      }
    }
    for (let bird = 0; bird < birds.length; bird++) {
      if (!birds[bird]) continue;
      const [column, row] = perchOf(columns, bird);
      const { x, y, unit } = see(board.x(column), SIGN, board.z(row));
      drawSign(r, signOf(sheet, bird), birds[bird], x, y, unit * 0.22);
    }
  },
};
