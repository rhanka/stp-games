/** A round garden pond with a low stone edge: reeds, water lilies, a small bridge, and a dragonfly that flies around when a pad sinks. */
import type { Ground, Layout } from '../../boards/types';
import { hex, mix } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { TABLE_TOP } from '../../gl3d/board/board';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, isAtRest, lightOf } from '../../tiles/around';
import { WATER } from './pads';
import { PETAL } from './pieces';

const GRASS = hex(0x9bbf5a);
const TUFT = hex(0x7ea645);
const NIGHT = hex(0x1d2f4a);
export const STONE = [hex(0xb9b2a4), hex(0xa69f92)];
const REED = [hex(0x4f8a3c), hex(0x6aa34a)];
const BROWN = hex(0x6b4228);
const WOOD = hex(0xb07b4a);
const ROSE = hex(0xf2a1b8);
const GOLD = hex(0xf5b92e);
const BLUE = hex(0x2f8fd0);
const WING = hex(0xdff3f8);
const FIREFLY = hex(0xffe27a);

/** Of the water, and of the stone around it, in cells. */
export const [POND, EDGE] = [5.05, 5.6];
/** Seconds that the dragonfly takes to go around, and to its reed again. */
const FLIGHT = 2.6;
/** Where it is, from 0 to 1 around its way. At rest, always the same picture. */
const flightOf = (glad: number): number => (glad < FLIGHT ? (glad / FLIGHT) ** 2 * (3 - (2 * glad) / FLIGHT) : 0);

/** Of the evening: everything is bluer. */
export const toneOf = (dark: boolean) => (color: Color) => (dark ? mix(color, NIGHT, 0.5) : color);
type Tone = ReturnType<typeof toneOf>;

const at = (r3: Renderer3D, x: number, y: number, z: number, draw: () => void, turn = 0, size = 1) => {
  r3.push();
  r3.translate(x, y, z);
  if (turn) r3.rotateY(turn);
  if (size !== 1) r3.scale(size);
  draw();
  r3.pop();
};

function drawReeds(r3: Renderer3D, tone: Tone, seed: number): void {
  for (let i = 0; i < 7; i++) {
    const turn = i * 2.4 + seed;
    const [x, z, high] = [0.32 * Math.cos(turn) * Math.sqrt(i / 7), 0.32 * Math.sin(turn) * Math.sqrt(i / 7), 1.5 + 0.7 * Math.abs(Math.sin(turn * 3))];
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateZ(-0.35 * x);
    r3.material('leaf');
    if (i % 2) r3.cone(0, high / 2, 0, 0.06, high, tone(REED[i % 3 ? 0 : 1]));
    else {
      r3.cylinder(0, high / 2, 0, 0.025, high, tone(REED[0]));
      r3.material('matte');
      r3.cylinder(0, high, 0, 0.075, 0.42, tone(BROWN));
    }
    r3.pop();
  }
}

function drawLily(r3: Renderer3D, tone: Tone, color: Color): void {
  r3.material('matte');
  for (let i = 0; i < 12; i++) {
    r3.push();
    r3.rotateY(i * 0.5236);
    r3.rotateX(i % 2 ? 0.55 : 1);
    r3.cone(0, 0.17, 0, 0.1, 0.34, tone(color));
    r3.pop();
  }
  drawDot(r3, 0, 0.12, 0, 0.1, tone(GOLD));
}

function drawBridge(r3: Renderer3D, tone: Tone): void {
  r3.material('wood', 4);
  const height = (i: number) => 0.55 + 0.6 * (1 - (i / 4) ** 2);
  for (let i = -4; i <= 4; i++) r3.box(i * 0.42, height(i), 0, 0.38, 0.09, 1.3, tone(WOOD), 0.02);
  for (const side of [-1, 1]) for (let i = -4; i <= 4; i += 2) {
    r3.box(i * 0.42, height(i) + 0.35, side * 0.6, 0.1, 0.7, 0.1, tone(BROWN), 0.02);
    if (i === 4) continue;
    const [from, to] = [height(i) + 0.68, height(i + 2) + 0.68];
    r3.push();
    r3.translate((i + 1) * 0.42, (from + to) / 2, side * 0.6);
    r3.rotateZ(Math.atan2(to - from, 0.84));
    r3.box(0, 0, 0, Math.hypot(0.84, to - from) + 0.05, 0.08, 0.12, tone(WOOD), 0.02);
    r3.pop();
  }
}

