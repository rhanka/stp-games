/** What stands around the board: sunset, lagoon, islands, the reef and its pillars, the bamboo poles and the boat. */
import { withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { along, type Palette } from './palette';
import { LAUNCH, WIDTH } from './rules';
import { BACK, BASE, LEAN } from './space';

// Small things have plain boxes: a rounded one costs nine times as many triangles, and they are kept for the bubbles.
/** The lagoon ends here, under the sky. */
const FAR = -100;
const SKY_BANDS = 26;
const WATER_BANDS = 30;
const SUN = { x: -19, up: 19 } as const;

/** Bands of colour, kept until the palette changes: a frame mixes nothing. */
let mixedFor: Palette | null = null;
let sky: Color[] = [];
let water: Color[] = [];

/**
 * The sky is a slope that rises behind the lagoon: turned to the light, it keeps the exact colours of the palette. In this group, x goes to
 * the right and -z goes up the slope.
 */
function drawSky(r3: Renderer3D, p: Palette, now: number): void {
  if (mixedFor !== p) {
    mixedFor = p;
    sky = Array.from({ length: SKY_BANDS }, (_, i) => along(p.sky, i / (SKY_BANDS - 1)));
    water = Array.from({ length: WATER_BANDS }, (_, i) => along(p.water, i / (WATER_BANDS - 1)));
  }
  r3.push();
  r3.translate(0, 0, FAR);
  r3.rotateX(Math.PI / 4);
  const depth = 2.9;
  // A cut edge would draw a line between two bands, here and on the water.
  for (let i = 0; i < SKY_BANDS; i++) r3.box(0, -0.5, -(i + 0.5) * depth, 190, 1, depth + 0.02, sky[i], 0);
  r3.push();
  r3.translate(SUN.x, 0.05, -SUN.up);
  r3.scale(1, 1, 1.55); // the slope flattens what lies on it
  for (const [i, radius] of [13, 9.5, 7].entries()) r3.cylinder(0, 0.1 + i * 0.05, 0, radius, 0.04, p.halo);
  r3.cylinder(0, 0.3, 0, 4.6, 0.1, p.sun);
  r3.pop();
  for (let i = 0; i < 6; i++) {
    const drift = r3.reducedMotion ? 0 : Math.sin(now * 0.04 + i * 2) * 2.5;
    const x = ((i * 23) % 96) - 48 + drift;
    const up = 24 + ((i * 17) % 37);
    const size = 1 + ((i * 7) % 5) * 0.18;
    r3.box(x, 0.4, -up, 19 * size, 0.6, 2.4 * size, p.cloudDark, 0);
    r3.box(x + 2, 0.8, -up - 1.6 * size, 12 * size, 0.8, 2.8 * size, p.cloud, 0);
  }
  r3.pop();
}

function drawWater(r3: Renderer3D, p: Palette, now: number): void {
  // Narrow bands far away and wide ones near the boat would show steps: the depth follows the perspective instead.
  let far = FAR;
  for (let i = 0; i < WATER_BANDS; i++) {
    const near = i === WATER_BANDS - 1 ? 16 : far * 0.86 + 0.6;
    r3.box(0, -0.5, (far + near) / 2, 190, 1, near - far + 0.02, water[i], 0);
    far = near;
  }
  const moving = r3.reducedMotion ? 0 : now;
  // The way of the sun on the water, then short crests everywhere.
  for (let i = 0; i < 26; i++) {
    const z = -78 * (1 - i / 26) ** 1.5 - 7;
    const width = (0.9 + ((i * 5) % 7) * 0.35) * (1 - z / 60);
    r3.box(SUN.x * (-z / 118) - 1.2 + Math.sin(moving * 0.9 + i * 1.9) * 0.5, 0.01, z, width, 0.02, 0.12 - z * 0.008, p.glitter);
  }
  for (let i = 0; i < 34; i++) {
    const z = -((i * 13) % 34) * 1.15 - 1;
    const x = ((i * 29) % 41) - 20 + Math.sin(moving * 0.5 + i) * 0.7;
    r3.box(x, 0.008 + Math.sin(moving * 1.4 + i * 2.1) * 0.012, z, 1.1 + (i % 4) * 0.4, 0.02, 0.07, water[Math.max(0, WATER_BANDS - 12 - (i % 3) * 3)]);
  }
}

function drawPalm(r3: Renderer3D, p: Palette, x: number, z: number, height: number, side: number, sway: number): void {
  r3.push();
  r3.translate(x, 0.6, z);
  let [px, py] = [0, 0];
  const steps = 5;
  for (let i = 1; i <= steps; i++) {
    const nx = side * i * i * 0.075 * (height / 6);
    const ny = (i * height) / steps;
    r3.push();
    r3.translate((px + nx) / 2, (py + ny) / 2, 0);
    r3.rotateZ(-Math.atan2(nx - px, ny - py));
    r3.box(0, 0, 0, 0.5 - i * 0.045, height / steps + 0.08, 0.5 - i * 0.045, p.trunk, 0);
    r3.pop();
    [px, py] = [nx, ny];
  }
  for (let leaf = 0; leaf < 8; leaf++) {
    r3.push();
    r3.translate(px, py + 0.1, 0);
    r3.rotateY((leaf * Math.PI) / 4 + 0.3);
    r3.rotateZ(0.32 + sway * 0.05);
    const color = leaf % 2 ? p.leaf : p.leafLight;
    r3.box(0.85, 0, 0, 1.8, 0.07, 0.5, color);
    r3.translate(1.7, 0, 0);
    r3.rotateZ(-0.85);
    r3.box(0.65, 0, 0, 1.45, 0.06, 0.36, color);
    r3.pop();
  }
  r3.box(px + 0.2, py - 0.15, 0.25, 0.3, 0.3, 0.3, p.poleBand, 0);
  r3.box(px - 0.22, py - 0.2, 0.2, 0.3, 0.3, 0.3, p.poleBand, 0);
  r3.pop();
}

function drawIslands(r3: Renderer3D, p: Palette, now: number): void {
  const hill = (x: number, z: number, width: number, height: number, color: Color) => {
    r3.push();
    r3.translate(x, 0, z);
    r3.scale(width, height, width * 0.6);
    r3.sphere(0, 0, 0, 1, color);
    r3.pop();
  };
  hill(27, -92, 19, 9, p.hills[0]);
  hill(44, -90, 16, 13, p.hills[0]);
  hill(-46, -90, 15, 8, p.hills[0]);
  hill(24, -62, 9, 4.6, p.hills[1]);
  hill(33, -60, 9, 7, p.hills[1]);
  hill(-29, -58, 7, 3.4, p.hills[1]);
  const sway = r3.reducedMotion ? 0 : Math.sin(now * 1.1);
  for (const [x, z, side, height] of [[-11.4, -17, 1, 6.8], [7.6, -44, -1, 6.4], [13, -21, -1, 7.6]] as const) {
    r3.push();
    r3.translate(x, 0, z);
    r3.scale(1, 0.22, 0.7);
    r3.sphere(0, 0, 0, 3.6, p.sand);
    r3.pop();
    r3.shadow(x + 1, 0.02, z + 1.6, 8.6, 5);
    drawPalm(r3, p, x, z, height, side, sway);
    drawPalm(r3, p, x - side * 1.4, z + 0.6, height * 0.66, -side, -sway);
    r3.box(x + side * 1.6, 0.8, z + 1, 1, 0.8, 0.8, p.rock, 0.3);
    r3.box(x - side * 0.4, 0.85, z + 1.5, 0.7, 0.6, 0.6, p.rockLight);
  }
}

/** Opens the space of the leaning plane: x to the right from the middle, y up along the plane from the slingshot, z towards the eye. */
export function openPlane(r3: Renderer3D): void {
  r3.push();
  r3.translate(0, BASE, 0);
  r3.rotateX(LEAN - Math.PI / 2);
}

/** A thick reef with corals on its edge, `down` metres lower than at low tide, on two pillars that stand in the water. */
function drawReef(r3: Renderer3D, p: Palette, down: number): void {
  const half = WIDTH / 2;
  for (let side = -1; side <= 1; side += 2) {
    const x = side * (half + 1.42);
    const z = -LAUNCH.y * BACK - 0.5;
    for (let i = 0; i < 6; i++) {
      const y = 0.4 + i * 1.95;
      const width = 1.32 - Math.abs(i - 2.6) * 0.09 + (i === 0 ? 0.5 : 0);
      r3.box(x + side * ((i * 5) % 3) * 0.12, y, z + ((i * 3) % 4) * 0.1, width, 2.2, 1.5, i % 2 ? p.rock : p.rockLight, 0.42);
    }
    r3.shadow(x + 0.6, 0.02, z + 0.8, 3.4, 3);
    r3.cylinder(x, 0.03, z, 1.32, 0.03, withAlpha(p.foam, 0.4));
    r3.cylinder(x, 0.04, z, 1.12, 0.03, withAlpha(p.foam, 0.5));
    r3.box(x + side * 0.5, 2.5, z + 0.75, 0.3, 0.9, 0.3, p.corals[side > 0 ? 0 : 3], 0.14);
    r3.box(x + side * 0.15, 2.3, z + 0.8, 0.3, 0.6, 0.3, p.corals[side > 0 ? 2 : 1], 0.14);
  }
  openPlane(r3);
  r3.translate(0, LAUNCH.y - down, 0);
  // The face that holds the bubbles is at y = 0 here. The rock goes up out of the picture, so that high tide shows no gap.
  r3.box(0, 1.95, 0.05, WIDTH + 2.6, 3.5, 1.1, p.rock, 0.5);
  for (let i = 0; i < 12; i++) {
    // Boulders on the face and on both ends: no straight edge is left.
    const row = i % 3;
    const x = i < 6 ? (i % 2 ? 1 : -1) * (4.55 + (row === 1 ? 0.3 : 0)) : (i - 8.5) * 1.75;
    const y = i < 6 ? 1.1 + row * 0.95 : 2.15 + (i % 2) * 0.75;
    r3.box(x, y, i < 6 ? 0.2 : 0.5, 1.5 + (i % 2) * 0.35, 1.05, 0.9, i % 2 ? p.rockLight : p.rock, 0.42);
  }
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 1.13;
    r3.box(x, 0.36 + (i % 3) * 0.05, 0.12, 1.25, 0.72, 1.3, i % 2 ? p.rock : p.rockLight, 0.32);
  }
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 0.68;
    const y = 0.72 + ((i * 7) % 5) * 0.14;
    const color = p.corals[i % p.corals.length];
    r3.push();
    r3.translate(x, y, 0.72);
    if (i % 3 === 0) {
      for (let arm = -1; arm <= 1; arm++) {
        r3.push();
        r3.rotateZ(-arm * 0.5);
        r3.box(0, 0.24, 0, 0.12, 0.52, 0.12, color, 0);
        r3.pop();
      }
    } else if (i % 3 === 1) {
      r3.box(0, 0.08, 0, 0.44, 0.38, 0.4, color, 0.19);
      r3.box(0.06, 0.12, 0.2, 0.1, 0.1, 0.04, p.white);
    } else {
      r3.rotateZ(0.2);
      r3.box(0, 0.1, 0, 0.5, 0.1, 0.42, color, 0);
      r3.box(0.05, 0.27, -0.03, 0.34, 0.1, 0.3, color, 0);
    }
    r3.pop();
  }
  r3.pop();
}

