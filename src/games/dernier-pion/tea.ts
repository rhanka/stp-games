/** Around the board, a tea time: cups, a teapot, biscuits, a jar of flowers, two books and the box of the pegs. The cloth is at the height 0. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, type Thing } from '../../tiles/around';
import { C } from './view2d';

const TEA = hex(0x9a4f1f);
const CREAM = hex(0xfff6dc);
const BLUE = hex(0x4d86b8);
const BISCUIT = hex(0xd99a55);
const BAKED = hex(0xb87337);
const CHOCOLATE = hex(0x5a3222);
const NAPKIN = hex(0x7fae9a);
const LEAF = hex(0x4f8f4a);
const PETALS = [hex(0xf6b83c), hex(0xf29ab0), CREAM];

function drawCup(r3: Renderer3D, time: number) {
  r3.material('ceramic');
  r3.cylinder(0, 0.03, 0, 0.56, 0.05, CREAM);
  r3.cylinder(0, 0.06, 0, 0.36, 0.03, BLUE);
  r3.cylinder(0, 0.14, 0, 0.2, 0.14, CREAM);
  r3.cylinder(0, 0.33, 0, 0.33, 0.34, CREAM);
  r3.cylinder(0, 0.44, 0, 0.337, 0.06, BLUE);
  r3.cylinder(0, 0.497, 0, 0.28, 0.015, TEA);
  r3.box(0.4, 0.4, 0, 0.22, 0.06, 0.07, CREAM, 0.03);
  r3.box(0.4, 0.22, 0, 0.2, 0.06, 0.07, CREAM, 0.03);
  r3.box(0.49, 0.31, 0, 0.06, 0.24, 0.07, CREAM, 0.03);
  if (r3.reducedMotion || r3.theme.dark) return;
  // It is still warm.
  for (let i = 0; i < 3; i++) {
    const age = (time * 0.25 + i / 3) % 1;
    r3.halo(0.06 * Math.sin(time + i * 2), 0.55 + age * 0.7, 0, 0.3 + age * 0.35, [1, 1, 1, 0.16 * Math.sin(age * Math.PI)]);
  }
}
function drawPot(r3: Renderer3D) {
  r3.material('ceramic');
  r3.push();
  r3.translate(0, 0.46, 0);
  r3.scale(1, 0.84, 1);
  r3.sphere(0, 0, 0, 0.56, CREAM);
  r3.pop();
  r3.cylinder(0, 0.45, 0, 0.565, 0.1, BLUE);
  r3.cylinder(0, 0.03, 0, 0.34, 0.08, CREAM);
  r3.cylinder(0, 0.92, 0, 0.26, 0.06, BLUE);
  drawDot(r3, 0, 1.0, 0, 0.09, CREAM);
  for (let i = 0; i < 4; i++) r3.cylinder(0.56 + i * 0.075, 0.42 + i * 0.1, 0, 0.1 - i * 0.014, 0.14, CREAM);
  for (const [x, y, w, h] of [[-0.62, 0.68, 0.3, 0.08], [-0.76, 0.5, 0.08, 0.38], [-0.62, 0.3, 0.3, 0.08]]) r3.box(x, y, 0, w, h, 0.09, CREAM, 0.04);
}
function drawBiscuits(r3: Renderer3D) {
  r3.material('ceramic');
  r3.cylinder(0, 0.03, 0, 0.82, 0.05, CREAM);
  r3.cylinder(0, 0.06, 0, 0.72, 0.02, BLUE);
  r3.cylinder(0, 0.07, 0, 0.66, 0.02, CREAM);
  for (let i = 0; i < 6; i++) {
    // 1.257: a fifth of a turn.
    const [x, z] = i === 5 ? [0.05, 0] : [Math.sin(i * 1.257) * 0.4, Math.cos(i * 1.257) * 0.4];
    const y = i === 5 ? 0.24 : 0.13;
    r3.material('earth');
    r3.cylinder(x, y, z, 0.24, 0.08, i % 2 ? BISCUIT : BAKED);
    r3.material('satin');
    for (let k = 0; k < 4; k++) drawDot(r3, x + Math.sin(k * 1.6 + i) * 0.12, y + 0.04, z + Math.cos(k * 1.6 + i) * 0.12, 0.032, CHOCOLATE);
  }
}
function drawJar(r3: Renderer3D, time: number) {
  r3.material('ceramic');
  r3.cylinder(0, 0.3, 0, 0.27, 0.6, BLUE);
  r3.cylinder(0, 0.62, 0, 0.2, 0.08, BLUE);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(0, 0.6, 0);
    r3.rotateY(i * 1.05);
    r3.rotateX(i === 5 ? 0.05 : 0.55 + 0.03 * Math.sin(time + i));
    r3.material('leaf');
    r3.cylinder(0, 0.3, 0, 0.022, 0.6, LEAF);
    drawDot(r3, 0.07, 0.25, 0, 0.07, LEAF);
    r3.translate(0, 0.62, 0);
    r3.material('cloth');
    for (let k = 0; k < 5; k++) drawDot(r3, Math.sin(k * 1.257) * 0.12, 0, Math.cos(k * 1.257) * 0.12, 0.085, PETALS[i % 3]);
    drawDot(r3, 0, 0.04, 0, 0.07, i % 3 === 0 ? CHOCOLATE : PETALS[0]);
    r3.pop();
  }
}
function drawBooks(r3: Renderer3D) {
  for (const [y, turn, color] of [[0.1, 0, C.pegs[3]], [0.3, 0.3, C.pegs[2]]] as const) {
    r3.push();
    r3.translate(0, y, 0);
    r3.rotateY(turn);
    r3.material('cloth');
    for (const side of [-1, 1]) r3.box(0, side * 0.085, 0, 1.3, 0.03, 0.95, color, 0.01);
    r3.box(-0.64, 0, 0, 0.04, 0.2, 0.95, color, 0.01);
    r3.material('matte');
    r3.box(0.01, 0, 0, 1.22, 0.15, 0.88, CREAM, 0);
    r3.pop();
  }
}
function drawNapkin(r3: Renderer3D) {
  r3.material('cloth');
  r3.box(0, 0.02, 0, 1.15, 0.035, 0.8, NAPKIN, 0.01);
  r3.box(0.06, 0.05, 0.03, 1.03, 0.03, 0.7, NAPKIN, 0.01);
  r3.box(-0.42, 0.069, 0.03, 0.06, 0.006, 0.7, CREAM, 0);
  // A spoon.
  r3.material('steel');
  r3.box(0.1, 0.085, 0.05, 0.62, 0.025, 0.05, CREAM, 0.01);
  r3.push();
  r3.translate(0.5, 0.09, 0.05);
  r3.scale(1.4, 0.35, 1);
  drawDot(r3, 0, 0, 0, 0.11, CREAM);
  r3.pop();
}
function drawSugar(r3: Renderer3D) {
  r3.material('ceramic');
  r3.cylinder(0, 0.16, 0, 0.32, 0.3, CREAM);
  r3.cylinder(0, 0.25, 0, 0.327, 0.05, BLUE);
  r3.material('matte');
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(i === 5 ? 0 : Math.sin(i * 1.257) * 0.16, i === 5 ? 0.42 : 0.33, i === 5 ? 0 : Math.cos(i * 1.257) * 0.16);
    r3.rotateY(i * 1.3);
    r3.box(0, 0, 0, 0.13, 0.13, 0.13, hex(0xffffff), 0.01);
    r3.pop();
  }
}
/** The box of the game, with the pegs that wait in it. */
function drawBox(r3: Renderer3D) {
  r3.material('wood', 2);
  r3.box(0, 0.05, 0, 1.6, 0.1, 1, C.edge, 0.02);
  for (const side of [-1, 1]) {
    r3.box(0, 0.18, side * 0.48, 1.6, 0.3, 0.07, C.light, 0.02);
    r3.box(side * 0.78, 0.18, 0, 0.07, 0.3, 1, C.light, 0.02);
  }
  for (let i = 0; i < 6; i++) lying(r3, ((i % 3) - 1) * 0.48, i < 3 ? -0.2 : 0.22, i * 1.9, i % 4);
}
function lying(r3: Renderer3D, x: number, z: number, turn: number, kind: number) {
  r3.push();
  r3.translate(x, 0.22, z);
  r3.rotateY(turn);
  r3.rotateX(Math.PI / 2);
  r3.scale(0.62);
  r3.material('enamel');
  r3.cylinder(0, -0.22, 0, 0.25, 0.1, C.dark[kind]);
  r3.sphere(0, 0, 0, 0.23, C.pegs[kind]);
  r3.material('ceramic');
  drawDot(r3, 0, 0.3, 0, 0.19, C.face as Color);
  r3.pop();
}

