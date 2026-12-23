/** A village of small gardens at the golden hour: hedges, a lantern in each garden, and the cats of the neighbourhood on the wall. */
import { hex, luminance, mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { GOLDEN, type Mood } from '../../gl3d/moods';
import { SIGNAL } from '../../gl3d/places/table';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Sheet } from '../../grids/game';
import type { Board } from '../../grids/layout';
import { drawSolidMarks, WRONG } from '../../grids/marks';
import type { Solid } from '../../grids/solid';
import type { Border } from '../../grids/zones';
import { type Coat, COATS, drawHeart, EYE, GARDENS, HEDGE, hedgesOf, hopOf, lanternsOf, LIT, type Mood as Feeling, moodOf, NOSE, outlinesOf, PAW, POST, stepsIn, TWIG, UNLIT } from './gardens';
import { CAT, NONE, type Village } from './rules';

const DAYLIGHT: Mood = { ...GOLDEN, haze: undefined, key: { ...GOLDEN.key, direction: [-0.62, 0.7, 0.34], color: [2.3, 1.85, 1.25] }, sky: [0.42, 0.48, 0.66], saturation: 0.98 };
/** The moon, and the lanterns. */
const NIGHT: Mood = {
  ...GOLDEN, haze: undefined, key: { direction: [-0.55, 0.76, 0.3], color: [0.95, 1.1, 1.75], soft: 0.12 }, sky: [0.3, 0.33, 0.56], bounce: [0.14, 0.13, 0.2],
  window: { direction: [-0.5, 0.78, -0.3], outer: 0.94, inner: 0.99, color: [0.8, 0.95, 1.5] },
  backdrop: { top: [0.02, 0.03, 0.09], middle: [0.07, 0.09, 0.21], bottom: [0.15, 0.13, 0.26], horizon: 0.28, glow: { x: 0.8, y: 0.1, radius: 0.09, color: [0.8, 0.85, 1] } },
};
const GRASS = hex(0x64843f);
const PATH = hex(0xd8c39a);
const STONE = hex(0xbfb29d);
const CAP = hex(0xd9cfbd);
const WALLS = [hex(0xf3e2c4), hex(0xe9b9a0), hex(0xcfdce0)];
const ROOFS = [hex(0xb4523a), hex(0x8c4a3c), hex(0x4f6076)];
const DOOR = hex(0x4c6b52);
const PANE = [hex(0x7fa8bf), hex(0xffd27a)];
const TRUNK = hex(0x6b4a30);
const CROWNS = [hex(0x5b8a36), hex(0x74993c), hex(0x4a7a3c)];
const DEEP = GARDENS.map(({ ground }) => mix(ground, EYE, 0.15));

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
/** Sitting, seen from in front. */
const body = once(() => lathe([[0, 0], [0.27, 0], [0.31, 0.07], [0.29, 0.22], [0.2, 0.42], [0.12, 0.55], [0, 0.58]], 14));
const pad = once(() => lathe([[0, 0], [1, 0], [0.9, 0.25], [0, 0.3]], 7));
const ball = once(() => lathe([[0, 0], [0.7, 0.12], [1, 0.55], [0.72, 1.05], [0, 1.25]], 7));

function look({ dark }: Theme, { halfWidth, halfDepth }: Board): SceneLook {
  return { mood: dark ? NIGHT : DAYLIGHT, whole: true, stage: { min: [-halfWidth - 4, -0.3, -halfDepth - 6], max: [halfWidth + 4, 3, halfDepth + 2] } };
}

