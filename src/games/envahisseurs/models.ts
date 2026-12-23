/** Everything with a volume: visitors and their paper ships, the cart and its driver. Each one is built around the origin of the group. */
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import type { Palette, Paper } from './palette';
import type { Power } from './rules';
import type { Kind } from './waves';

/** Warm halo that faces the player. The soft shape of the renderer is a glow here: the look of the scene gives it its colour. */
export function glow(r3: Renderer3D, x: number, y: number, z: number, width: number, height = width): void {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateX(Math.PI / 2);
  r3.shadow(0, 0, 0, width, height);
  r3.pop();
}

/** A sphere stretched along each axis. */
export function egg(r3: Renderer3D, x: number, y: number, z: number, width: number, height: number, depth: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(width, height, depth);
  r3.sphere(0, 0, 0, 0.5, color);
  r3.pop();
}

/** Box turned around the axis of the look. Its edges stay sharp, as those of every small thing here: many are drawn at once. */
export function slat(r3: Renderer3D, x: number, y: number, z: number, width: number, height: number, depth: number, angle: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateZ(angle);
  r3.box(0, 0, 0, width, height, depth, color, 0);
  r3.pop();
}

/** Round head, two big eyes and two antennae. It looks at the player. */
function drawHead(r3: Renderer3D, c: Palette, x: number, y: number, size: number, sway: number): void {
  r3.push();
  r3.translate(x, y, 0);
  r3.rotateZ(sway);
  r3.scale(size);
  r3.sphere(0, 0, 0, 0.42, c.skin);
  for (let side = -1; side <= 1; side += 2) {
    r3.box(side * 0.17, 0.05, 0.37, 0.15, 0.22, 0.1, c.eye, 0);
    r3.box(side * 0.14, 0.1, 0.42, 0.05, 0.07, 0.04, c.lampPale);
    slat(r3, side * 0.22, 0.5, 0, 0.06, 0.34, 0.06, -side * 0.35, c.skinDark);
    r3.box(side * 0.28, 0.68, 0, 0.15, 0.15, 0.15, c.lamp, 0);
  }
  r3.pop();
}

/** Paper lantern lit from inside, with its two wooden rings and its tassel. */
function drawLampion(r3: Renderer3D, c: Palette, paper: Paper, x: number, radius: number, flame: 'round' | 'flat' | 'none'): void {
  egg(r3, x, 0, 0, radius * 2, radius * 1.74, radius * 2, paper.body);
  // The flame shows through the paper: a small round light well ahead of the body, so that its edge stays clean.
  if (flame === 'round') egg(r3, x, -radius * 0.08, radius * 0.72, radius * 1.05, radius * 0.95, radius * 0.8, paper.light);
  if (flame === 'flat') {
    // Small lanterns are many: a disc is enough for them.
    r3.push();
    r3.translate(x, -radius * 0.08, radius * 0.86);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, radius * 0.56, radius * 0.3, paper.light);
    r3.pop();
  }
  r3.cylinder(x, radius * 0.84, 0, radius * 0.5, radius * 0.2, paper.dark);
  r3.cylinder(x, -radius * 0.84, 0, radius * 0.44, radius * 0.18, paper.dark);
  r3.box(x, -radius * 1.16, 0, 0.12, radius * 0.5, 0.12, c.danger, 0);
}

export interface Pose {
  /** Seconds, for what floats. 0 with reduced motion. */
  time: number;
  /** From 0 to 1 while it breathes in. */
  swell: number;
  /** From 1 to 0 after a hit. */
  squash: number;
  /** From 0 to 1 while it announces its trick. */
  warn: number;
  hits: number;
  diving: boolean;
}

