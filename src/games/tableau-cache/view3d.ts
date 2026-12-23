/** The workshop of a maker of mosaics: a heavy tray on a workbench, bowls of tiles, and the last picture found, in its frame. */
import type { Color, Theme } from '../../gl/types';
import { DAY, EVENING } from '../../gl3d/moods';
import { drawBooks, drawCup, drawLamp, PLANKS, WOODS } from '../../gl3d/places/table';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Sheet } from '../../grids/game';
import type { Board } from '../../grids/layout';
import { drawSolidMarks, solidFrame, WRONG } from '../../grids/marks';
import type { Solid } from '../../grids/solid';
import { keptFor } from '../../grids/zones';
import { SIGNAL } from '../../gl3d/places/table';
import { OUT, type Picture, TILE } from './rules';
import { bowlsOf, FLYING, FLYING_TONES, flyingAt, glazeOf, shineOf, shownPicture, toneOf, TONES, turnOf } from './tones';
import { blockOf, GOLD, HOOK, INK, JOINT, MORTAR, numbersOf, PLATE, roomFor } from './view';

const BENCH = -0.55;
const TILE_TALL = 0.2;
const HOOK_SIZE = 0.34;
const CROSS: Color = [0.42, 0.33, 0.2, 1];
const CLAY: Color = [0.74, 0.42, 0.28, 1];
const LEAF: Color = [0.3, 0.52, 0.24, 1];
const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const bowl = once(() => lathe([[0, 0], [0.62, 0], [0.66, 0.08], [0.95, 0.3], [1.12, 0.62], [1.14, 0.68], [1.06, 0.68], [0.9, 0.36], [0.6, 0.18], [0, 0.16]], 26));
const pot = once(() => lathe([[0, 0], [0.5, 0], [0.54, 0.06], [0.62, 0.95], [0.7, 0.98], [0.7, 1.12], [0.6, 1.12], [0.55, 0.9], [0, 0.88]], 22));

function look(theme: Theme, board: Board): SceneLook {
  const { halfWidth, halfDepth } = board;
  return { mood: theme.dark ? EVENING : DAY, whole: true, stage: { min: [-halfWidth - 4, BENCH, -halfDepth - 1.7 * halfWidth], max: [halfWidth + 4, 3.2, halfDepth + 2] } };
}

/** Of a cell, whatever lies on it. */
const heightOf = ({ values }: Sheet<Picture>) => (at: number) => (values[at] === TILE ? TILE_TALL : 0.03);

function drawTray(r3: Renderer3D, sheet: Sheet<Picture>): void {
  const { board, puzzle: { columns, rows, lines }, right, hint, wrong, cursor } = sheet;
  const { halfWidth: w, halfDepth: d } = board;
  r3.push();
  r3.material('varnish', 3);
  r3.box(0, (BENCH - 0.06) / 2, 0, 2 * w, -BENCH - 0.06, 2 * d, WOODS.walnut);
  for (const way of [-1, 1]) {
    r3.material('varnish', 5 + way);
    r3.box(0, -0.18, way * (d + 0.02), 2 * w + 0.36, 0.7, 0.34, WOODS.frame, 0.05);
    r3.material('varnish', 9 + way);
    r3.box(way * (w + 0.02), -0.18, 0, 0.34, 0.7, 2 * d - 0.3, WOODS.frame, 0.05);
  }
  r3.material('stone', 2);
  r3.box(board.x((columns - 1) / 2), -0.04, board.z((rows - 1) / 2), columns + 0.08, 0.08, rows + 0.08, JOINT, 0);
  r3.pop();

  const room = roomFor(columns) - 0.34;
  for (let line = 0; line < lines.length; line++) {
    const row = line < rows;
    const place = row ? line : line - rows;
    const x = row ? board.x(0) - 0.6 - room / 2 : board.x(place);
    const z = row ? board.z(place) : board.z(0) - 0.6 - room / 2;
    const done = right[line] >= 0;
    // It sinks a little when it is right, as a key that was pressed, and shines for a moment.
    const flash = done ? Math.max(0, 1 - right[line] * 1.4) : 0;
    r3.push();
    r3.material(done ? 'enamel' : 'ceramic', line);
    r3.glow(0.5 * flash);
    r3.box(x, done ? -0.03 : 0.02, z, row ? room : 0.92, 0.16, row ? 0.92 : room, done ? GOLD : PLATE, 0.05);
    const marked = wrong?.parts?.includes(line) ? WRONG : hint?.parts?.includes(line) || (cursor >= 0 && lines[line].includes(cursor)) ? SIGNAL : null;
    if (marked) {
      r3.material('matte');
      r3.glow(0.3);
      solidFrame(r3, x, done ? 0.05 : 0.1, z, row ? room : 0.92, row ? 0.92 : room, 0.09, marked, 0.04);
    }
    r3.pop();
    if (done) drawHook(r3, row ? -w - 0.02 : x, row ? z : -d - 0.02);
  }
}

