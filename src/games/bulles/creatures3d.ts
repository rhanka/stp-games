/**
 * The creatures with volume, in glass bubbles. They face +z, and measure 0.7 m at most for a bubble of 1 m. Round marks are flat cones
 * seen by their base: a disc for 30 triangles.
 */
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { CREATURES, type Palette } from './palette';
import { CLAM } from './rules';

const HALF = Math.PI / 2;

/** A disc that faces +z. */
export function disc(r3: Renderer3D, x: number, y: number, z: number, radius: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateX(-HALF);
  r3.cone(0, 0.01, 0, radius, 0.02, color);
  r3.pop();
}

/** A bar in the plane of the creature, from one point to another. */
function bar(r3: Renderer3D, ax: number, ay: number, bx: number, by: number, width: number, color: Color, z = 0): void {
  r3.push();
  r3.translate((ax + bx) / 2, (ay + by) / 2, z);
  r3.rotateZ(Math.atan2(by - ay, bx - ax));
  r3.box(0, 0, 0, Math.hypot(bx - ax, by - ay) + width * 0.5, width, width, color, 0);
  r3.pop();
}

function eyes(r3: Renderer3D, p: Palette, y: number, z: number, apart: number, radius: number, blink: boolean): void {
  for (let side = -1; side <= 1; side += 2) {
    if (blink) {
      r3.box(side * apart, y, z, radius * 2, 0.03, 0.02, p.ink);
      continue;
    }
    disc(r3, side * apart, y, z, radius, p.white);
    r3.box(side * apart, y - 0.005, z + 0.012, radius * 1.05, radius * 1.2, 0.02, p.ink);
  }
}