/** On the ground, looking at the viewer. `swing`: of its tail; `blink`: its eyes are closed. */
function drawCat(r3: Renderer3D, { fur, chest, mark, eyes }: Coat, swing: number, blink: boolean, face: Feeling['face'] = 'calm'): void {
  const cross = face === 'cross';
  r3.material('fur');
  r3.mesh(body(), 0, 0, 0, fur);
  r3.push();
  r3.translate(0, 0.2, 0.17);
  r3.scale(0.15, 0.19, 0.12);
  r3.sphere(0, 0, 0, 1, chest);
  r3.pop();
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.1, 0.05, 0.27);
    r3.scale(0.075, 0.055, 0.1);
    r3.mesh(ball(), 0, -0.6, 0, chest);
    r3.pop();
    r3.push();
    // Flat and to the sides when it is cross.
    r3.translate(side * (cross ? 0.235 : 0.155), cross ? 0.77 : 0.86, 0);
    r3.rotateZ(-side * (cross ? 1.15 : 0.24));
    r3.cone(0, 0, 0, 0.1, 0.2, fur);
    r3.cone(0, -0.02, 0.035, 0.06, 0.14, NOSE);
    r3.pop();
  }
  // The tail lies along the side, its tip in the air.
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.translate(0.27 + 0.035 * i, 0.03, 0.02 + i * 0.09);
    r3.scale(0.075 - i * 0.008);
    r3.mesh(ball(), i === 3 ? swing * 1.6 : swing * 0.3 * i, i === 3 ? 0.5 : 0, 0, i === 3 ? mark : fur);
    r3.pop();
  }
  r3.push();
  r3.translate(0, 0.67, 0.05);
  r3.rotateX(-0.22);
  r3.rotateY(swing * 0.25);
  r3.push();
  r3.scale(1.1, 0.92, 0.94);
  r3.sphere(0, 0, 0, 0.235, fur);
  r3.pop();
  r3.push();
  r3.translate(0, -0.075, 0.17);
  r3.scale(1.25, 0.8, 0.8);
  r3.sphere(0, 0, 0, 0.095, chest);
  r3.pop();
  r3.material('matte');
  for (let i = -1; i <= 1; i++) r3.box(i * 0.07, 0.17, 0.12, 0.03, 0.05, 0.13, mark, 0);
  r3.box(0, -0.035, 0.25, 0.045, 0.03, 0.03, NOSE, 0);
  r3.material('ceramic');
  for (const side of [-1, 1]) {
    if (face === 'happy') {
      // Two small roofs.
      for (const way of [-1, 1]) {
        r3.push();
        r3.translate(side * 0.1 + way * 0.024, 0.04, 0.212);
        r3.rotateZ(-way * 0.75);
        r3.box(0, 0, 0, 0.066, 0.02, 0.03, luminance(fur) < 0.1 ? LIGHT : EYE, 0);
        r3.pop();
      }
    } else if (blink) r3.box(side * 0.1, 0.03, 0.212, 0.075, 0.014, 0.02, EYE, 0);
    else {
      r3.push();
      r3.translate(side * 0.1, 0.03, 0.195);
      r3.rotateX(Math.PI / 2);
      r3.scale(0.05, 0.1, 0.05);
      r3.mesh(pad(), 0, 0, 0, eyes);
      r3.mesh(pupil(), 0, 0.12, 0, EYE);
      r3.pop();
      if (cross) {
        r3.push();
        r3.translate(side * 0.1, 0.085, 0.222);
        r3.rotateZ(side * 0.5);
        r3.box(0, 0, 0, 0.13, 0.034, 0.04, mark, 0);
        r3.pop();
      }
    }
  }
  r3.pop();
}
const pupil = once(() => lathe([[0, 0], [0.6, 0], [0.5, 0.25], [0, 0.3]], 6));

