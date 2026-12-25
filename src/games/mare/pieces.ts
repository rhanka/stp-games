/** The two frogs. The green one is slim, with a white flower on its head; the red one is wide, with dark spots and a brow over each eye. */
import type { PieceLook } from '../../boards/types';
import { hex, mix } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot } from '../../tiles/around';

export const GREEN = hex(0x2f7d3b);
export const RED = hex(0xe2622a);
const BELLY = hex(0xfff0c9);
const SPOT = hex(0x6a2415);
const INK = hex(0x1b1a1c);
export const PETAL = hex(0xfffaf4);
const GOLD = hex(0xf5b92e);
/** The ground of the two tokens. */
export const DAY = hex(0xfff3cf);
export const DUSK = hex(0x23304f);

function drawFlower(r: Renderer, x: number, y: number, size: number): void {
  // 1.257: a fifth of a turn.
  for (let i = 0; i < 5; i++) r.circle(x + Math.cos(i * 1.257 - 1.57) * size, y + Math.sin(i * 1.257 - 1.57) * size, size * 0.72, PETAL);
  r.circle(x, y, size * 0.62, GOLD);
}

/** Its face, as wide as `size` on each side. */
function drawFace(r: Renderer, x: number, y: number, size: number, red: boolean): void {
  const color = red ? RED : GREEN;
  const wide = red ? 0.86 : 0.7;
  r.line(x - (wide - 0.4) * size, y + 0.2 * size, x + (wide - 0.4) * size, y + 0.2 * size, 0.84 * size, color);
  for (const side of [-1, 1]) {
    r.circle(x + side * 0.42 * size, y - 0.28 * size, 0.27 * size, color);
    r.circle(x + side * 0.42 * size, y - 0.3 * size, 0.18 * size, PETAL);
    r.circle(x + side * 0.4 * size, y - 0.28 * size, 0.1 * size, INK);
  }
  r.line(x - 0.36 * size, y + 0.28 * size, x, y + 0.38 * size, 0.08 * size, INK);
  r.line(x, y + 0.38 * size, x + 0.36 * size, y + 0.28 * size, 0.08 * size, INK);
  if (!red) {
    drawFlower(r, x, y - 0.56 * size, 0.2 * size);
    return;
  }
  for (const side of [-1, 1]) {
    r.line(x + side * 0.2 * size, y - 0.44 * size, x + side * 0.66 * size, y - 0.56 * size, 0.13 * size, SPOT);
    r.circle(x + side * 0.64 * size, y + 0.14 * size, 0.1 * size, SPOT);
  }
  r.circle(x, y - 0.06 * size, 0.1 * size, SPOT);
}

function drawFrog(r3: Renderer3D, red: boolean): void {
  const color = red ? RED : GREEN;
  const limb = mix(color, INK, 0.18);
  const egg = (x: number, y: number, z: number, wide: number, high: number, deep: number, look: Color) => {
    r3.push();
    r3.translate(x, y, z);
    r3.scale(wide, high, deep);
    r3.sphere(0, 0, 0, 1, look);
    r3.pop();
  };
  r3.material('satin');
  const w = red ? 1.2 : 1;
  egg(0, 0.2, -0.06, 0.19 * w, 0.17, 0.25, color);
  egg(0, 0.17, 0.09, 0.14 * w, 0.13, 0.13, BELLY);
  egg(0, 0.32, 0.11, 0.2 * w, 0.125, 0.17, color);
  for (const side of [-1, 1]) {
    egg(side * 0.2 * w, 0.13, -0.14, 0.09, 0.11, 0.17, limb);
    egg(side * 0.25 * w, 0.055, 0.02, 0.06, 0.03, 0.12, limb);
    egg(side * 0.15 * w, 0.1, 0.17, 0.04, 0.1, 0.045, limb);
    egg(side * 0.17 * w, 0.045, 0.23, 0.06, 0.025, 0.07, limb);
    egg(side * 0.115 * w, 0.44, 0.13, 0.075, 0.075, 0.07, color);
    egg(side * 0.12 * w, 0.45, 0.175, 0.055, 0.058, 0.045, PETAL);
    drawDot(r3, side * 0.115 * w, 0.455, 0.21, 0.03, INK);
    // The mouth, from one cheek to the middle.
    r3.push();
    r3.translate(side * 0.075 * w, 0.29, 0.27);
    r3.rotateY(side * 0.35);
    r3.rotateZ(side * 0.2);
    r3.box(0, 0, 0, 0.15 * w, 0.014, 0.02, INK, 0);
    r3.pop();
  }
  if (red) {
    for (const [x, y, z, size] of [[0, 0.36, -0.13, 0.055], [-0.12, 0.31, -0.19, 0.045], [0.13, 0.32, -0.15, 0.05], [0.02, 0.27, -0.27, 0.05], [0, 0.44, 0.06, 0.035]]) drawDot(r3, x, y, z, size, SPOT);
    for (const side of [-1, 1]) {
      r3.push();
      r3.translate(side * 0.14, 0.52, 0.15);
      r3.rotateZ(side * 0.25);
      r3.box(0, 0, 0, 0.15, 0.035, 0.1, SPOT, 0.012);
      r3.pop();
    }
    return;
  }
  r3.material('matte');
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(0, 0.44, 0.03);
    r3.rotateY(i * 1.047);
    r3.rotateX(0.95);
    r3.cone(0, 0.08, 0, 0.055, 0.17, PETAL);
    r3.pop();
  }
  drawDot(r3, 0, 0.48, 0.03, 0.055, GOLD);
}

export const piece: PieceLook = {
  radius: 0.36,
  height: 0.28,
  drawFlat(r, x, y, radius, kind) {
    const red = kind === 2;
    r.circle(x, y + radius * 0.12, radius, [0, 0, 0, 0.3]);
    r.circle(x, y, radius, red ? DUSK : DAY);
    r.circle(x, y, radius, red ? RED : GREEN, roundOf(0, Math.max(1.5, radius * 0.12)));
    drawFace(r, x, y + radius * 0.06, radius * 0.84, red);
  },
  drawSolid(r3, kind) {
    r3.push();
    // Both are seen from the front, each a little towards the middle of the pond.
    r3.rotateY(kind === 2 ? -0.35 : 0.35);
    r3.scale(1.22);
    drawFrog(r3, kind === 2);
    r3.pop();
  },
};