/** On the wood of the tray, at the end of the plate. */
function drawHook(r3: Renderer3D, x: number, z: number): void {
  r3.push();
  r3.translate(x, 0.18, z);
  r3.material('matte');
  for (const [x1, z1, x2, z2] of HOOK) {
    r3.push();
    r3.translate(((x1 + x2) / 2) * HOOK_SIZE, 0, ((z1 + z2) / 2) * HOOK_SIZE);
    r3.rotateY(-Math.atan2(z2 - z1, x2 - x1));
    r3.box(0, 0, 0, (Math.hypot(x2 - x1, z2 - z1) + 0.2) * HOOK_SIZE, 0.03, 0.25 * HOOK_SIZE, PLATE, 0);
    r3.pop();
  }
  r3.pop();
}

function drawCells(r3: Renderer3D, sheet: Sheet<Picture>): void {
  const { board, puzzle, values, before, since } = sheet;
  const { columns } = puzzle;
  const calm = r3.reducedMotion;
  for (let at = 0; at < values.length; at++) {
    const [x, z] = [board.x(at % columns), board.z(Math.floor(at / columns))];
    const turn = turnOf(sheet, at, calm);
    r3.push();
    r3.translate(x, 0, z);
    r3.material('stone', at);
    r3.box(0, 0.01, 0, 0.95, 0.04, 0.95, MORTAR[blockOf(columns, at)], 0);
    const tile = values[at] === TILE;
    if (turn > 0) {
      const open = Math.sin(Math.PI * turn);
      r3.translate(0, TILE_TALL / 2 + 0.03 + open * 0.55, 0);
      r3.rotateX(Math.PI * (turn - 1));
      r3.material('enamel');
      r3.glow(0.75 * shineOf(sheet, at, calm));
      if (tile || turn > 0.5) r3.box(0, 0, 0, 0.92, TILE_TALL, 0.92, turn > 0.5 ? toneOf(puzzle, at) : glazeOf(puzzle, at), 0.05);
    } else if (tile) {
      // It comes down on its bed.
      const fall = calm ? 0 : Math.max(0, 1 - since[at] * 5) ** 2;
      r3.translate(0, TILE_TALL / 2 + 0.03 + fall * 1.1, 0);
      r3.rotateX(fall * 0.5);
      r3.material('enamel');
      r3.box(0, 0, 0, 0.92, TILE_TALL, 0.92, glazeOf(puzzle, at), 0.05);
    } else if (before[at] === TILE && since[at] < 0.16 && !calm) {
      r3.translate(0, 0.2 + since[at] * 6, 0);
      r3.material('enamel');
      r3.scale(1 - since[at] * 5);
      r3.box(0, 0, 0, 0.92, TILE_TALL, 0.92, glazeOf(puzzle, at), 0.05);
    } else if (values[at] === OUT) {
      r3.material('matte');
      for (const way of [-1, 1]) {
        r3.push();
        r3.rotateY((way * Math.PI) / 4);
        r3.box(0, 0.045, 0, 0.5, 0.03, 0.11, CROSS, 0);
        r3.pop();
      }
    }
    r3.pop();
  }
}

