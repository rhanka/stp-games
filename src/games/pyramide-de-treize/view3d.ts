/** The camp on the sand: a blue rug under the cards, a cat that looks at them, stone pyramids and an oasis around. */
import type { Color, Theme } from '../../gl/types';
import type { BoardSize } from '../../gl3d/board/board';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Setting } from '../../patience/view3d';
import { C, CAT } from './view';

/** Softer than on the grids: under a stronger sun the paper of a covered card looks as white as that of a free one. */
const NOON = { ...DAYLIGHT, key: { ...DAYLIGHT.key, color: [1.15, 0.99, 0.71] as const }, sky: [0.5, 0.54, 0.66] as const };
const EVENING = { ...NIGHT, key: { ...NIGHT.key, color: [0.57, 0.66, 1.05] as const }, sky: [0.51, 0.56, 0.95] as const };
/** Of the sand under the rug. */
const SAND = -0.07;

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const dune = once(() => lathe([[0, 0], [1, 0], [0.86, 0.3], [0.5, 0.75], [0, 1]], 18));
const jar = once(() => lathe([[0, 0], [0.24, 0], [0.42, 0.3], [0.44, 0.55], [0.2, 0.86], [0.18, 1], [0.27, 1.08], [0.2, 1.08], [0.12, 0.9], [0, 0.85]], 12));
const round = once(() => lathe([[0, 0], [0.7, 0.06], [1, 0.42], [0.8, 0.82], [0, 1]], 12));
/** One leaf of a palm, along x. */
const leafShape = once(() => lathe([[0, 0], [0.5, 0.25], [0.42, 0.7], [0, 1]], 5));

function look({ dark }: Theme, { columns, rows }: BoardSize): SceneLook {
  return { mood: dark ? EVENING : NOON, whole: true, stage: { min: [-columns / 2 - 8, SAND, -rows / 2 - 7], max: [columns / 2 + 8, 3.6, rows / 2 + 3] } };
}

function at(r3: Renderer3D, x: number, z: number, turn: number, size: number, draw: () => void): void {
  r3.push();
  r3.translate(x, SAND, z);
  r3.rotateY(turn);
  r3.scale(size);
  draw();
  r3.pop();
}

/** Seven steps, as the pyramid of cards, and a point of gold. */
function drawPyramid(r3: Renderer3D): void {
  for (let i = 0; i < 7; i++) {
    r3.material('stone', i * 3);
    r3.box(0, 0.3 * i + 0.15, 0, 4.2 - 0.58 * i, 0.3, 4.2 - 0.58 * i, C.stone[i % 2], 0.03);
  }
  r3.material('brass');
  r3.cone(0, 2.35, 0, 0.36, 0.5, C.cap);
  r3.material('matte');
  r3.box(0, 0.36, 2, 0.62, 0.72, 0.4, C.trunk, 0);
}
function drawPalm(r3: Renderer3D, seed: number): void {
  r3.material('wood', seed);
  for (let i = 0; i < 6; i++) r3.cylinder(0.05 * i * i * 0.35, 0.2 + i * 0.36, 0, 0.15 - 0.01 * i, 0.38, C.trunk);
  r3.material('leaf', seed);
  r3.translate(0.44, 2.3, 0);
  for (let i = 0; i < 8; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 4 + seed);
    r3.rotateZ(-1.75 - 0.18 * (i % 2));
    r3.scale(0.16, 1.5, 0.5);
    r3.mesh(leafShape(), 0, 0, 0, C.leaf[i % 2]);
    r3.pop();
  }
}
function drawOasis(r3: Renderer3D): void {
  r3.material('grass', 3);
  r3.cylinder(0, 0.02, 0, 1.75, 0.08, C.bank);
  r3.material('water', 2);
  r3.cylinder(0, 0.05, 0, 1.4, 0.06, C.water);
  r3.material('stone', 4);
  for (let i = 0; i < 7; i++) r3.box(1.55 * Math.cos(i * 0.9), 0.1, 1.55 * Math.sin(i * 0.9), 0.4, 0.2, 0.34, C.slab, 0.08);
}
function drawJar(r3: Renderer3D, color: Color): void {
  r3.material('ceramic');
  r3.mesh(jar(), 0, 0, 0, color);
}

