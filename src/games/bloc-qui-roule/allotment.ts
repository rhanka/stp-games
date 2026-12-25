/** Around the planter: beds of vegetables and tulips, a glasshouse, a fence, a watering can and a wheelbarrow. The grass is at the height 0. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, type Thing } from '../../tiles/around';
import { C } from './view2d';

const PATH = hex(0xd8c39a);
const FENCE = hex(0xf6efe0);
const PANE = hex(0xbfe3ea);
const LIT = hex(0xffdf9a);
const CROWN = [hex(0x5b8a36), hex(0x74993c)];
const LETTUCE = [hex(0x9cc84e), hex(0x6fa53c)];
const TIN = hex(0x7fa9a0);
const TERRACOTTA = hex(0xc66f45);

export function drawFlower(r3: Renderer3D, color: Color) {
  r3.material('leaf');
  r3.cylinder(0, 0.22, 0, 0.035, 0.44, C.leaf);
  r3.translate(0, 0.46, 0);
  r3.rotateX(0.35);
  r3.material('cloth');
  // 1.257: a fifth of a turn.
  for (let i = 0; i < 5; i++) drawDot(r3, Math.sin(i * 1.257) * 0.15, 0, Math.cos(i * 1.257) * 0.15, 0.105, color);
  drawDot(r3, 0, 0.05, 0, 0.09, C.heart);
}
function drawTulip(r3: Renderer3D, color: Color) {
  r3.material('leaf');
  r3.cylinder(0, 0.15, 0, 0.022, 0.3, C.leaf);
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.05, 0.1, 0);
    r3.rotateZ(-side * 0.35);
    r3.box(0, 0, 0, 0.03, 0.2, 0.07, C.leaf, 0);
    r3.pop();
  }
  r3.material('satin');
  r3.push();
  r3.translate(0, 0.36, 0);
  r3.scale(0.9, 1.25, 0.9);
  drawDot(r3, 0, 0, 0, 0.09, color);
  r3.pop();
}
/** Earth between four planks, with two rows of what grows there. */
const bed = (rows: number, plant: (r3: Renderer3D, i: number) => void) => (r3: Renderer3D) => {
  const [wide, deep] = [1.75, 0.95];
  r3.material('wood', rows);
  for (const side of [-1, 1]) {
    r3.box(0, 0.1, (side * deep) / 2, wide + 0.1, 0.24, 0.09, C.planter, 0.02);
    r3.box((side * wide) / 2, 0.1, 0, 0.09, 0.24, deep, C.planter, 0.02);
  }
  r3.material('earth');
  r3.box(0, 0.1, 0, wide, 0.16, deep, C.soil, 0);
  for (let i = 0; i < rows * 2; i++) {
    r3.push();
    r3.translate(((i % rows) + 0.5) * (wide / rows) - wide / 2, 0.18, i < rows ? -0.22 : 0.22);
    plant(r3, i);
    r3.pop();
  }
};
const lettuces = bed(4, (r3, i) => {
  r3.material('leaf', i);
  r3.push();
  r3.scale(1, 0.6, 1);
  drawDot(r3, 0, 0.02, 0, 0.17, LETTUCE[1]);
  drawDot(r3, 0, 0.12, 0, 0.12, LETTUCE[0]);
  r3.pop();
});
const tulips = (first: number) => bed(5, (r3, i) => drawTulip(r3, [C.petal[1], C.petal[0], C.petal[3]][(i + first) % 3]));
const pumpkins = bed(3, (r3, i) => {
  r3.material('satin');
  r3.push();
  r3.scale(1.15, 0.8, 1.15);
  drawDot(r3, 0, 0.12, 0, 0.17, i % 2 ? hex(0xe88a34) : hex(0xf0a040));
  r3.pop();
  r3.material('leaf');
  r3.box(0, 0.27, 0, 0.04, 0.09, 0.04, CROWN[0], 0);
  r3.box(0.17, 0.05, 0.1, 0.2, 0.03, 0.16, C.leaf, 0);
});

function drawGlasshouse(r3: Renderer3D) {
  const { dark } = r3.theme;
  r3.material('stone');
  r3.box(0, 0.12, 0, 2, 0.24, 1.3, C.stem, 0.02);
  r3.push();
  if (dark) r3.glow(0.7);
  r3.material('glass');
  r3.box(0, 0.65, 0, 1.86, 0.86, 1.16, dark ? LIT : PANE, 0);
  for (const way of [-1, 1]) {
    r3.push();
    r3.translate(0, 1.3, way * 0.31);
    r3.rotateX(way * 0.68);
    r3.box(0, 0, 0, 1.96, 0.04, 0.84, dark ? LIT : PANE, 0);
    r3.pop();
  }
  r3.pop();
  r3.material('enamel');
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.475;
    r3.box(x, 0.65, 0.6, 0.05, 0.9, 0.05, FENCE, 0);
    for (const way of [-1, 1]) {
      r3.push();
      r3.translate(x, 1.32, way * 0.31);
      r3.rotateX(way * 0.68);
      r3.box(0, 0.02, 0, 0.05, 0.05, 0.86, FENCE, 0);
      r3.pop();
    }
  }
  r3.box(0, 1.09, 0.6, 2, 0.06, 0.07, FENCE, 0);
  r3.box(0, 1.57, 0, 2.04, 0.07, 0.09, FENCE, 0);
}

