/** Around the quay: moored boats, gulls, buoys, and the harbour with its houses and its lighthouse. The water is at the height 0. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, type Thing } from '../../tiles/around';
import { C } from './view2d';

const STONE = hex(0xa9a698);
const CAP = hex(0xc9c4b2);
const WALLS = [hex(0xf4dfb6), hex(0xe3a48a), hex(0xcfe0dc)];
const ROOFS = [hex(0xa8503a), hex(0x4f6b7d), hex(0x8a4538)];
const PANE = hex(0x7fa8bf);
const LIT = hex(0xffd27a);
const GULL = hex(0xfafafa);
const WING = hex(0xaeb9c4);
const BEAK = hex(0xf0a030);
const GREEN = hex(0x3f8f6b);
const WICKER = hex(0xb98a4e);

/** `flap`: how far the wings go up; null when it stands. */
export function drawGull(r3: Renderer3D, flap: number | null) {
  r3.material('matte');
  r3.push();
  r3.scale(0.8, 0.8, 1.6);
  drawDot(r3, 0, 0.16, 0, 0.12, GULL);
  r3.pop();
  drawDot(r3, 0, 0.25, 0.17, 0.075, GULL);
  r3.box(0, 0.14, -0.22, 0.09, 0.03, 0.12, WING, 0);
  r3.box(0, 0.24, 0.265, 0.03, 0.03, 0.08, BEAK, 0);
  for (const side of [-1, 1]) {
    drawDot(r3, side * 0.045, 0.275, 0.215, 0.014, C.eye);
    r3.push();
    r3.translate(side * 0.08, 0.18, 0);
    if (flap === null) r3.box(side * 0.01, 0, -0.05, 0.03, 0.11, 0.3, WING, 0.01);
    else {
      r3.rotateZ(side * flap);
      r3.box(side * 0.17, 0, 0, 0.36, 0.025, 0.15, GULL, 0);
      r3.box(side * 0.42, 0, -0.03, 0.18, 0.024, 0.1, WING, 0);
    }
    r3.pop();
  }
  if (flap === null) r3.box(0, 0.03, 0, 0.09, 0.08, 0.03, BEAK, 0);
}

function drawBuoy(r3: Renderer3D, color: Color, sway: number) {
  r3.rotateZ(sway * 0.16);
  r3.material('rubber');
  r3.cylinder(0, 0.05, 0, 0.2, 0.16, color);
  r3.cone(0, 0.32, 0, 0.17, 0.42, color);
  r3.cylinder(0, 0.27, 0, 0.125, 0.09, C.stripe);
  drawDot(r3, 0, 0.55, 0, 0.045, C.flag);
}

function drawDinghy(r3: Renderer3D, color: Color, sway: number) {
  r3.translate(0, 0.02 + sway * 0.02, 0);
  r3.rotateZ(sway * 0.04);
  r3.material('enamel');
  r3.box(0, 0.12, 0.08, 0.74, 0.3, 1.36, color, 0.14);
  r3.box(0, 0.13, 0.78, 0.44, 0.27, 0.36, color, 0.13);
  r3.material('wood');
  r3.box(0, 0.262, 0.1, 0.58, 0.05, 1.2, C.beam, 0.02);
  for (const z of [-0.28, 0.28]) r3.box(0, 0.3, z, 0.66, 0.05, 0.18, C.slat, 0.01);
  for (const side of [-1, 1]) {
    r3.box(side * 0.35, 0.29, 0.08, 0.05, 0.06, 1.3, C.slat, 0.02);
    r3.push();
    r3.translate(side * 0.16, 0.36, 0);
    r3.rotateY(side * 0.12);
    r3.box(0, 0, 0, 0.035, 0.035, 1.3, C.crate, 0);
    r3.box(0, 0, 0.6, 0.12, 0.025, 0.3, C.crate, 0);
    r3.pop();
  }
}

function drawSail(r3: Renderer3D, color: Color, sway: number) {
  r3.rotateZ(sway * 0.05);
  r3.material('enamel');
  r3.box(0, 0.12, 0, 1.3, 0.28, 0.44, color, 0.13);
  r3.material('wood');
  r3.cylinder(0.08, 0.95, 0, 0.025, 1.5, C.post);
  r3.material('sail');
  // Two sails in steps: narrower towards the top.
  for (let i = 0; i < 6; i++) {
    r3.box(-0.26 + i * 0.045, 0.42 + i * 0.19, 0, 0.6 - i * 0.09, 0.19, 0.03, i % 3 === 1 ? color : GULL, 0);
    if (i < 5) r3.box(0.27 - i * 0.025, 0.42 + i * 0.19, 0, 0.3 - i * 0.05, 0.19, 0.03, GULL, 0);
  }
}

