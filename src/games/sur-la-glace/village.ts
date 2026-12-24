/** Around the lake: cabins with their light, lanterns, firs, a snowman and a sledge. The snow is at the height 0. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, type Thing } from '../../tiles/around';
import { C } from './view2d';

const LOG = hex(0xa06a42);
const LOG_DARK = hex(0x7d4e30);
const POST = hex(0x4b4f58);
const CARROT = hex(0xf08a34);
const PATH = hex(0xdbe7ef);

export function drawFir(r3: Renderer3D, size = 1) {
  r3.scale(size);
  r3.material('wood');
  r3.cylinder(0, 0.08, 0, 0.09, 0.18, C.trunk);
  r3.material('leaf');
  for (const [at, radius, high] of [[0.33, 0.42, 0.42], [0.58, 0.33, 0.38], [0.81, 0.23, 0.34]]) r3.cone(0, at, 0, radius, high, at === 0.58 ? C.firLight : C.fir);
  // Snow on the branches.
  r3.material('matte');
  r3.cone(0, 0.93, 0, 0.12, 0.17, C.igloo);
  for (let i = 0; i < 4; i++) drawDot(r3, Math.sin(i * 1.7) * 0.27, 0.27, Math.cos(i * 1.7) * 0.27, 0.075, C.igloo);
}
const fir = (size: number) => (r3: Renderer3D) => drawFir(r3, size);

function drawCabin(r3: Renderer3D, door: Color) {
  // Logs, one over the other, that cross at the corners.
  for (let i = 0; i < 6; i++) {
    r3.material('wood', i);
    r3.box(0, 0.1 + i * 0.17, 0, 1.7, 0.16, 1.1, i % 2 ? LOG : LOG_DARK, 0.05);
    for (const side of [-1, 1]) r3.box(side * 0.78, 0.1 + i * 0.17, 0, 0.15, 0.15, 1.34, LOG, 0.05);
  }
  r3.material('matte');
  for (const way of [-1, 1]) {
    r3.push();
    r3.translate(0, 1.3, way * 0.36);
    r3.rotateX(way * 0.62);
    r3.box(0, 0.06, 0, 2.05, 0.2, 0.98, C.igloo, 0.08);
    r3.material('wood');
    r3.box(0, -0.07, 0, 1.95, 0.06, 0.95, LOG_DARK, 0);
    r3.material('matte');
    r3.pop();
  }
  r3.material('stone');
  r3.box(0.5, 1.6, -0.2, 0.26, 0.5, 0.26, C.block, 0.02);
  r3.material('matte');
  r3.box(0.5, 1.87, -0.2, 0.32, 0.09, 0.32, C.igloo, 0.04);
  r3.material('wood');
  r3.box(-0.35, 0.4, 0.56, 0.36, 0.76, 0.06, door, 0.02);
  r3.push();
  r3.glow(r3.theme.dark ? 1.2 : 0.5);
  r3.box(0.32, 0.58, 0.56, 0.44, 0.36, 0.05, C.glow, 0);
  r3.pop();
  r3.box(0.32, 0.58, 0.59, 0.04, 0.4, 0.04, LOG_DARK, 0);
  r3.box(0.32, 0.58, 0.59, 0.48, 0.04, 0.04, LOG_DARK, 0);
  r3.halo(0.32, 0.55, 0.8, r3.theme.dark ? 1.8 : 0.9, [1, 0.75, 0.35, r3.theme.dark ? 0.5 : 0.25]);
}

function drawLantern(r3: Renderer3D) {
  const { dark } = r3.theme;
  r3.material('steel');
  r3.box(0, 0.35, 0, 0.06, 0.7, 0.06, POST, 0);
  r3.box(0, 0.7, 0, 0.2, 0.04, 0.2, POST, 0);
  r3.push();
  r3.glow(dark ? 1.3 : 0.6);
  r3.box(0, 0.83, 0, 0.15, 0.22, 0.15, C.glow, 0);
  r3.pop();
  r3.material('matte');
  r3.cone(0, 1.02, 0, 0.17, 0.16, C.igloo);
  r3.halo(0, 0.83, 0.1, dark ? 1.7 : 0.8, [1, 0.75, 0.35, dark ? 0.55 : 0.3]);
}

function drawSnowman(r3: Renderer3D) {
  r3.material('matte');
  r3.sphere(0, 0.24, 0, 0.32, C.igloo);
  r3.sphere(0, 0.63, 0, 0.23, C.igloo);
  r3.sphere(0, 0.94, 0, 0.165, C.igloo);
  r3.material('felt');
  r3.cylinder(0, 0.8, 0, 0.17, 0.07, C.fish);
  r3.cylinder(0, 1.07, 0, 0.19, 0.03, C.back);
  r3.cylinder(0, 1.15, 0, 0.12, 0.17, C.back);
  r3.material('ceramic');
  for (const side of [-1, 1]) r3.sphere(side * 0.06, 0.98, 0.145, 0.022, C.eye);
  for (const y of [0.55, 0.68]) r3.sphere(0, y, 0.22, 0.025, C.eye);
  r3.push();
  r3.translate(0, 0.93, 0.2);
  r3.rotateX(Math.PI / 2);
  r3.cone(0, 0, 0, 0.035, 0.17, CARROT);
  r3.pop();
  r3.material('wood');
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.34, 0.72, 0);
    r3.rotateZ(side * 0.6);
    r3.box(0, 0, 0, 0.34, 0.03, 0.03, C.trunk, 0);
    r3.pop();
  }
}

function drawSledge(r3: Renderer3D) {
  r3.material('wood');
  for (const side of [-1, 1]) {
    r3.box(side * 0.22, 0.05, 0, 0.06, 0.07, 1.1, C.scarfDark, 0.02);
    r3.box(side * 0.22, 0.16, 0.56, 0.06, 0.22, 0.07, C.scarfDark, 0.02);
    for (const z of [-0.3, 0.25]) r3.box(side * 0.22, 0.14, z, 0.05, 0.14, 0.05, LOG_DARK, 0);
  }
  for (const x of [-0.18, 0, 0.18]) r3.box(x, 0.23, -0.02, 0.15, 0.05, 0.95, LOG, 0.01);
  // Logs on it, and no fish: those of the lake are to be taken.
  for (const [x, y] of [[-0.14, 0.33], [0.06, 0.33], [-0.04, 0.48]]) {
    r3.push();
    r3.translate(x, y, -0.05);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.09, 0.7, LOG_DARK);
    r3.cylinder(0, 0.352, 0, 0.07, 0.01, C.glow);
    r3.pop();
  }
}

const mound = (wide: number) => (r3: Renderer3D) => {
  r3.material('matte');
  r3.scale(wide, 0.3, wide * 0.6);
  r3.sphere(0, 0, 0, 1, C.snow);
};

/** Another small pond, with the hole of a fisherman. */
function drawPond(r3: Renderer3D) {
  r3.material('matte');
  r3.push();
  r3.scale(1.25, 1, 0.75);
  r3.cylinder(0, 0.02, 0, 1.1, 0.1, C.igloo);
  r3.material('ceramic');
  r3.cylinder(0, 0.05, 0, 0.98, 0.06, C.ice[1]);
  r3.pop();
  r3.material('water');
  r3.cylinder(0.35, 0.07, 0.1, 0.17, 0.04, C.water);
  r3.material('wood');
  r3.cylinder(-0.15, 0.2, 0.1, 0.17, 0.24, LOG);
  r3.push();
  r3.translate(0.1, 0.45, 0.1);
  r3.rotateZ(-0.7);
  r3.box(0, 0, 0, 0.7, 0.025, 0.025, C.trunk, 0);
  r3.pop();
}