/** Low things near two corners of a cell. */
function drawPlant(r3: Renderer3D, own: number, at: number): void {
  const { plant, tint, heart } = GARDENS[own];
  const flip = at % 2 === 0;
  for (let i = 0; i < 2; i++) {
    r3.push();
    r3.translate(i ? 0.33 : -0.33, 0.02, (i === 0) === flip ? -0.31 : 0.31);
    r3.rotateY(at * 1.3 + i);
    if (plant === 'daisies') {
      r3.material('matte');
      for (let petal = 0; petal < 3; petal++) {
        r3.push();
        r3.rotateY((petal * Math.PI) / 3);
        r3.box(0, 0.05, 0, 0.2, 0.03, 0.055, tint, 0);
        r3.pop();
      }
      r3.box(0, 0.075, 0, 0.065, 0.03, 0.065, heart, 0);
    } else if (plant === 'lavender') {
      r3.material('leaf');
      for (let stem = 0; stem < 3; stem++) r3.cone(Math.sin(stem * 2.1) * 0.06, 0.11, Math.cos(stem * 2.1) * 0.06, 0.04, 0.22, tint);
    } else if (plant === 'pebbles') {
      r3.material('stone', at);
      r3.push();
      r3.scale(0.085, 0.07, 0.07);
      r3.mesh(ball(), 0, 0, 0, tint);
      r3.mesh(ball(), 1.5, 0, 0.9, heart);
      r3.pop();
    } else if (plant === 'roses') {
      r3.material('leaf', at);
      r3.push();
      r3.scale(0.11, 0.12, 0.11);
      r3.mesh(ball(), 0, 0, 0, heart);
      r3.pop();
      r3.material('matte');
      for (let bud = 0; bud < 3; bud++) r3.box(Math.sin(bud * 2.1) * 0.06, 0.13, Math.cos(bud * 2.1) * 0.06, 0.065, 0.055, 0.065, tint, 0);
    } else if (plant === 'slabs') {
      r3.material('stone', at);
      r3.box(0, 0.015, 0, 0.24, 0.05, 0.2, i ? heart : tint, 0.02);
    } else if (plant === 'pumpkins') {
      r3.material('satin');
      r3.push();
      r3.scale(0.1, 0.11, 0.1);
      r3.mesh(ball(), 0, 0, 0, tint);
      r3.pop();
      r3.box(0, 0.15, 0, 0.03, 0.06, 0.03, heart, 0);
    } else if (plant === 'lettuces') {
      r3.material('leaf', at);
      r3.push();
      r3.scale(0.12, 0.08, 0.12);
      r3.mesh(ball(), 0, 0, 0, tint);
      r3.scale(0.55, 1.35, 0.55);
      r3.mesh(ball(), 0, 0, 0, heart);
      r3.pop();
    } else {
      r3.material('stone', at);
      for (let arm = 0; arm < 3; arm++) {
        r3.push();
        r3.rotateY((arm * Math.PI) / 3);
        r3.box(0, 0.012, 0, 0.24, 0.03, 0.035, tint, 0);
        r3.pop();
      }
    }
    r3.pop();
  }
}

function drawBorders(r3: Renderer3D, board: Board, borders: readonly Border[], thick: number, y: number, tall: number, color: Color, radius: number): void {
  for (const { column, row, long, across } of borders) {
    const [x, z] = [board.x(column - 0.5), board.z(row - 0.5)];
    r3.box(across ? x + long / 2 : x, y, across ? z : z + long / 2, across ? long + thick : thick, tall, across ? thick : long + thick, color, radius);
  }
}