function drawTree(r3: Renderer3D) {
  r3.material('wood');
  r3.cylinder(0, 0.4, 0, 0.12, 0.8, C.stem);
  r3.material('leaf', 3);
  r3.sphere(0, 1.2, 0, 0.66, CROWN[0]);
  r3.sphere(0.42, 0.95, 0.15, 0.42, CROWN[1]);
  r3.sphere(-0.4, 0.98, 0.12, 0.4, CROWN[1]);
  r3.material('enamel');
  for (const [x, y, z] of [[-0.3, 1.45, 0.52], [0.15, 1.2, 0.65], [0.3, 1.6, 0.4], [-0.45, 1.05, 0.5], [0.5, 1.05, 0.55]]) drawDot(r3, x, y, z, 0.075, C.breast);
}
function drawFence(r3: Renderer3D) {
  r3.material('wood');
  for (const y of [0.18, 0.4]) r3.box(0, y, 0, 13, 0.06, 0.04, FENCE, 0);
  for (let i = -16; i <= 16; i++) r3.box(i * 0.39, 0.3, 0.03, 0.15, 0.58, 0.04, FENCE, 0.01);
}
function drawPath(r3: Renderer3D) {
  r3.material('earth');
  r3.box(0, 0.012, 0, 20, 0.03, 0.75, PATH, 0);
}
function drawCan(r3: Renderer3D) {
  r3.material('enamel');
  r3.cylinder(0, 0.19, 0, 0.2, 0.36, TIN);
  r3.cylinder(0, 0.375, 0, 0.15, 0.02, C.hole);
  r3.push();
  r3.translate(0.3, 0.24, 0);
  r3.rotateZ(-0.85);
  r3.cylinder(0, 0, 0, 0.035, 0.42, TIN);
  r3.cylinder(0, 0.22, 0, 0.085, 0.05, TIN);
  r3.pop();
  r3.box(-0.26, 0.32, 0, 0.05, 0.3, 0.05, TIN, 0.02);
  r3.box(-0.12, 0.47, 0, 0.32, 0.05, 0.05, TIN, 0.02);
}
function drawPots(r3: Renderer3D) {
  for (const [x, z, size, kind] of [[-0.25, 0, 1, 0], [0.22, 0.08, 0.8, 1], [0, -0.32, 0.9, 3]]) {
    r3.push();
    r3.translate(x, 0, z);
    r3.scale(size);
    r3.material('matte');
    r3.cylinder(0, 0.12, 0, 0.15, 0.24, TERRACOTTA);
    r3.cylinder(0, 0.24, 0, 0.18, 0.07, TERRACOTTA);
    r3.cylinder(0, 0.28, 0, 0.14, 0.02, C.soil);
    r3.translate(0, 0.2, 0);
    r3.scale(0.75);
    drawFlower(r3, C.petal[kind]);
    r3.pop();
  }
}
function drawBarrow(r3: Renderer3D) {
  r3.material('enamel');
  r3.box(0, 0.36, 0, 0.66, 0.26, 0.86, C.end, 0.08);
  r3.material('earth');
  r3.sphere(0, 0.36, 0, 0.29, C.soil);
  r3.material('wood');
  for (const side of [-1, 1]) {
    r3.box(side * 0.26, 0.24, -0.45, 0.05, 0.05, 1.1, C.wood, 0.01);
    r3.box(side * 0.24, 0.1, -0.3, 0.05, 0.22, 0.05, C.wood, 0);
  }
  r3.material('rubber');
  r3.push();
  r3.translate(0, 0.16, 0.56);
  r3.rotateZ(Math.PI / 2);
  r3.cylinder(0, 0, 0, 0.17, 0.09, C.hinge);
  r3.pop();
}
const flowers = (kind: number) => (r3: Renderer3D) => {
  for (let i = 0; i < 3; i++) {
    r3.push();
    r3.translate(Math.sin(i * 2.1 + kind) * 0.34, 0, Math.cos(i * 2.1 + kind) * 0.26);
    r3.rotateY(i);
    r3.scale(0.72 + 0.1 * i);
    drawFlower(r3, C.petal[(i + kind) % 4]);
    r3.pop();
  }
};

export const ALLOTMENT: readonly Thing[] = [
  [0, 3.75, 0, drawPath],
  [0, -4.3, 0, drawPath],
  [1.35, -6.9, -0.1, drawGlasshouse],
  [-2.3, -7.4, 0, drawTree],
  [0, -8.7, 0, drawFence],
  [-1.7, 5.75, 0.03, tulips(0)],
  [0.6, 5.9, -0.03, lettuces],
  [-2.2, -5.4, 0, lettuces],
  [2.3, 3.65, 0.4, drawCan],
  [-2.3, 3.7, 0, drawPots],
  [2.75, 5.9, 0, pumpkins],
  [-0.2, -5.5, 0, tulips(1)],
  [3.2, -5.2, 0, flowers(0)],
  [-0.6, -7.3, 0, flowers(2)],
  [3.9, 0.9, 2.7, drawBarrow],
  [-3.9, -0.6, 1.57, tulips(2)],
  [4, -1.8, 1.57, pumpkins],
  [-3.6, 1.6, 0, flowers(1)],
  [3.6, 2.5, 0, flowers(3)],
  [-3.8, -2.7, 0, flowers(3)],
  [0.5, 3.35, 0, flowers(1)],
  // Far on the left, where a phone held flat has room.
  [-5.5, 2.1, 1.57, lettuces],
  [-5.5, -2.6, 0, flowers(2)],
];