/** `pose` moves the limbs, from -1 to 1. */
export function drawCreature3D(r3: Renderer3D, p: Palette, kind: number, pose: number, blink: boolean): void {
  const { body, mark, dark } = CREATURES[kind];
  switch (kind) {
    case 0: // crab
      r3.box(0, -0.08, 0, 0.5, 0.3, 0.3, body, 0.13);
      for (let side = -1; side <= 1; side += 2) {
        bar(r3, side * 0.2, -0.16, side * 0.35, -0.24, 0.05, dark);
        bar(r3, side * 0.18, -0.22, side * 0.29, -0.33, 0.05, dark);
        bar(r3, side * 0.2, -0.02, side * 0.31, 0.12 + pose * 0.03, 0.07, dark);
        bar(r3, side * 0.31, 0.14 + pose * 0.03, side * 0.24, 0.3 + pose * 0.03, 0.1, body, 0.04);
        bar(r3, side * 0.32, 0.14 + pose * 0.03, side * 0.37, 0.29 + pose * 0.03, 0.09, body, 0.04);
        disc(r3, side * 0.13, -0.13, 0.155, 0.04, mark);
      }
      eyes(r3, p, 0.11, 0.13, 0.1, 0.085, blink);
      return;
    case 1: // starfish
      r3.push();
      r3.rotateZ(pose * 0.08);
      for (let arm = 0; arm < 5; arm++) {
        r3.push();
        r3.rotateZ((arm * 2 * Math.PI) / 5);
        r3.push();
        r3.scale(1, 1, 0.55);
        r3.cone(0, 0.19, 0, 0.19, 0.46, body);
        r3.pop();
        r3.box(0, 0.25, 0.07, 0.065, 0.065, 0.05, mark);
        r3.pop();
      }
      r3.pop();
      disc(r3, 0, 0, 0.11, 0.17, body);
      eyes(r3, p, 0.03, 0.125, 0.08, 0.07, blink);
      r3.box(0, -0.08, 0.13, 0.12, 0.03, 0.02, mark);
      return;
    case 2: // jellyfish
      r3.push();
      r3.translate(0, 0.06, 0);
      r3.scale(1, 0.95 + pose * 0.05, 0.8);
      r3.box(0, 0.05, 0, 0.56, 0.44, 0.5, body, 0.22);
      r3.pop();
      r3.box(0, -0.07, 0, 0.62, 0.08, 0.42, mark);
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.14;
        bar(r3, x, -0.1, x + pose * 0.04, -0.22, 0.065, mark, 0.05);
        bar(r3, x + pose * 0.04, -0.22, x - pose * 0.05, -0.36, 0.05, dark, 0.05);
      }
      for (let i = -1; i <= 1; i++) disc(r3, i * 0.14, 0.25 - Math.abs(i) * 0.05, 0.17, 0.038, mark);
      eyes(r3, p, 0.08, 0.21, 0.1, 0.075, blink);
      return;
    case 3: // fish
      r3.box(-0.06, 0, 0, 0.56, 0.4, 0.26, body, 0.13);
      r3.box(-0.04, 0, 0, 0.07, 0.41, 0.275, mark);
      r3.box(0.1, 0, 0, 0.06, 0.38, 0.27, mark);
      bar(r3, 0.2, 0.02, 0.36, 0.2 - pose * 0.04, 0.12, dark);
      bar(r3, 0.2, -0.02, 0.36, -0.2 - pose * 0.04, 0.12, dark);
      bar(r3, -0.06, 0.2, 0.08, 0.31, 0.1, dark);
      if (blink) r3.box(-0.2, 0.04, 0.14, 0.14, 0.03, 0.02, p.ink);
      else {
        disc(r3, -0.2, 0.04, 0.132, 0.09, p.white);
        r3.box(-0.215, 0.035, 0.145, 0.09, 0.1, 0.02, p.ink);
      }
      return;
    case 4: // turtle
      for (let side = -1; side <= 1; side += 2) {
        bar(r3, side * 0.17, 0.08, side * 0.33, 0.17 + pose * 0.05, 0.13, body);
        bar(r3, side * 0.16, -0.2, side * 0.27, -0.32 - pose * 0.03, 0.12, body);
      }
      r3.box(0, -0.06, 0.02, 0.52, 0.48, 0.3, dark, 0.15);
      r3.box(0, 0.25, 0.04, 0.25, 0.23, 0.24, body, 0.11);
      disc(r3, 0, -0.07, 0.175, 0.085, mark);
      for (let plate = 0; plate < 5; plate++) {
        const angle = (plate * 2 * Math.PI) / 5;
        r3.box(Math.sin(angle) * 0.165, -0.07 + Math.cos(angle) * 0.155, 0.16, 0.085, 0.085, 0.03, mark);
      }
      eyes(r3, p, 0.28, 0.165, 0.065, 0.05, blink);
      return;
    case 5: // urchin
      r3.box(0, 0, 0, 0.42, 0.42, 0.42, body, 0.21);
      for (let spine = 0; spine < 10; spine++) {
        r3.push();
        r3.rotateZ((spine * Math.PI) / 5 + pose * 0.06);
        r3.box(0, 0.26, 0, 0.055, 0.2, 0.055, body);
        r3.box(0, 0.37, 0, 0.075, 0.07, 0.075, mark);
        r3.pop();
      }
      eyes(r3, p, 0.03, 0.215, 0.09, 0.085, blink);
      r3.box(0, -0.1, 0.205, 0.1, 0.03, 0.02, mark);
      return;
    case CLAM:
      r3.box(0, 0.07, 0, 0.62, 0.36, 0.44, body, 0.17);
      r3.box(0, -0.16, 0, 0.66, 0.22, 0.46, dark, 0.1);
      r3.box(0, -0.055, 0.02, 0.6, 0.05, 0.46, mark);
      for (let rib = -1; rib <= 1; rib++) {
        r3.push();
        r3.translate(rib * 0.14, 0.09, 0.215);
        r3.rotateZ(-rib * 0.35);
        r3.box(0, 0, 0, 0.035, 0.24, 0.03, dark);
        r3.pop();
      }
  }
}

/** The glass around it: a coloured pane behind, a clear ball before, and the light of the sky on it. */
export function drawGlass3D(r3: Renderer3D, p: Palette, kind: number, fine: boolean): void {
  const { rim, glass, film, dark } = CREATURES[kind];
  const clam = kind === CLAM;
  // The rim is opaque and stands behind the creature: the outline stays sharp on the sunset.
  disc(r3, 0, 0, -0.2, 0.475, clam ? dark : rim);
  disc(r3, 0, 0, -0.17, 0.425, glass);
  if (fine) r3.sphere(0, 0, 0, 0.47, film);
  if (clam) return;
  r3.push();
  r3.translate(-0.24, 0.27, 0.32);
  r3.rotateZ(0.75);
  r3.box(0, 0, 0, 0.17, 0.07, 0.02, p.white);
  r3.pop();
  r3.box(0.25, -0.26, 0.32, 0.06, 0.06, 0.02, p.white);
}