function drawDragonfly(r3: Renderer3D, beat: number): void {
  r3.material('satin');
  drawDot(r3, 0, 0, 0.2, 0.09, BLUE);
  r3.push();
  r3.rotateX(-Math.PI / 2);
  r3.cone(0, 0.1, 0, 0.055, 0.55, BLUE);
  r3.pop();
  for (const side of [-1, 1]) for (const turn of [-0.25, 0.3]) {
    r3.push();
    r3.translate(0, 0.04, 0.06);
    r3.rotateY(side * turn);
    r3.rotateZ(side * beat);
    r3.box(side * 0.25, 0, 0, 0.46, 0.012, 0.12, WING, 0);
    r3.pop();
  }
}

/** Reeds, then lilies: where on the edge, in radians from the right of the player, and how far from the middle. */
const REEDS = [[-2.5, 6.1], [-2.15, 6.3], [-1.05, 6.3], [-0.6, 6.1], [0.3, 6.4], [2.8, 6.4]];
const STONES = Array.from({ length: 30 }, (_, i) => (i / 30) * 2 * Math.PI);

function drawFlat(r: Renderer, layout: Layout, glad: number): void {
  const tone = toneOf(r.theme.dark);
  const { cell } = layout;
  const [x, y] = [layout.x + 3 * cell, layout.y + 3 * cell];
  r.clear(tone(GRASS));
  for (let i = 0; i < 26; i++) {
    const [angle, far] = [i * 2.4, (6.4 + ((i * 7) % 11) * 0.55) * cell];
    r.circle(x + Math.cos(angle) * far, y + Math.sin(angle) * far, cell * 0.22, tone(TUFT));
  }
  for (const [i, angle] of STONES.entries()) r.circle(x + Math.cos(angle) * (EDGE - 0.2) * cell, y + Math.sin(angle) * (EDGE - 0.2) * cell, cell * 0.62, tone(STONE[i % 2]));
  r.circle(x, y, POND * cell, WATER);
  for (const angle of [-2, -1.2, 1.1, 2.1]) {
    const [a, b] = [x + Math.cos(angle) * 4.72 * cell, y + Math.sin(angle) * 4.72 * cell];
    for (let i = 0; i < 6; i++) r.circle(a + Math.cos(i * 1.047) * cell * 0.13, b + Math.sin(i * 1.047) * cell * 0.13, cell * 0.12, tone(angle < 0 ? PETAL : ROSE));
    r.circle(a, b, cell * 0.09, tone(GOLD));
  }
  for (const [i, [angle, far]] of REEDS.entries()) {
    const [a, b] = [x + Math.cos(angle) * far * cell, y + Math.sin(angle) * far * cell];
    for (let blade = 0; blade < 5; blade++) {
      const way = angle + (blade - 2) * 0.35;
      r.line(a, b, a + Math.cos(way) * cell * 0.9, b + Math.sin(way) * cell * 0.9, cell * 0.1, tone(REED[(i + blade) % 2]));
      if (blade % 2) r.circle(a + Math.cos(way) * cell * 0.8, b + Math.sin(way) * cell * 0.8, cell * 0.12, tone(BROWN));
    }
  }
  const way = -0.6 - flightOf(r.reducedMotion ? Infinity : glad) * 2 * Math.PI;
  const [a, b] = [x + Math.cos(way) * 5.3 * cell, y + Math.sin(way) * 5.3 * cell];
  const [forward, aside] = [[Math.sin(way), -Math.cos(way)], [Math.cos(way), Math.sin(way)]];
  for (const side of [-1, 1]) for (const along of [0.02, 0.16]) {
    r.line(a + forward[0] * along * cell, b + forward[1] * along * cell, a + (forward[0] * along + aside[0] * side * 0.36) * cell, b + (forward[1] * along + aside[1] * side * 0.36) * cell, cell * 0.09, WING);
  }
  r.line(a - forward[0] * cell * 0.34, b - forward[1] * cell * 0.34, a + forward[0] * cell * 0.2, b + forward[1] * cell * 0.2, cell * 0.08, BLUE);
  if (r.theme.dark) for (let i = 0; i < 9; i++) r.circle(x + Math.cos(i * 2.4) * (5.9 + (i % 3) * 0.5) * cell, y + Math.sin(i * 2.4) * (5.9 + (i % 3) * 0.5) * cell, 2.5, FIREFLY, roundOf(0));
}

