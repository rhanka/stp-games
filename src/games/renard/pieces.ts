/** The fox and the geese. In 2D each has a round token of its own; in 3D they stand on the board, turned to who looks at the start. */
import type { PieceLook } from '../../boards/types';
import { hex } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import { roundOf } from '../../gl/options';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot } from '../../tiles/around';
import { FOX } from './rules';

export const RUST = hex(0xdc6420);
export const CREAM = hex(0xfff3dc);
const INK = hex(0x2a1c18);
export const DOWN = hex(0xfafcff);
const WING = hex(0xc9d6e4);
const BEAK = hex(0xf59a23);
const SCARF = hex(0xd23b35);
/** The ground of the tokens. */
export const HAY = hex(0xf7dfae);
export const POND = hex(0x24567f);

function drawFlatFox(r: Renderer, x: number, y: number, size: number): void {
  const p = (...points: number[]) => points.map((value, i) => (i % 2 ? y : x) + value * size);
  for (const side of [-1, 1]) {
    r.poly(p(side * 0.68, -0.72, side * 0.12, -0.38, side * 0.62, 0.02), RUST);
    r.poly(p(side * 0.6, -0.55, side * 0.36, -0.38, side * 0.56, -0.2), INK);
  }
  r.poly(p(-0.62, -0.1, -0.3, -0.42, 0.3, -0.42, 0.62, -0.1, 0.1, 0.66, -0.1, 0.66), RUST);
  for (const side of [-1, 1]) {
    r.poly(p(side * 0.62, -0.08, side * 0.2, 0.1, 0, 0.62, side * 0.1, 0.66), CREAM);
    r.circle(x + side * 0.24 * size, y - 0.08 * size, 0.09 * size, INK);
  }
  r.circle(x, y + 0.58 * size, 0.13 * size, INK);
}

function drawFlatGoose(r: Renderer, x: number, y: number, size: number): void {
  const at = (across: number, down: number) => [x + across * size, y + down * size] as const;
  r.poly([...at(-0.82, 0.02), ...at(-0.3, 0.1), ...at(-0.4, 0.52)], DOWN);
  r.line(...at(-0.28, 0.32), ...at(0.18, 0.32), 0.58 * size, DOWN);
  r.line(...at(0.26, 0.28), ...at(0.3, -0.42), 0.26 * size, DOWN);
  r.circle(...at(0.34, -0.46), 0.21 * size, DOWN);
  r.poly([...at(0.5, -0.6), ...at(0.88, -0.42), ...at(0.5, -0.32)], BEAK);
  r.line(...at(0.16, -0.04), ...at(0.42, -0.04), 0.15 * size, SCARF);
  r.line(...at(-0.32, 0.32), ...at(0.02, 0.36), 0.24 * size, WING);
  r.circle(...at(0.38, -0.5), 0.06 * size, INK);
}

function drawSolidFox(r3: Renderer3D): void {
  r3.material('fur');
  const egg = (x: number, y: number, z: number, wide: number, high: number, deep: number, color = RUST) => {
    r3.push();
    r3.translate(x, y, z);
    r3.scale(wide, high, deep);
    r3.sphere(0, 0, 0, 1, color);
    r3.pop();
  };
  egg(0, 0.24, -0.07, 0.2, 0.25, 0.2);
  egg(0, 0.3, 0.05, 0.12, 0.2, 0.11, CREAM);
  egg(0, 0.62, 0.05, 0.21, 0.17, 0.17);
  // The tail, around the feet.
  egg(0.24, 0.1, -0.06, 0.1, 0.1, 0.2);
  egg(0.23, 0.1, 0.14, 0.075, 0.075, 0.12, CREAM);
  for (const side of [-1, 1]) {
    egg(side * 0.1, 0.57, 0.15, 0.09, 0.075, 0.09, CREAM);
    r3.box(side * 0.075, 0.11, 0.13, 0.07, 0.22, 0.08, INK, 0.02);
    r3.push();
    r3.translate(side * 0.13, 0.82, 0.02);
    r3.rotateZ(-side * 0.22);
    r3.cone(0, 0, 0, 0.085, 0.2, RUST);
    r3.cone(0, 0.06, 0, 0.055, 0.12, INK);
    r3.pop();
  }
  r3.push();
  r3.translate(0, 0.57, 0.25);
  r3.rotateX(Math.PI / 2);
  r3.cone(0, 0, 0, 0.085, 0.2, RUST);
  r3.pop();
  r3.material('ceramic');
  drawDot(r3, 0, 0.575, 0.36, 0.04, INK);
  for (const side of [-1, 1]) drawDot(r3, side * 0.085, 0.67, 0.2, 0.033, INK);
}

function drawSolidGoose(r3: Renderer3D): void {
  const egg = (x: number, y: number, z: number, wide: number, high: number, deep: number, color = DOWN) => {
    r3.push();
    r3.scale(wide, high, deep);
    drawDot(r3, x / wide, y / high, z / deep, 1, color);
    r3.pop();
  };
  r3.material('fur');
  egg(0, 0.23, -0.05, 0.2, 0.17, 0.27);
  for (const side of [-1, 1]) egg(side * 0.16, 0.26, -0.08, 0.06, 0.11, 0.2, WING);
  r3.push();
  r3.translate(0, 0.44, 0.19);
  r3.rotateX(0.3);
  r3.cylinder(0, 0, 0, 0.06, 0.4, DOWN);
  r3.pop();
  egg(0, 0.66, 0.26, 0.095, 0.085, 0.115);
  r3.push();
  r3.translate(0, 0.31, -0.32);
  r3.rotateX(-1.1);
  r3.cone(0, 0, 0, 0.08, 0.18, DOWN);
  r3.pop();
  r3.material('cloth');
  r3.cylinder(0, 0.44, 0.19, 0.09, 0.07, SCARF);
  r3.material('satin');
  r3.box(0, 0.64, 0.4, 0.08, 0.045, 0.16, BEAK, 0.015);
  for (const side of [-1, 1]) {
    drawDot(r3, side * 0.075, 0.69, 0.31, 0.024, INK);
    r3.box(side * 0.08, 0.025, 0.02, 0.09, 0.05, 0.15, BEAK, 0.01);
  }
}

export const piece: PieceLook = {
  radius: 0.36,
  // Half of a goose: twice this is kept free above the far places.
  height: 0.4,
  drawFlat(r, x, y, radius, kind) {
    const fox = kind === FOX;
    r.circle(x, y + radius * 0.12, radius, [0, 0, 0, 0.3]);
    r.circle(x, y, radius, fox ? HAY : POND);
    r.circle(x, y, radius, fox ? RUST : DOWN, roundOf(0, Math.max(1.5, radius * 0.1)));
    if (fox) drawFlatFox(r, x, y, radius * 0.9);
    else drawFlatGoose(r, x, y, radius * 0.82);
  },
  drawSolid(r3, kind) {
    r3.push();
    if (kind === FOX) {
      r3.rotateY(0.35);
      r3.scale(1.12);
      drawSolidFox(r3);
    } else {
      // Seen from above, a goose is known by its side: the long neck, then the back.
      r3.rotateY(0.95);
      r3.scale(1.18);
      drawSolidGoose(r3);
    }
    r3.pop();
  },
};