export function drawShip(r3: Renderer3D, c: Palette, kind: Kind, pose: Pose): void {
  const { time, swell, squash, warn, hits } = pose;
  const paper = c.papers[kind];
  const sway = Math.sin(time * 2.1) * 0.07;
  r3.push();
  r3.rotateX(0.12);
  if (warn > 0) r3.rotateZ(kind === 'dancer' ? 0.5 * warn : 0.22 * Math.sin(time * 34) * warn);
  else r3.rotateZ(sway);
  r3.scale(1 + 0.3 * swell + 0.22 * squash, 1 + 0.3 * swell - 0.26 * squash, 1 + 0.3 * swell);
  glow(r3, 0, 0, -0.7, 3.1);
  switch (kind) {
    case 'plain':
      drawLampion(r3, c, paper, 0, 0.82, 'round');
      drawHead(r3, c, 0, 1.06, 1, -sway * 2);
      break;
    case 'shield':
      drawLampion(r3, c, paper, 0, 0.8, hits > 1 ? 'none' : 'round');
      drawHead(r3, c, 0, 1.06, 1, -sway * 2);
      if (hits > 1) {
        // The parasol opens towards the harbour: a wide round shape that no other ship has.
        r3.push();
        r3.translate(0, -0.32, 0.72);
        r3.rotateX(Math.PI * 0.62);
        r3.cylinder(0, 0, 0, 1.12, 0.07, paper.pale);
        r3.cone(0, 0.24, 0, 1.02, 0.46, paper.body);
        r3.sphere(0, 0.5, 0, 0.13, c.brass);
        for (let i = 0; i < 4; i++) {
          r3.push();
          r3.rotateY((i * Math.PI) / 4);
          r3.box(0, 0.05, 0, 2.2, 0.05, 0.1, paper.dark);
          r3.pop();
        }
        r3.pop();
      } else slat(r3, 0.5, -0.5, 0.6, 0.08, 0.7, 0.08, 0.6, c.woodLight);
      break;
    case 'diver': {
      // A paper swallow: long wings swept back, and a forked tail.
      // It leans over: the player sees the whole of its wings.
      r3.push();
      r3.rotateX(pose.diving ? 1.25 : 0.95);
      egg(r3, 0, 0, 0.1, 0.8, 0.7, 1.7, paper.body);
      egg(r3, 0, 0.16, 0.3, 0.5, 0.56, 1.1, paper.light);
      const beat = pose.diving ? 0.5 : 0.22 * Math.sin(time * 5);
      for (let side = -1; side <= 1; side += 2) {
        r3.push();
        r3.translate(side * 0.3, 0.12, 0);
        r3.rotateZ(side * (0.2 + beat));
        r3.rotateY(side * (pose.diving ? 0.85 : 0.32));
        r3.box(side * 0.62, 0, -0.05, 1.3, 0.08, 0.66, paper.body);
        r3.box(side * 0.62, 0.02, 0.24, 1.3, 0.09, 0.16, paper.pale);
        r3.pop();
        r3.push();
        r3.translate(side * 0.26, 0.05, -1);
        r3.rotateY(side * 0.4);
        r3.box(0, 0, 0, 0.2, 0.08, 0.95, paper.pale);
        r3.pop();
      }
      r3.pop();
      drawHead(r3, c, 0, 0.5, 0.86, 0);
      break;
    }
    case 'twin':
      drawLampion(r3, c, paper, -0.52, 0.56, 'flat');
      drawLampion(r3, c, paper, 0.52, 0.56, 'flat');
      r3.box(0, 0.05, 0.3, 0.34, 0.3, 0.3, c.brass);
      drawHead(r3, c, -0.52, 0.8, 0.72, sway * 2);
      drawHead(r3, c, 0.52, 0.8, 0.72, -sway * 2);
      break;
    case 'half':
      drawLampion(r3, c, paper, 0, 0.56, 'flat');
      drawHead(r3, c, 0, 0.8, 0.76, -sway * 2);
      break;
    case 'dancer':
      // A tall folded lantern with a skirt that turns.
      r3.push();
      r3.rotateY(time * 2);
      r3.cone(0, -0.5, 0, 1.05, 0.8, paper.body);
      for (let i = 0; i < 4; i++) {
        r3.push();
        r3.rotateY((i * Math.PI) / 2);
        r3.box(0, -0.78, 0.98, 0.26, 0.34, 0.08, paper.pale);
        r3.pop();
      }
      r3.pop();
      for (let i = 0; i < 3; i++) r3.cylinder(0, -0.08 + i * 0.26, 0, i === 1 ? 0.56 : 0.46, 0.22, i === 1 ? paper.light : paper.body);
      drawHead(r3, c, 0, 0.94, 0.9, -sway * 3);
      for (let side = -1; side <= 1; side += 2) slat(r3, side * 0.72, 0.24, 0.1, 0.62, 0.1, 0.1, side * (0.5 + sway * 3), c.skin);
      break;
    case 'big':
      egg(r3, 0, 0, 0, 3.4, 2.7, 2.5, paper.body);
      egg(r3, 0, -0.1, 0.55, 2.5, 1.9, 1.9, paper.light);
      for (let side = -1; side <= 1; side += 2) {
        r3.box(side * 0.55, 0.32, 1.42, 0.3, 0.4, 0.14, c.eye);
        r3.box(side * 0.5, 0.42, 1.5, 0.1, 0.12, 0.06, c.lampPale);
        r3.box(side * 0.95, -0.12, 1.3, 0.34, 0.2, 0.1, c.danger, 0.04);
        egg(r3, side * 1.72, -0.2, 0.2, 0.6, 0.5, 0.5, paper.body);
      }
      r3.box(0, -0.16, 1.5, 0.5, 0.1, 0.1, c.eye);
      r3.cylinder(0, 1.32, 0, 0.8, 0.24, c.brass);
      // One bead of the belt goes out at each hit.
      for (let i = 0; i < 6; i++) r3.box(-1.05 + i * 0.42, -0.72, 1.32, 0.24, 0.24, 0.16, i < hits ? c.lampPale : paper.dark, 0);
      drawHead(r3, c, 0, 1.75, 0.9, sway * 2);
      break;
    case 'golden':
      // A junk with a sail: its hull is long, and it flies sideways.
      egg(r3, 0, -0.2, 0, 2.6, 0.9, 1.1, paper.body);
      egg(r3, 0, -0.2, 0.2, 2, 0.6, 0.9, paper.light);
      r3.box(0, 0.8, 0, 0.09, 1.5, 0.09, c.wood);
      for (let i = 0; i < 3; i++) r3.box(0.04, 0.45 + i * 0.42, 0.1, 1.5 - i * 0.36, 0.34, 0.07, i % 2 === 0 ? paper.pale : paper.body);
      drawHead(r3, c, -0.85, 0.4, 0.75, sway);
      for (let i = 0; i < 4; i++) {
        const angle = time * 2 + (i * Math.PI) / 2;
        slat(r3, Math.cos(angle) * 1.8, Math.sin(angle) * 1.1, 0.2, 0.18, 0.18, 0.18, angle, c.lampPale);
      }
      glow(r3, 0, 0, -0.8, 4.6);
      break;
  }
  r3.pop();
}

