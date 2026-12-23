/** The three giants. Each weak point is a round window: shut with a cross of wood, ajar with a glimmer, or wide open and lit. */
import type { Renderer3D } from '../../gl3d/types';
import { egg, glow, slat } from './models';
import type { Palette } from './palette';
import { type Giant, type WeakPoint, WHEEL } from './rules';
import type { GiantKind } from './waves';

function drawWindow(r3: Renderer3D, c: Palette, point: WeakPoint, x: number, y: number, z: number, size: number, time: number): void {
  const { open, hint, hits } = point;
  r3.push();
  r3.translate(x, y, z);
  r3.scale(size);
  r3.rotateX(Math.PI / 2);
  r3.cylinder(0, 0, 0, 0.98, 0.24, hits > 0 ? c.brass : c.woodDark);
  r3.pop();
  if (hits <= 0) {
    // Beaten: it stays lit with a smile.
    r3.box(x, y, z + 0.14 * size, 1 * size, 0.12, 0.1, c.lampPale);
    slat(r3, x - 0.55 * size, y + 0.14, z + 0.14 * size, 0.3 * size, 0.12, 0.1, -0.7, c.lampPale);
    slat(r3, x + 0.55 * size, y + 0.14, z + 0.14 * size, 0.3 * size, 0.12, 0.1, 0.7, c.lampPale);
    return;
  }
  if (open) {
    const beat = 1 + 0.08 * Math.sin(time * 9);
    egg(r3, x, y, z + 0.2 * size, 1.6 * size * beat, 1.6 * size * beat, 0.8 * size, c.lampPale);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * 2 * Math.PI + time;
      slat(r3, x + Math.cos(angle) * 1.2 * size, y + Math.sin(angle) * 1.2 * size, z + 0.1, 0.42 * size, 0.2 * size, 0.12, angle, c.danger);
    }
    glow(r3, x, y, z + 0.7 * size, 4.4 * size);
    return;
  }
  r3.push();
  r3.translate(x, y, z + 0.13 * size);
  r3.rotateX(Math.PI / 2);
  r3.cylinder(0, 0, 0, 0.8 * size, 0.1, c.woodDark);
  r3.pop();
  if (hint > 0) egg(r3, x, y, z + 0.2 * size, 1.4 * size * hint, 0.5 * size, 0.3, c.lamp);
  else for (let side = -1; side <= 1; side += 2) slat(r3, x, y, z + 0.2 * size, 1.4 * size, 0.18 * size, 0.1, (side * Math.PI) / 4, c.woodLight);
}

/** Half of the width and of the thickness of the paper moon. */
const MOON = { half: 5.2, depth: 1.8 } as const;

export interface GiantPose { time: number; struck: number; swell: number }

export function drawGiant(r3: Renderer3D, c: Palette, giant: Giant, { time, struck, swell }: GiantPose): void {
  r3.push();
  r3.scale(1 + 0.05 * swell + 0.04 * struck, 1 + 0.12 * swell - 0.06 * struck, 1);
  drawBody(r3, c, giant.kind, time, giant.points.length > 0 && giant.points[0].angle, swell);
  if (giant.kind === 'carousel') {
    for (const point of giant.points) {
      const z = Math.cos(point.angle) * WHEEL * 0.62;
      r3.box(point.offset, 0.9, z, 0.1, 2.6, 0.1, c.brass);
      drawWindow(r3, c, point, point.offset, 0, z + 0.3, 0.86, time);
      egg(r3, point.offset, -0.1, z - 0.2, 2, 2, 1, c.papers.twin.body);
    }
  } else {
    for (const point of giant.points) {
      const { offset } = point;
      const y = giant.kind === 'carp' ? 0 : giant.heart ? -0.3 : 0.3 - Math.abs(offset) * 0.2;
      // On the skin of the giant, which bends away on both sides.
      const z = giant.kind === 'carp' ? 1.55 - Math.abs(offset) * 0.14 : 0.1 + MOON.depth * Math.sqrt(Math.max(0, 1 - (offset / MOON.half) ** 2));
      drawWindow(r3, c, point, offset, y, z, giant.heart ? 1.35 : 0.86, time);
    }
  }
  r3.pop();
}