function drawHouse(r3: Renderer3D, kind: number) {
  const lit = r3.theme.dark;
  r3.material('matte');
  r3.box(0, 0.55, 0, 1.3, 1.1, 0.9, WALLS[kind], 0.02);
  r3.material('earth');
  for (const way of [-1, 1]) {
    r3.push();
    r3.translate(0, 1.3, way * 0.27);
    r3.rotateX(way * 0.72);
    r3.box(0, 0, 0, 1.46, 0.08, 0.76, ROOFS[kind], 0.01);
    r3.pop();
  }
  r3.material('stone');
  r3.box(0.4, 1.55, -0.1, 0.18, 0.4, 0.18, STONE, 0);
  r3.material('wood');
  r3.box(-0.05, 0.3, 0.46, 0.28, 0.58, 0.04, C.roof, 0);
  r3.push();
  if (lit) r3.glow(1);
  r3.material('glass');
  for (const x of [-0.42, 0.4]) r3.box(x, 0.62, 0.46, 0.26, 0.3, 0.04, lit ? LIT : PANE, 0);
  r3.pop();
}

function drawLighthouse(r3: Renderer3D, time: number) {
  r3.material('enamel');
  for (let i = 0; i < 5; i++) r3.cylinder(0, 0.2 + i * 0.4, 0, 0.36 - i * 0.03, 0.4, i % 2 ? C.stripe : C.hull);
  r3.material('steel');
  r3.cylinder(0, 2.05, 0, 0.32, 0.07, C.hoop);
  r3.push();
  r3.glow(r3.theme.dark ? 1.2 : 0.3);
  r3.material('glass');
  r3.cylinder(0, 2.22, 0, 0.17, 0.28, LIT);
  r3.pop();
  r3.material('enamel');
  r3.cone(0, 2.48, 0, 0.27, 0.24, C.hull);
  if (r3.theme.dark) r3.halo(0, 2.22, 0.1, 1.5 + 0.5 * Math.sin(time * 1.4), [1, 0.8, 0.4, 0.5]);
}

/** Of cut stones, with a pale edge: the shore on both sides of the water. */
function drawShore(r3: Renderer3D, deep: number, side: number) {
  r3.material('stone', 4);
  r3.box(0, -0.2, 0, 24, 0.9, deep, STONE, 0.02);
  r3.box(0, 0.27, side * (deep / 2 - 0.12), 24, 0.12, 0.34, CAP, 0.02);
  for (let i = -4; i <= 4; i++) r3.box(i * 1.5 + 0.4, 0, side * (deep / 2 + 0.005), 0.03, 0.44, 0.01, C.beam, 0);
}
/** A post of iron with the rope that holds the boats. */
function drawBollard(r3: Renderer3D) {
  r3.material('steel');
  r3.cylinder(0, 0.13, 0, 0.1, 0.26, C.hoop);
  r3.cylinder(0, 0.27, 0, 0.15, 0.07, C.funnel);
  r3.cylinder(0, 0.32, 0, 0.09, 0.04, C.pale);
  r3.material('straw');
  for (const y of [0.07, 0.13]) r3.cylinder(0, y, 0, 0.19, 0.055, C.rope);
}
function drawCoil(r3: Renderer3D) {
  r3.material('straw');
  for (let i = 0; i < 3; i++) r3.cylinder(0, 0.03 + i * 0.055, 0, 0.29 - i * 0.035, 0.05, i % 2 ? WICKER : C.rope);
  r3.cylinder(0, 0.145, 0, 0.1, 0.05, C.beam);
}
/** Baskets for the crabs. */
function drawPots(r3: Renderer3D) {
  for (const [x, y, z, turn] of [[-0.24, 0, 0, 0.1], [0.26, 0, 0.05, -0.2], [0, 0.3, 0.02, 0.05]]) {
    r3.push();
    r3.translate(x, y, z);
    r3.rotateY(turn);
    r3.material('straw');
    r3.box(0, 0.14, 0, 0.4, 0.26, 0.34, WICKER, 0.09);
    r3.material('wood');
    for (const at of [-0.13, 0, 0.13]) r3.box(at, 0.15, 0, 0.03, 0.29, 0.36, C.beam, 0.01);
    r3.pop();
  }
}
function drawLoad(r3: Renderer3D) {
  for (const [x, y, z, size] of [[-0.22, 0, 0, 0.44], [0.28, 0, 0.06, 0.4], [0, 0.44, 0, 0.36]]) {
    r3.material('wood', x * 9 + 3);
    r3.box(x, y + size / 2, z, size * 0.9, size * 0.9, size * 0.9, C.crate, 0.01);
    for (const side of [-1, 1]) {
      r3.box(x, y + size / 2 + (side * size) / 2.4, z, size, size * 0.14, size, C.slat, 0.01);
      r3.box(x + (side * size) / 2.4, y + size / 2, z, size * 0.14, size, size * 0.98, C.slat, 0.01);
    }
  }
}
function drawBarrels(r3: Renderer3D) {
  for (const [x, z] of [[-0.2, 0], [0.22, 0.08], [0.02, -0.3]]) {
    r3.material('wood', x * 7 + 2);
    r3.cylinder(x, 0.24, z, 0.18, 0.48, C.barrel);
    r3.cylinder(x, 0.24, z, 0.2, 0.22, C.barrel);
    r3.material('steel');
    for (const y of [0.1, 0.38]) r3.cylinder(x, y, z, 0.193, 0.04, C.hoop);
  }
}