const HEAP = 20;
const tilesOf = keptFor(({ solution }: Picture) => solution.reduce((sum, value) => sum + value, 0));
function laidIn({ values }: Sheet<Picture>): number {
  let laid = 0;
  for (let at = 0; at < values.length; at++) if (values[at] === TILE) laid++;
  return laid;
}

/** In the corner of the numbers: the last picture found, seen even where the bench behind is not. */
function drawCorner(r3: Renderer3D, { board, puzzle: { columns } }: Sheet<Picture>, picture: Picture): void {
  const room = roomFor(columns) - 0.4;
  const [x, z, side] = [board.x(0) - 0.6 - room / 2, board.z(0) - 0.6 - room / 2, (room - 0.16) / picture.columns];
  r3.push();
  r3.material('varnish', 3);
  r3.box(x, -0.02, z, room, 0.12, room, WOODS.maple, 0.03);
  r3.material('enamel');
  for (let at = 0; at < picture.tones.length; at++) {
    r3.box(x + ((at % picture.columns) - (picture.columns - 1) / 2) * side, 0.05, z + (Math.floor(at / picture.columns) - (picture.columns - 1) / 2) * side, side, 0.05, side, toneOf(picture, at), 0);
  }
  r3.pop();
}

function drawFlying(r3: Renderer3D, { board, finish, puzzle: { columns, rows } }: Sheet<Picture>): void {
  if (finish < 0 || r3.reducedMotion) return;
  r3.push();
  r3.translate(board.x((columns - 1) / 2), 0.3, board.z((rows - 1) / 2));
  r3.material('enamel');
  for (let i = 0; i < FLYING; i++) {
    const { x, z, up, size, turn } = flyingAt(finish, i, columns);
    if (size === 0) continue;
    r3.push();
    r3.translate(x, up, z);
    r3.rotateY(turn);
    r3.rotateX(turn * 0.8);
    r3.box(0, 0, 0, size, size * 0.3, size, FLYING_TONES[i % FLYING_TONES.length], 0);
    r3.pop();
  }
  r3.pop();
}

/** Small tiles in a bowl, always the same heap. */
function drawBowl(r3: Renderer3D, color: Color, count: number): void {
  r3.material('ceramic');
  r3.mesh(bowl(), 0, 0, 0, PLATE);
  r3.material('enamel');
  for (let i = 0; i < count; i++) {
    const [angle, far] = [i * 2.4, 0.24 * Math.sqrt(i)];
    r3.push();
    r3.translate(Math.sin(angle) * far * 0.8, 0.6 - far * 0.18, Math.cos(angle) * far * 0.8);
    r3.rotateY(i);
    r3.rotateX(0.5 * Math.sin(i * 3));
    r3.box(0, 0, 0, 0.32, 0.1, 0.32, color, 0.02);
    r3.pop();
  }
}

function drawPicture(r3: Renderer3D, picture: Picture): void {
  r3.rotateX(-0.95);
  r3.material('varnish', 4);
  r3.box(0, 1.7, -0.08, 3.5, 3.5, 0.16, WOODS.frame);
  solidFrameUp(r3, 3.5, 0.22);
  r3.material('enamel');
  const count = picture.columns;
  const side = 3.06 / count;
  for (let at = 0; at < count * count; at++) {
    r3.box(((at % count) - (count - 1) / 2) * side, 1.7 - (Math.floor(at / count) - (count - 1) / 2) * side, 0.03, side * 0.94, side * 0.94, 0.06, toneOf(picture, at), 0);
  }
}
function solidFrameUp(r3: Renderer3D, size: number, thick: number): void {
  for (const way of [-1, 1]) {
    r3.box(0, 1.7 + way * (size - thick) / 2, 0.08, size, thick, 0.2, WOODS.maple);
    r3.box(way * (size - thick) / 2, 1.7, 0.08, thick, size - 2 * thick, 0.2, WOODS.maple);
  }
}