function drawVillage(r3: Renderer3D, sheet: Sheet<Village>): void {
  const { board, puzzle, values, before, since, right, wrong, hint, finish, time } = sheet;
  const { columns, garden } = puzzle;
  const calm = r3.reducedMotion;
  const steps = stepsIn(sheet);
  for (let at = 0; at < values.length; at++) {
    const row = Math.floor(at / columns);
    const own = garden[at];
    r3.push();
    r3.translate(board.x(at % columns), 0, board.z(row));
    r3.material(own === 4 || own === 7 ? 'stone' : own === 6 || own === 2 ? 'earth' : 'grass', at);
    r3.box(0, -0.05, 0, 1, 0.12, 1, (at % columns + row) % 2 ? GARDENS[own].ground : DEEP[own], 0);
    drawPlant(r3, own, at);
    if (values[at] === CAT) {
      // It jumps down from the wall, and lands softly.
      const fall = calm ? 0 : Math.max(0, 1 - since[at] * 3.2);
      const land = calm || since[at] > 0.7 || fall > 0 ? 0 : Math.sin(((since[at] - 0.3125) / 0.39) * Math.PI) * 0.16;
      const { face, hop, turn, lean, side, tall, wide } = moodOf(sheet, at, calm);
      r3.translate(side, 0.01 + fall * fall * 1.5 + hopOf(finish, row, calm) * 0.42 + hop, 0);
      r3.rotateY(turn);
      r3.rotateZ(lean);
      r3.scale(1.08 * wide * (1 + land * 0.6), 1.08 * tall * (1 - land), 1.08 * wide * (1 + land * 0.6));
      drawCat(r3, COATS[own], calm ? 0 : Math.sin(time * (face === 'cross' ? 9 : 1.7) + own * 2), !calm && (time + own * 0.77) % 4.3 < 0.13, face);
    } else if (values[at] === NONE) {
      r3.material('wood', at);
      for (const way of [-1, 1]) {
        r3.push();
        r3.rotateY((way * Math.PI) / 4);
        r3.box(0, 0.05 + way * 0.012, 0, 0.46, 0.05, 0.075, TWIG, 0);
        r3.pop();
      }
    } else if (steps[at] || (before[at] === CAT && since[at] < 0.1)) {
      r3.material('earth');
      r3.push();
      r3.translate(0, 0.012, 0.04);
      r3.scale(0.1, 0.05, 0.085);
      r3.mesh(pad(), 0, 0, 0, PAW);
      r3.pop();
      for (let toe = -1; toe <= 1; toe++) {
        r3.push();
        r3.translate(toe * 0.11, 0.012, toe ? -0.08 : -0.12);
        r3.scale(0.047, 0.05, 0.047);
        r3.mesh(pad(), 0, 0, 0, PAW);
        r3.pop();
      }
    }
    r3.pop();
  }
  r3.push();
  r3.material('leaf', 3);
  drawBorders(r3, board, hedgesOf(puzzle), 0.13, 0.08, 0.2, HEDGE, 0.05);
  r3.pop();
  if (finish < 0) {
    r3.push();
    r3.material('matte');
    r3.glow(0.4);
    for (const part of wrong?.parts ?? hint?.parts ?? []) drawBorders(r3, board, outlinesOf(puzzle)[part], 0.1, 0.2, 0.06, wrong?.parts ? WRONG : SIGNAL, 0);
    r3.pop();
  }
  lanternsOf(puzzle).forEach((at, own) => {
    const lit = right[2 * columns + own] >= 0;
    r3.push();
    r3.translate(board.x(at % columns) - 0.39, 0, board.z(Math.floor(at / columns)) - 0.39);
    r3.material('steel');
    r3.box(0, 0.2, 0, 0.05, 0.4, 0.05, POST, 0);
    r3.box(0, 0.62, 0, 0.1, 0.05, 0.1, POST, 0);
    r3.material('glass');
    if (lit) r3.glow(1.1);
    r3.box(0, 0.5, 0, 0.17, 0.2, 0.17, lit ? LIT : UNLIT, 0);
    if (lit) r3.halo(0, 0.49, 0, r3.theme.dark || finish >= 0 ? 1.5 : 0.9, HALO);
    r3.pop();
  });
}
const LIGHT = hex(0xfaf4e8);
const HALO: Color = [1, 0.72, 0.3, 0.5];

function drawHouse(r3: Renderer3D, kind: number): void {
  const lit = r3.theme.dark ? 1 : 0;
  r3.material('matte');
  r3.box(0, 1, 0, 2.6, 2, 1.8, WALLS[kind], 0.03);
  r3.material('matte');
  for (const way of [-1, 1]) {
    r3.push();
    r3.translate(0, 2.35, way * 0.56);
    r3.rotateX(way * 0.72);
    r3.box(0, 0, 0, 3, 0.12, 1.5, ROOFS[kind], 0.02);
    r3.pop();
  }
  r3.box(0.8, 2.75, -0.2, 0.32, 0.8, 0.32, STONE, 0);
  r3.box(-0.1, 0.55, 0.92, 0.56, 1.1, 0.06, DOOR, 0);
  r3.push();
  if (lit) r3.glow(1);
  r3.box(-0.85, 1.15, 0.92, 0.5, 0.55, 0.06, PANE[lit], 0);
  r3.box(0.72, 1.15, 0.92, 0.5, 0.55, 0.06, PANE[lit], 0);
  r3.pop();
}
function drawTree(r3: Renderer3D, kind: number): void {
  r3.material('wood', kind);
  r3.box(0, 0.5, 0, 0.24, 1, 0.24, TRUNK, 0.05);
  r3.material('leaf', kind);
  r3.sphere(0, 1.5, 0, 0.85, CROWNS[kind % 3]);
  r3.sphere(0.5, 1.15, 0.2, 0.55, CROWNS[(kind + 1) % 3]);
  r3.sphere(-0.48, 1.2, 0.1, 0.5, CROWNS[kind % 3]);
}