function still(r3: Renderer3D, { columns, rows }: BoardSize): void {
  const night = r3.theme.dark;
  r3.material('earth', 1);
  r3.box(0, SAND - 0.3, 0, 90, 0.6, 90, C.sand, 0);
  for (const [x, z, wide, deep, high] of [[-15, -15, 9, 5, 1.6], [6, -19, 11, 5, 2], [17, -9, 6, 8, 1.4], [-17, 5, 5, 7, 1], [15, 9, 6, 6, 0.8]]) {
    r3.push();
    r3.translate(x, SAND - 0.1, z);
    r3.scale(wide, high, deep);
    r3.mesh(dune(), 0, 0, 0, C.sand);
    r3.pop();
  }
  // The wind has drawn the sand.
  for (let i = 0; i < 34; i++) {
    // Whole steps over two primes: no place comes twice before all have come.
    const [x, z] = [(((i * 137) % 101) / 101 - 0.5) * 30, (((i * 61) % 97) / 97 - 0.5) * 26];
    if (Math.abs(x) > columns / 2 + 0.8 || Math.abs(z) > rows / 2 + 0.6) r3.box(x, SAND + 0.012, z, 1.2 + (i % 3) * 0.4, 0.03, 0.07, C.sandDark, 0.01);
  }
  // The rug, with its border and its fringes.
  const [half, long] = [columns / 2 + 0.12, rows / 2 + 0.12];
  r3.material('cloth', 2);
  r3.box(0, -0.035, 0, 2 * half, 0.06, 2 * long, C.edge, 0.02);
  for (const end of [-1, 1]) for (let i = 0; i < 24; i++) r3.box(-half + 0.12 + (i * (2 * half - 0.24)) / 23, -0.04, end * (long + 0.1), 0.07, 0.03, 0.26, C.fringe, 0);
  r3.box(0, -0.03, 0, 2 * half - 0.16, 0.055, 2 * long - 0.16, C.gold, 0.01);
  r3.material('felt', 3);
  r3.box(0, -0.028, 0, 2 * half - 0.24, 0.056, 2 * long - 0.24, night ? C.rugNight : C.rug, 0);
  const [side, back] = [columns / 2, rows / 2];
  at(r3, -side - 3.9, 0.4, 0.16, 1, () => drawPyramid(r3));
  at(r3, -side - 6.6, -5.4, 0.3, 0.8, () => drawPyramid(r3));
  at(r3, 2.1, -back - 5.1, 0.12, 0.9, () => drawPyramid(r3));
  at(r3, side + 3.3, 0.9, 0, 1.05, () => drawOasis(r3));
  for (const [x, z, turn, size] of [[side + 1.7, -1.1, 0.4, 0.95], [side + 5.1, 2.3, 2.4, 1.1], [side + 5.3, -2.2, 3.4, 1.2], [-side - 1.4, 4.6, 1, 0.9], [-2.6, -back - 1.7, 0.8, 0.8], [3.6, -back - 1.5, 2.6, 0.72], [-1.2, -back - 4.6, 4, 1], [-3.4, back + 2.3, 2, 0.8]]) at(r3, x, z, turn, size, () => drawPalm(r3, turn));
  for (const [x, z, size] of [[-side - 0.75, -3.4, 0.95], [-side - 1.35, -2.7, 0.7], [side + 0.8, 3.9, 0.9], [-0.7, -back - 0.95, 0.62], [0, -back - 0.8, 0.45]]) at(r3, x, z, 0, size, () => drawJar(r3, C.clay));
}

/** It sits and looks at who plays. Its tail swings, and it jumps for joy at the end. */
function drawCat(r3: Renderer3D, hop: number, swing: number, blink: boolean): void {
  r3.material('fur');
  r3.push();
  r3.translate(0, hop, 0);
  const part = (x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color) => {
    r3.push();
    r3.translate(x, y, z);
    r3.scale(wide, high, deep);
    r3.mesh(round(), 0, 0, 0, color);
    r3.pop();
  };
  part(0, 0, 0.02, 0.27, 0.62, 0.3, C.fur);
  for (const side of [-1, 1]) {
    part(side * 0.12, 0, 0.27, 0.075, 0.1, 0.12, C.furLight);
    r3.cone(side * 0.15, 0.98, 0.06, 0.09, 0.2, C.fur);
  }
  part(0, 0.5, 0.1, 0.25, 0.42, 0.23, C.fur);
  r3.material('enamel');
  r3.cylinder(0, 0.43, 0.09, 0.27, 0.07, C.collar);
  r3.sphere(0, 0.4, 0.37, 0.05, C.gold);
  for (const side of [-1, 1]) r3.box(side * 0.1, 0.75, 0.31, 0.085, blink ? 0.015 : 0.09, 0.03, C.eye, 0.01);
  r3.box(0, 0.655, 0.325, 0.05, 0.03, 0.03, C.nose, 0);
  r3.material('fur');
  r3.translate(0.22, 0.07, -0.1);
  r3.rotateY(-0.5 + swing);
  for (let i = 0; i < 5; i++) r3.sphere(0.11 * i, 0.012 * i * i, 0.02 * i * i, 0.075, i === 4 ? C.furLight : C.fur);
  r3.pop();
}

export const setting: Setting = {
  look,
  still,
  moving(r3, place, { won, time }) {
    const [x, z] = place(CAT.x, CAT.y);
    const calm = r3.reducedMotion;
    r3.shadow(x, 0.006, z, 0.8, 0.8);
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateY(-0.25);
    drawCat(r3, won === null || calm ? 0 : 0.35 * Math.abs(Math.sin(won * 6)), calm ? 0 : 0.3 * Math.sin(time * 1.3), !calm && time % 4.3 < 0.13);
    r3.pop();
  },
  stand(r3, x, z, rise) {
    r3.material('stone', 6);
    r3.box(x, rise / 2 - 0.004, z, 1.1, rise - 0.004, 1.48, C.slab, 0.04);
  },
};