const wave = (time: number) => Math.sin(time * 1.1);
const flying = (far: number, high: number): Thing => [0, -5.4, 0, (r3, time) => {
  const a = time * 0.35 + far * 2;
  r3.translate(Math.sin(a) * far, high, Math.cos(a) * 1.6);
  r3.rotateY(a + Math.PI / 2);
  drawGull(r3, time === 0 ? 0.2 : 0.35 * Math.sin(time * 7) + 0.1);
}];
/** On the stones of the shore. */
const ashore = (draw: (r3: Renderer3D, time: number) => void) => (r3: Renderer3D, time: number) => {
  r3.translate(0, 0.33, 0);
  draw(r3, time);
};

export const HARBOUR: readonly Thing[] = [
  [0, -8.2, 0, (r3) => drawShore(r3, 3.4, 1)],
  [0, 6.7, 0, (r3) => drawShore(r3, 3, -1)],
  [-2.5, -8, 0.1, ashore((r3) => drawHouse(r3, 0))],
  [2.75, -7.5, 0, ashore(drawLighthouse)],
  [-2.9, -5.5, 0.15, (r3, time) => drawSail(r3, C.roof, wave(time))],
  [-2.55, 3.55, 1.45, (r3, time) => drawDinghy(r3, GREEN, wave(time))],
  [1.9, 3.5, -1.7, (r3, time) => drawDinghy(r3, C.roof, wave(time))],
  [4.1, 0.9, 0.12, (r3, time) => drawDinghy(r3, C.hull, wave(time))],
  [-0.9, 5.9, 0.15, ashore(drawPots)],
  [2.2, 5.95, -0.2, ashore(drawLoad)],
  [-2.6, 6, 0.4, ashore(drawBarrels)],
  [-0.8, -8.3, 0, ashore((r3) => drawHouse(r3, 1))],
  [1, -8.4, -0.08, ashore((r3) => drawHouse(r3, 2))],
  [2.7, -5.3, -0.2, (r3, time) => drawSail(r3, GREEN, wave(time))],
  [-4, -1.1, -0.15, (r3, time) => drawDinghy(r3, C.roof, wave(time))],
  [-3.7, 1.5, 0, (r3, time) => drawBuoy(r3, C.hull, wave(time))],
  [3.7, -1.9, 0, (r3, time) => drawBuoy(r3, GREEN, wave(time))],
  [-1.9, 5.6, 0, ashore(drawBollard)],
  [1.1, 5.6, 0, ashore(drawBollard)],
  [0.35, 5.8, 0, ashore(drawCoil)],
  // Far on the left, where a phone held flat has room.
  [-5.7, 2.2, 0.5, (r3, time) => drawSail(r3, GREEN, wave(time))],
  [-5.3, -2.8, 0, (r3, time) => drawBuoy(r3, GREEN, wave(time))],
  flying(2.2, 2), flying(3, 2.4),
];