/** Around the gardens. The things keep their size on the screen, whatever the village. */
function drawAround(r3: Renderer3D, { board: { halfWidth: w, halfDepth: d }, gifts, time }: Sheet<Village>): void {
  const calm = r3.reducedMotion;
  r3.push();
  r3.material('grass');
  r3.box(0, -0.4, 0, 90, 0.4, 70, GRASS, 0);
  r3.material('earth');
  r3.box(0, -0.18, d + 0.62, 90, 0.06, 0.9, PATH, 0);
  r3.material('stone', 5);
  // The wall of the village, low in front, where nothing must be hidden.
  for (const way of [-1, 1]) {
    r3.box(way * (w - 0.13), -0.02, 0, 0.26, 0.42, 2 * d, STONE, 0.05);
    r3.box(0, -0.02, way * (d - 0.13), 2 * w - 0.5, 0.42, 0.26, STONE, 0.05);
  }
  r3.pop();
  const size = w / 3.4;
  r3.push();
  r3.translate(0, -0.2, -d - 0.05);
  r3.scale(size);
  r3.material('stone', 9);
  r3.box(0, 0.22, -0.3, 7.6, 0.5, 0.42, STONE, 0.04);
  r3.box(0, 0.5, -0.3, 7.8, 0.1, 0.54, CAP, 0.03);
  for (let i = 0; i < Math.min(gifts, 6); i++) {
    r3.push();
    r3.translate(-2.75 + i * 1.1, 0.55, -0.3);
    r3.rotateY(0.25 - i * 0.1);
    r3.scale(0.82);
    drawCat(r3, COATS[i], calm ? 0 : Math.sin(time * 1.3 + i * 1.9), !calm && (time + i * 1.31) % 5.1 < 0.15);
    r3.pop();
  }
  for (const [x, z, turn, kind] of HOUSES) {
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateY(turn);
    drawHouse(r3, kind);
    r3.pop();
  }
  TREES.forEach(([x, z, tall], i) => {
    r3.push();
    r3.translate(x, 0, z);
    r3.scale(tall);
    drawTree(r3, i);
    r3.pop();
  });
  r3.pop();
}
const HOUSES = [[-3.1, -2.7, 0.18, 0], [0.4, -3.2, 0, 1], [3.7, -2.6, -0.2, 2]] as const;
const TREES = [[-1.35, -2.2, 0.8], [2.1, -2.1, 0.7], [-5.4, -1.6, 1], [5.9, -1.4, 0.95], [-5.1, 1.8, 0.75], [5.2, 2.3, 0.8]] as const;

export const solid: Solid<Village> = {
  tallest: 0.9,
  look,
  draw(r3, sheet) {
    drawAround(r3, sheet);
    drawVillage(r3, sheet);
    drawSolidMarks(r3, sheet, (at) => (sheet.values[at] === CAT ? 0.06 : 0.1));
  },
  over(r, sheet, see) {
    const { board, values, puzzle: { columns } } = sheet;
    for (let at = 0; at < values.length; at++) {
      if (values[at] !== CAT) continue;
      const { heart } = moodOf(sheet, at, r.reducedMotion);
      if (heart < 0) continue;
      const { x, y, unit } = see(board.x(at % columns), 0.8, board.z(Math.floor(at / columns)));
      drawHeart(r, x, y, unit, heart);
    }
  },
};