/** The visitor of a burst ship: it bows, opens a parasol, then goes home. `t` goes from 0 to 1. */
export function drawVisitor(r3: Renderer3D, c: Palette, paper: Paper, t: number): void {
  const bow = Math.sin(Math.PI * Math.min(1, t / 0.45));
  r3.push();
  r3.rotateX(bow * 0.95);
  egg(r3, 0, -0.42, 0, 0.5, 0.7, 0.42, paper.body);
  drawHead(r3, c, 0, 0.12, 0.9, 0);
  slat(r3, -0.3, -0.35, 0.12, 0.42, 0.1, 0.1, 0.5, c.skin);
  slat(r3, 0.32, -0.25 + 0.2 * t, 0.12, 0.42, 0.1, 0.1, 0.9, c.skin);
  r3.pop();
  if (t > 0.35) {
    const open = Math.min(1, (t - 0.35) / 0.15);
    r3.box(0.5, 0.5, 0, 0.06, 1.1, 0.06, c.woodLight);
    r3.cone(0.5, 1.15, 0, 0.75 * open, 0.4, paper.light);
  }
}

/** Paper lantern that hangs from its top, or the empty hook where one was. */
export function drawCartLantern(r3: Renderer3D, c: Palette, x: number, y: number, z: number, lit: boolean, size = 1): void {
  r3.box(x, y - 0.04 * size, z, 0.04 * size, 0.16 * size, 0.04 * size, c.woodDark);
  if (!lit) {
    // Only its wire is left: an empty frame, easy to tell from a lit one.
    for (let side = -1; side <= 1; side += 2) {
      r3.box(x + side * 0.16 * size, y - 0.32 * size, z, 0.05 * size, 0.36 * size, 0.05 * size, c.out);
      r3.box(x, y - (0.32 + side * 0.18) * size, z, 0.34 * size, 0.05 * size, 0.05 * size, c.out);
    }
    return;
  }
  egg(r3, x, y - 0.32 * size, z, 0.42 * size, 0.46 * size, 0.42 * size, c.lamp);
  egg(r3, x, y - 0.32 * size, z + 0.1 * size, 0.28 * size, 0.3 * size, 0.3 * size, c.lampPale);
  r3.box(x, y - 0.6 * size, z, 0.07 * size, 0.14 * size, 0.07 * size, c.danger);
  glow(r3, x, y - 0.32 * size, z - 0.1, 1.15 * size);
}

export interface CartPose {
  time: number;
  lanterns: number;
  most: number;
  lean: number;
  roll: number;
  /** From 1 to 0 after a rocket. */
  recoil: number;
  power: Power | null;
  /** From 1 to 0 after the loss of a lantern. */
  startled: number;
  joy: number;
}