/** The tiles of the workshop by colour, in a case that leans at the back of the bench: an upright phone sees it over the board. */
const CASE = ['rrooyyegg', 'pprroyygd', 'vppeeccbb', 'nvvskwcbb', 'nnkkswwcb'];
const [NICHE, LEAN] = [1.5, -0.95];
function drawCase(r3: Renderer3D): void {
  const [columns, rows] = [CASE[0].length, CASE.length];
  const [wide, tall] = [columns * NICHE, rows * NICHE];
  r3.push();
  r3.translate(0, 0.1, -6.1);
  r3.rotateX(LEAN);
  r3.material('varnish', 2);
  r3.box(0, tall / 2, -0.2, wide + 0.3, tall + 0.3, 0.2, WOODS.walnut, 0);
  for (let i = 0; i <= columns; i++) r3.box((i - columns / 2) * NICHE, tall / 2, 0.05, 0.14, tall + 0.3, 0.5, WOODS.maple, 0);
  for (let i = 0; i <= rows; i++) r3.box(0, i * NICHE, 0.05, wide + 0.3, 0.14, 0.46, WOODS.maple, 0);
  r3.material('enamel');
  for (let at = 0; at < columns * rows; at++) {
    const [column, row] = [at % columns, Math.floor(at / columns)];
    const color = TONES[CASE[row][column]];
    for (let i = 0; i < 5; i++) {
      // Never two heaps alike, and always the same ones.
      const [x, y] = [0.3 * Math.cos(i * 2.4 + at) * (i ? 1 : 0), 0.3 * Math.sin(i * 2.4 + at) * (i ? 1 : 0)];
      r3.push();
      r3.translate((column + 0.5 - columns / 2) * NICHE + x, (rows - row - 0.5) * NICHE + y, 0.02 + 0.05 * i);
      r3.rotateZ(i * 1.3 + at);
      r3.box(0, 0, 0, 0.52, 0.52, 0.14, color, 0);
      r3.pop();
    }
  }
  r3.pop();
}

function drawBrushes(r3: Renderer3D): void {
  r3.material('ceramic');
  r3.mesh(pot(), 0, 0, 0, TONES.b);
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.translate(0, 0.5, 0);
    r3.rotateY(i * 1.7);
    r3.rotateX(0.22);
    r3.material('turned', i);
    r3.cylinder(0, 0.9, 0, 0.06, 1.8, WOODS.maple);
    r3.material('brass');
    r3.cylinder(0, 1.85, 0, 0.09, 0.3, WOODS.brass);
    r3.material('fur');
    r3.cone(0, 2.2, 0, 0.12, 0.5, [TONES.r, TONES.k, TONES.y, TONES.g][i]);
    r3.pop();
  }
}
function drawPlant(r3: Renderer3D): void {
  r3.material('earth');
  r3.mesh(pot(), 0, 0, 0, CLAY);
  r3.material('leaf');
  for (let i = 0; i < 11; i++) {
    r3.push();
    r3.translate(0, 0.95, 0);
    r3.rotateY(i * 2.4);
    r3.rotateX(0.35 + 0.07 * i);
    r3.scale(0.3, 1, 0.12);
    r3.sphere(0, 0.75, 0, 0.7, LEAF);
    r3.pop();
  }
}
function drawBird(r3: Renderer3D): void {
  r3.material('turned', 2);
  r3.cylinder(0, 0.08, 0, 0.5, 0.16, WOODS.walnut);
  r3.cylinder(0, 0.4, 0, 0.05, 0.6, WOODS.walnut);
  r3.push();
  r3.translate(0, 1.05, 0);
  r3.rotateZ(0.3);
  r3.scale(1.2, 0.85, 0.75);
  r3.sphere(0, 0, 0, 0.6, WOODS.maple);
  r3.pop();
  r3.sphere(0.62, 1.55, 0, 0.34, WOODS.maple);
  r3.push();
  r3.translate(1, 1.52, 0);
  r3.rotateZ(-Math.PI / 2);
  r3.cone(0, 0, 0, 0.1, 0.3, TONES.o);
  r3.pop();
  r3.box(-0.85, 0.85, 0, 0.7, 0.1, 0.4, WOODS.walnut);
  r3.sphere(0.74, 1.62, 0.28, 0.06, INK);
}