/** Also drawn alone, when the giant goes home. */
export function drawBody(r3: Renderer3D, c: Palette, kind: GiantKind, time: number, angle: number | false, swell = 0): void {
  if (kind === 'carp') {
    const { body, light, dark, pale } = c.papers.plain;
    egg(r3, 0, 0, 0, 9.6, 3.8, 3, body);
    egg(r3, 0, -0.5, 0.35, 8.2, 2.5, 2.7, light);
    // Head on the right, with a round mouth that swells before it blows.
    egg(r3, 4.3, 0.1, 0, 3, 3, 2.6, c.papers.shield.body);
    r3.push();
    r3.translate(5.6, -0.2, 0.3);
    r3.rotateZ(-Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.55 + 0.35 * swell, 0.4, c.danger);
    r3.pop();
    egg(r3, 4.5, 0.75, 1.05, 0.9, 0.9, 0.5, c.lampPale);
    r3.box(4.6, 0.75, 1.32, 0.34, 0.44, 0.1, c.eye);
    for (let i = 0; i < 6; i++) r3.box(-3.9 + i * 1.25, 1.75 - Math.abs(i - 2.5) * 0.16, 0.3, 0.9, 0.5, 0.2, i % 2 === 0 ? pale : dark, 0.08);
    const swing = Math.sin(time * 2.4) * 0.35;
    r3.push();
    r3.translate(-4.5, 0, 0);
    r3.rotateY(swing);
    slat(r3, -1, 0.85, 0, 2.4, 0.9, 0.2, -0.65, c.papers.dancer.body);
    slat(r3, -1, -0.85, 0, 2.4, 0.9, 0.2, 0.65, c.papers.dancer.body);
    slat(r3, -1.1, 0.8, 0.12, 1.8, 0.2, 0.1, -0.65, pale);
    slat(r3, -1.1, -0.8, 0.12, 1.8, 0.2, 0.1, 0.65, pale);
    r3.pop();
    slat(r3, 1.6, -1.9, 0.9, 1.9, 0.7, 0.14, 0.6 + swing * 0.5, c.papers.dancer.body);
    slat(r3, -1.6, -1.9, 0.9, 1.9, 0.7, 0.14, 0.6 - swing * 0.5, c.papers.dancer.body);
  } else if (kind === 'carousel') {
    r3.cylinder(0, -1.7, 0, 4.5, 0.5, c.papers.diver.body);
    r3.cylinder(0, -1.4, 0, 4.2, 0.14, c.brass);
    r3.cylinder(0, 0.4, 0, 0.7, 4.2, c.papers.twin.light);
    r3.cylinder(0, 2.2, 0, 4.6, 0.4, c.danger);
    r3.push();
    r3.translate(0, 3.2, 0);
    r3.scale(1, 1, 0.9);
    r3.cone(0, 0, 0, 4.5, 1.7, c.papers.twin.body);
    r3.pop();
    r3.sphere(0, 4.2, 0, 0.42, c.lamp);
    for (let i = 0; i < 14; i++) {
      const turn = (angle || 0) + (i / 14) * 2 * Math.PI;
      r3.box(Math.sin(turn) * 4.6, 2.05, Math.cos(turn) * 4.6, 0.5, 0.6, 0.3, i % 2 === 0 ? c.lampPale : c.papers.shield.body, 0.1);
      r3.box(Math.sin(turn) * 4.4, -1.7, Math.cos(turn) * 4.4, 0.3, 0.3, 0.3, i % 2 === 0 ? c.lamp : c.papers.dancer.light);
    }
  } else {
    r3.push();
    r3.scale(1, 0.86, MOON.depth / MOON.half);
    r3.sphere(0, 0, 0, MOON.half, c.moon);
    r3.pop();
    // Sleepy eyes, round cheeks and craters: a face that laughs when it is beaten.
    for (let side = -1; side <= 1; side += 2) {
      egg(r3, side * 1.7, 2.1, 1.6, 1.5, 0.9, 0.6, c.crater);
      r3.box(side * 1.7, 1.9, 1.95, 1.1, 0.16, 0.12, c.eye);
      slat(r3, side * 2.35, 2.05, 1.85, 0.4, 0.14, 0.12, side * 0.8, c.eye);
      egg(r3, side * 3.1, 0.95, 1.5, 0.9, 0.55, 0.4, c.papers.dancer.light);
    }
    r3.push();
    r3.translate(0, -2.5, 1.75);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.5 + 0.35 * swell, 0.2, c.danger);
    r3.pop();
    egg(r3, -3.6, 2.4, 0.9, 1, 0.9, 0.6, c.crater);
    egg(r3, 3.4, -2.2, 1.1, 1.2, 0.9, 0.6, c.crater);
    r3.cone(0, 5.1, 0, 1.1, 1.8, c.papers.twin.body);
    r3.sphere(0, 6, 0, 0.3, c.lamp);
  }
}