/** The sides of the board. `glow` goes from 0 to 1 when a bubble has just hit the left one or the right one. */
function drawPoles(r3: Renderer3D, p: Palette, glow: readonly [number, number]): void {
  openPlane(r3);
  for (let i = 0; i < 2; i++) {
    const x = (i ? 1 : -1) * (WIDTH / 2 + 0.13);
    const bend = glow[i] * 0.07 * (i ? 1 : -1);
    r3.cylinder(x + bend, 5.6, 0, 0.13 + glow[i] * 0.04, 11.8, glow[i] > 0.05 ? p.gold : p.pole);
    for (let knot = 0; knot < 8; knot++) r3.box(x + bend, 0.7 + knot * 1.45, 0, 0.36, 0.1, 0.36, p.poleBand, 0);
    r3.push();
    r3.translate(x, 0.9, 0.1);
    r3.box(0, 0.24, 0.12, 0.34, 0.42, 0.34, p.gold, 0.1);
    r3.box(0, 0.48, 0.12, 0.24, 0.08, 0.24, p.woodDark);
    r3.box(0, 0.0, 0.12, 0.24, 0.08, 0.24, p.woodDark);
    r3.pop();
  }
  r3.pop();
}

/** The boat seen from its back seat: a deck, a curved side in front, and two benches. */
function drawBoat(r3: Renderer3D, p: Palette): void {
  r3.shadow(0.7, 0.03, -0.9, 13, 5.4);
  // Down to where the scene has melted into the rest of the screen.
  for (let i = 0; i < 9; i++) r3.box(0, 0.42, -0.85 + i * 0.62, 9.6, 0.16, 0.58, i % 2 ? p.wood : p.woodLight);
  const parts = 9;
  for (let i = 0; i < parts; i++) {
    const t = (i - (parts - 1) / 2) / ((parts - 1) / 2);
    const x = t * 4.7;
    const z = -1.75 + t * t * 1.9;
    r3.push();
    r3.translate(x, 0.42, z);
    r3.rotateY(-Math.atan2(2 * t * 1.9, 4.7));
    r3.box(0, -0.05, 0, 1.36, 0.8, 0.22, i % 2 ? p.wood : p.woodDark, 0);
    r3.box(0, 0.4, 0, 1.38, 0.16, 0.34, p.woodLight, 0.07);
    r3.box(0, 0.06, -0.14, 1.36, 0.1, 0.05, p.rope);
    r3.pop();
  }
}

export interface SceneryState {
  now: number;
  /** Metres between the reef and its place at low tide. */
  down: number;
  glow: readonly [number, number];
}

export function drawScenery(r3: Renderer3D, p: Palette, { now, down, glow }: SceneryState): void {
  drawSky(r3, p, now);
  drawWater(r3, p, now);
  drawIslands(r3, p, now);
  drawReef(r3, p, down);
  drawPoles(r3, p, glow);
  drawBoat(r3, p);
}