export const TEA_TIME: readonly Thing[] = [
  [-3.75, -1.2, 2.4, drawCup],
  [-1.75, -4.4, 0.2, drawPot],
  [1.6, -4.3, 0, drawBiscuits],
  [-1.9, 3.75, 0.2, drawNapkin],
  [1.9, 5.8, -0.15, drawBox],
  [2.2, -7, 0, drawJar],
  [-1.7, 5.8, 0.7, drawCup],
  [-1.9, -7.2, 0.25, drawBooks],
  [0.2, -6, 0, drawSugar],
  [0.3, -8.2, 1.2, drawCup],
  [3.9, 0.4, 0, drawBiscuits],
  [3.8, -1.7, 0, drawSugar],
  [-3.9, 1.4, 1.4, drawNapkin],
  // Far on the left, where a phone held flat has room.
  [-5.6, 1.9, 0, drawBiscuits],
  [-5.5, -2.5, 0, drawSugar],
  [2, 3.6, 0, (r3) => { for (const [x, z] of [[-0.3, 0], [0.25, 0.1]]) { r3.material('earth'); r3.cylinder(x, 0.05, z, 0.24, 0.08, BISCUIT); r3.material('satin'); for (let k = 0; k < 4; k++) drawDot(r3, x + Math.sin(k * 1.6) * 0.12, 0.09, z + Math.cos(k * 1.6) * 0.12, 0.032, CHOCOLATE); } }],
];