/** The firework cart, pushed by a red panda. It stands on the origin and shoots along -z. */
export function drawCart(r3: Renderer3D, c: Palette, pose: CartPose): void {
  const { lanterns, most, lean, roll, recoil, power, time, startled, joy } = pose;
  r3.box(0, 0.02, 0.35, 2.1, 0.02, 2.3, c.under, 0.01);
  r3.push();
  r3.rotateZ(-lean * 0.1);
  // Wheels lie across: the cart rolls sideways along the quay.
  for (let side = -1; side <= 1; side += 2) {
    r3.push();
    r3.translate(side * 0.72, 0.36, 0.5);
    r3.rotateZ(-roll / 0.36);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.36, 0.16, c.woodDark);
    r3.cylinder(0, 0.02, 0, 0.26, 0.17, c.brass);
    r3.box(0, 0.09, 0, 0.5, 0.06, 0.08, c.woodDark);
    r3.box(0, 0.09, 0, 0.08, 0.06, 0.5, c.woodDark);
    r3.pop();
  }
  r3.box(0, 0.62, -0.05, 1.9, 0.44, 1.05, c.wood, 0.1);
  r3.box(0, 0.7, 0.49, 1.7, 0.12, 0.06, c.brass);
  r3.box(0, 0.52, 0.49, 1.5, 0.1, 0.05, c.woodLight);
  // The mortar jumps back at each rocket.
  const tubes = power === 'fan' ? 3 : 1;
  for (let i = 0; i < tubes; i++) {
    r3.push();
    r3.translate((i - (tubes - 1) / 2) * 0.46, 0.8 - 0.14 * recoil, -0.2 + 0.18 * recoil);
    r3.rotateZ(-(i - (tubes - 1) / 2) * 0.4);
    r3.rotateX(-0.5);
    const radius = tubes === 3 ? 0.19 : 0.27;
    r3.cylinder(0, 0.4, 0, radius, 0.95, c.danger);
    r3.cylinder(0, 0.86, 0, radius + 0.06, 0.14, c.brass);
    r3.cylinder(0, 0.2, 0, radius + 0.04, 0.1, c.brass);
    if (power === 'bounce') for (let k = 0; k < 3; k++) r3.cylinder(0, 0.36 + k * 0.17, 0, radius + 0.1, 0.05, c.lampPale);
    if (power === 'rain') r3.cylinder(0, 0.98, 0, radius + 0.22, 0.08, c.papers.shield.light);
    r3.pop();
  }
  // The rail of lanterns: what the player has left, always in sight.
  const width = 0.46 * (most - 1);
  for (let side = -1; side <= 1; side += 2) r3.box(side * 0.88, 1.28, 0.42, 0.09, 1.1, 0.09, c.woodDark);
  r3.box(0, 1.84, 0.42, Math.max(1.9, width + 0.5), 0.1, 0.1, c.woodDark);
  for (let i = 0; i < most; i++) drawCartLantern(r3, c, -width / 2 + i * 0.46, 1.8, 0.46, i < lanterns, 0.92);
  r3.pop();

  // The driver, seen from behind: ears, striped tail, and small steps.
  const step = roll * 5;
  r3.push();
  r3.translate(-lean * 0.12, 0.34 * joy * Math.abs(Math.sin(time * 7)), 1.05);
  r3.rotateZ(-lean * 0.22 + startled * 0.2 * Math.sin(time * 30));
  egg(r3, 0, 0.5, 0, 0.62, 0.72, 0.54, c.fur);
  egg(r3, 0, 1.0, -0.04, 0.72, 0.62, 0.6, c.fur);
  for (let side = -1; side <= 1; side += 2) {
    r3.box(side * 0.28, 1.32, -0.05, 0.24, 0.26, 0.14, c.furDark, 0.06);
    r3.box(side * 0.28, 1.42, -0.05, 0.12, 0.1, 0.15, c.furPale);
    egg(r3, side * 0.16, 0.12 + Math.max(0, side * Math.sin(step)) * 0.14, 0, 0.24, 0.24, 0.34, c.furDark);
    slat(r3, side * 0.36, 0.62 + 0.25 * joy, -0.24, 0.16, 0.46, 0.16, side * (0.5 + joy * 1.6), c.furDark);
  }
  r3.box(0, 0.98, 0.27, 0.46, 0.1, 0.06, c.danger); // scarf
  r3.push();
  r3.translate(0.1, 0.36, 0.26);
  r3.rotateZ(-0.7 + Math.sin(time * 3) * 0.18 + lean * 0.3);
  for (let i = 0; i < 4; i++) egg(r3, 0, 0.12 + i * 0.17, 0.08, 0.34 - i * 0.03, 0.26, 0.32 - i * 0.03, i % 2 === 0 ? c.fur : c.furPale);
  r3.pop();
  r3.pop();
}