export const ground: Ground = {
  look: ({ dark }) => ({
    mood: lightOf(dark, [1.55, 1.4, 1.12], [0.4, 0.5, 0.62]),
    stage: { min: [-9, TABLE_TOP, -11], max: [9, 4, 8] },
    follows: true,
    whole: true,
    background: dark ? NIGHT : hex(0xcfe6ec),
    ambient: dark ? 0.4 : 0.5,
  }),
  drawFlat,
  drawSolid(r3, { views }, glad) {
    const tone = toneOf(r3.theme.dark);
    const still = isAtRest(r3);
    r3.push();
    // The board turns; the garden stays around who looks.
    r3.rotateY(Math.atan2(-views[0].view[8], views[0].view[0]));
    r3.material('grass');
    r3.box(0, TABLE_TOP - 0.25, 0, 90, 0.5, 90, tone(GRASS), 0);
    const wide = r3.width > r3.height;
    for (const [i, [angle, far]] of REEDS.entries()) {
      // Beside the pond on a flat screen, behind it on an upright one.
      const way = wide ? angle : -Math.PI / 2 + Math.cos(angle) * 0.62;
      at(r3, Math.cos(way) * far, TABLE_TOP, Math.sin(way) * far, () => drawReeds(r3, tone, i), 0, 0.85);
    }
    for (const [i, angle] of [-2, -1.2, 1.1, 2.1].entries()) at(r3, Math.cos(angle) * 4.72, -0.04, Math.sin(angle) * 4.72, () => drawLily(r3, tone, i < 2 ? PETAL : ROSE), i, 0.9);
    // The brook that feeds the pond goes under the bridge.
    at(r3, wide ? 7.3 : -1.2, TABLE_TOP, wide ? 3.1 : -8.6, () => {
      r3.material('water');
      r3.box(0, 0.012, 0, 1.9, 0.024, 6.6, WATER, 0);
      drawBridge(r3, tone);
    }, wide ? 1.15 : 0.12, wide ? 0.8 : 1.1);
    r3.material('stone', 5);
    for (const [i, angle] of STONES.entries()) at(r3, Math.cos(angle) * (EDGE - 0.24), 0.05, Math.sin(angle) * (EDGE - 0.24), () => r3.box(0, 0, 0, 0.62, 0.1, 1.08, tone(STONE[i % 2]), 0.04), -angle);
    r3.material('matte');
    for (let i = 0; i < 40; i++) {
      const [angle, far] = [i * 2.4, 6.7 + ((i * 7) % 11) * 0.42];
      const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
      // Nothing grows in the brook.
      if (wide ? x > 5 && z > 1 : z < -5 && Math.abs(x + 0.8) < 1.5) continue;
      if (i % 3) r3.cone(x, TABLE_TOP + 0.1, z, 0.2, 0.2, tone(TUFT));
      else drawDot(r3, x, TABLE_TOP + 0.08, z, 0.13, tone([PETAL, GOLD, ROSE][(i / 3) % 3]));
    }
    const flight = flightOf(still ? Infinity : glad);
    const way = -0.95 - flight * 2 * Math.PI;
    const high = 1.35 + 0.5 * Math.sin(flight * Math.PI);
    at(r3, Math.cos(way) * 6.3, high, Math.sin(way) * 6.3, () => drawDragonfly(r3, still || flight === 0 ? 0.15 : 0.5 * Math.sin(glad * 40)), Math.PI - way, 1.1);
    if (r3.theme.dark) {
      r3.push();
      r3.glow(0.9);
      for (let i = 0; i < 7; i++) {
        const [x, y, z] = [Math.cos(i * 2.4) * (5.8 + (i % 3) * 0.6), 0.7 + (i % 4) * 0.35, -2 + Math.sin(i * 2.4) * 4.5];
        drawDot(r3, x, y, z, 0.05, FIREFLY);
        r3.halo(x, y, z, 0.6, [1, 0.85, 0.4, 0.4]);
      }
      r3.pop();
    }
    r3.pop();
  },
};