/** Where the gifts stand: x, the way behind the tray, the turn, the size. */
const GIFTS: readonly { x: number; away: number; turn: number; size: number; draw(r3: Renderer3D): void }[] = [
  { x: -1.4, away: 3.6, turn: 0, size: 1, draw: drawBrushes },
  { x: 5.9, away: 3.4, turn: 0, size: 1.15, draw: drawPlant },
  { x: 0.2, away: 1.75, turn: -0.4, size: 0.95, draw: drawCup },
  { x: -7.4, away: 1.6, turn: 0.3, size: 0.9, draw: drawBooks },
  { x: -4.6, away: 5.2, turn: 0, size: 1.15, draw: drawLamp },
  { x: 8, away: 1.4, turn: -0.5, size: 1, draw: drawBird },
];

function drawBench(r3: Renderer3D, sheet: Sheet<Picture>): void {
  const { board: { halfWidth, halfDepth }, puzzle, gifts } = sheet;
  // The things keep their size on the screen, whatever the grid.
  const size = halfWidth / 6.5;
  r3.push();
  r3.translate(0, BENCH, -halfDepth);
  r3.scale(size);
  for (let i = 0; i < 26; i++) {
    r3.push();
    r3.material('wood', i * 3 + 1);
    r3.box(((i * 5) % 7) - 3, -0.2, 26 - i * 1.9, 60, 0.4, 1.88, PLANKS[(i * 3) % PLANKS.length]);
    r3.pop();
  }
  drawCase(r3);
  // They empty as the tiles are laid.
  const heap = Math.ceil(HEAP * Math.max(0, 1 - laidIn(sheet) / tilesOf(puzzle)));
  const bowls = bowlsOf(puzzle);
  for (let i = 0; i < 3; i++) {
    r3.push();
    r3.translate(-5.1 + i * 2.35, 0, -1.75 - 0.35 * (i % 2));
    r3.rotateY(i);
    drawBowl(r3, bowls[i], heap);
    r3.pop();
  }
  r3.push();
  r3.translate(3.1, 0.1, -0.95);
  r3.rotateY(-0.16);
  drawPicture(r3, shownPicture(sheet));
  r3.pop();
  for (let i = 0; i < Math.min(gifts, GIFTS.length); i++) {
    const { x, away, turn, size: own, draw } = GIFTS[i];
    r3.push();
    r3.translate(x, 0, -away);
    r3.rotateY(turn);
    r3.scale(own);
    draw(r3);
    r3.pop();
  }
  r3.pop();
}

const BOLD = { weight: 'bold' } as const;

export const solid: Solid<Picture> = {
  tallest: TILE_TALL,
  look,
  draw(r3, sheet) {
    drawBench(r3, sheet);
    drawTray(r3, sheet);
    drawCorner(r3, sheet, shownPicture(sheet));
    drawCells(r3, sheet);
    drawFlying(r3, sheet);
    drawSolidMarks(r3, sheet, heightOf(sheet));
  },
  over(r, { board, puzzle: { columns, rows, clues }, right, finish }, see) {
    if (finish >= 0) return;
    for (let line = 0; line < clues.length; line++) {
      const row = line < rows;
      const place = row ? line : line - rows;
      const height = right[line] >= 0 ? 0.05 : 0.1;
      const count = Math.max(1, clues[line].length);
      const { size, step } = numbersOf(columns, count);
      const [large, apart] = [size / board.pitch, step / board.pitch];
      for (let i = 0; i < count; i++) {
        const back = 0.6 + (count - 1 - i) * apart + apart * 0.62;
        const { x, y, unit } = see(row ? board.x(0) - back : board.x(place), height, row ? board.z(place) : board.z(0) - back);
        r.text(String(clues[line][i] ?? 0), x, y, Math.max(15, large * unit), INK, BOLD);
      }
    }
  },
};