/** Flat stones of trodden snow, from the lake to the doors. */
function drawPath(r3: Renderer3D) {
  r3.material('matte');
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(Math.sin(i * 1.1) * 0.22, 0.005, -i * 0.42);
    r3.scale(1.3, 1, 0.8);
    r3.cylinder(0, 0, 0, 0.2, 0.02, PATH);
    r3.pop();
  }
}

export const VILLAGE: readonly Thing[] = [
  [-1.75, -7, 0.12, (r3) => drawCabin(r3, C.scarfDark)],
  [1.7, -7.5, -0.12, (r3) => drawCabin(r3, C.water)],
  [-3, -3.6, 0, drawLantern],
  [3, -3.6, 0, drawLantern],
  [0.2, -3.9, 0, drawPath],
  [-2.1, 3.6, 0.35, drawSnowman],
  [1.8, 3.6, 1.9, drawSledge],
  [-0.1, 5.75, 0, drawPond],
  [-2.7, 6, 0, fir(1)],
  [2.7, 5.8, 1, fir(1.15)],
  [-3.3, -5.4, 2, fir(1.4)],
  [3.3, -5.6, 0, fir(1.5)],
  [-0.1, -8.3, 1, fir(1.6)],
  [0.2, -6.4, 0, fir(0.95)],
  [-4.2, -1.6, 0, fir(1.5)],
  [4.1, 0.6, 1, fir(1.4)],
  [4, -2.2, 2, fir(1.1)],
  [-3.9, 1.7, 1.5, fir(1.15)],
  [-3.7, -0.1, 0, mound(0.6)],
  [3.9, 2.2, 0, mound(0.7)],
  [-1.6, -5, 0, mound(0.8)],
  [1.7, -5.2, 0, mound(0.9)],
  [0.1, 3.5, 0, mound(0.7)],
  [1.9, 6.7, 0, mound(0.9)],
  // Far on the left, where a phone held flat has room.
  [-5.5, 1.9, 0.5, drawSledge],
  [-5.6, -2.7, 0, drawLantern],
  [-5.9, 0.6, 1, fir(0.9)],
];
