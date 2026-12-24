/**
 * The bakery around the board, in metres: a counter of pale wood with flour on it, a plaster wall with a band of tiles, an oven of bricks with
 * its embers.
 */
import type { Theme } from '../../gl/types';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { TONES } from './art';

/** Of the counter: its far edge, its near edge, half of its width. The wall is behind it. */
const COUNTER = { back: -7.1, front: 14, half: 13 };
const WALL = -9.2;
const OVEN = { x: 0, half: 2.05, sill: 0.1 };

/** The lamp of the house is too red for pale wood and bread: a whiter one, and less of it. */
const NIGHT: Mood = { ...EVENING, key: { ...EVENING.key, color: [1.95, 1.56, 1.12] }, bounce: [0.24, 0.18, 0.13], exposure: 0.98 };
const LIGHT: Vec3 = [-0.62, 1, 0.36];
export function lookOf({ dark }: Theme): SceneLook {
  return {
    mood: dark ? NIGHT : DAY,
    // From the front: it lights the faces, and the wall throws no shadow on the counter.
    light: LIGHT,
    whole: true,
    stage: { min: [-5.5, -0.2, -8], max: [5.5, 3, 3] },
    lamps: [
      { at: [OVEN.x, 1.1, WALL + 1.1], color: dark ? [3.4, 1.35, 0.34] : [1.7, 0.72, 0.2], reach: 2.1 },
      ...(dark ? [{ at: [-4.6, 3.4, -3.4], color: [1.5, 0.95, 0.45], reach: 2.6 } as const] : []),
    ],
  };
}

function drawWall(r3: Renderer3D): void {
  r3.material('matte');
  r3.box(0, 2.6, WALL - 0.2, 40, 12, 0.3, TONES.plaster, 0);
  // A band of tiles along the counter.
  r3.material('ceramic');
  for (let i = -16; i < 16; i++) {
    for (let row = 0; row < 2; row++) {
      if (Math.abs((i + 0.5) * 0.9 - OVEN.x) < OVEN.half + 0.5) continue;
      r3.box((i + 0.5) * 0.9, -0.1 + row * 0.9, WALL, 0.84, 0.84, 0.1, (i + row) % 2 ? TONES.tile : TONES.tile2);
    }
  }
}

function drawOven(r3: Renderer3D): void {
  const { x, half, sill } = OVEN;
  r3.material('stone');
  // The brickwork, then the arch around the mouth.
  for (let row = 0; row < 9; row++) {
    const width = 1.02;
    for (let i = -3; i <= 3; i++) {
      const at = (i + (row % 2 ? 0.5 : 0)) * width;
      if (Math.abs(at) > half + 0.7) continue;
      if (Math.abs(at) < half - 0.35 && row < 5) continue;
      r3.box(x + at, -0.6 + row * 0.42, WALL + 0.3, width - 0.05, 0.38, 0.8, (i + row * 2) % 3 ? TONES.brick : TONES.brick2);
    }
  }
  r3.material('matte');
  r3.box(x, 0.8, WALL + 0.12, 2 * half - 0.3, 2.6, 0.2, TONES.soot, 0);
  r3.material('stone');
  for (let i = 0; i < 9; i++) {
    const turn = ((i - 4) / 4) * 1.35;
    r3.push();
    r3.translate(x + Math.sin(turn) * 1.62, sill + 0.55 + Math.cos(turn) * 1.22, WALL + 0.62);
    r3.rotateZ(-turn);
    r3.box(0, 0, 0, 0.5, 0.52, 0.5, i % 2 ? TONES.brick2 : TONES.brick);
    r3.pop();
  }
  r3.box(x, sill - 0.35, WALL + 0.75, 2 * half + 0.6, 0.34, 0.9, TONES.grout, 0.06);
}

function drawCounter(r3: Renderer3D): void {
  const { back, front, half } = COUNTER;
  const deep = 1.23;
  for (let i = 0; back + i * deep < front - 0.01; i++) {
    r3.material('wood', i + 11);
    r3.box(0, -0.12, back + (i + 0.5) * deep, 2 * half, 0.24, deep - 0.015, i % 2 ? TONES.plank : TONES.counter, 0.012);
  }
  r3.material('varnish', 4);
  r3.box(0, -0.2, back - 0.06, 2 * half, 0.5, 0.14, TONES.edge, 0.05);
  r3.box(0, -1.7, (back + front) / 2, 2 * half - 0.3, 2.8, front - back - 0.3, TONES.edge, 0);
}

/** Things of a baker, on both sides: a wide screen shows them, a phone only their edge. */
function drawThings(r3: Renderer3D): void {
  // Sacks of flour.
  for (let i = 0; i < 2; i++) {
    const [x, z] = [-5.9 - i * 1.5, -4.7 + i * 0.7];
    r3.shadow(x, 0.004, z, 1.4 * 1.2, 1.1 * 1.2);
    r3.material('cloth', i);
    r3.box(x, 0.56, z, 1.44, 1.12, 1.08, TONES.sack, 0.4);
    r3.push();
    r3.translate(x, 1.1, z);
    r3.scale(1, 1, 0.78);
    // Its edge is rolled, and the flour makes a heap in it.
    r3.cylinder(0, 0, 0, 0.62, 0.26, TONES.sack);
    r3.cylinder(0, 0.1, 0, 0.68, 0.13, TONES.edge);
    r3.material('felt');
    r3.scale(0.56, 0.34, 0.56);
    r3.sphere(0, 0.45, 0, 1, TONES.flour);
    r3.pop();
    r3.material('cloth');
    r3.box(x, 0.56, z + 0.54, 0.6, 0.42, 0.04, TONES.cloth, 0.02);
  }
  // A rolling pin in its flour.
  r3.push();
  r3.translate(-5.6, 0.24, -0.4);
  r3.rotateY(0.5);
  r3.rotateZ(Math.PI / 2);
  r3.material('turned');
  r3.cylinder(0, 0, 0, 0.24, 1.9, TONES.edge);
  r3.cylinder(0, 0, 0, 0.1, 2.9, TONES.cloth);
  r3.pop();
  // Jars of jam.
  for (let i = 0; i < 3; i++) {
    const [x, z] = [5.5 + i * 1.02, -5.2 + (i % 2) * 0.5];
    r3.shadow(x, 0.004, z, 0.8 * 1.2, 0.8 * 1.2);
    r3.material('ceramic');
    r3.cylinder(x, 0.5, z, 0.4, 1, i === 1 ? TONES.custard : TONES.jam);
    r3.material('cloth');
    r3.cylinder(x, 1.05, z, 0.45, 0.14, i % 2 ? TONES.tray : TONES.cloth);
  }
  // A crate of loaves.
  r3.shadow(6.1, 0.004, -1.9, 2.4 * 1.2, 1.6 * 1.2);
  r3.material('varnish', 8);
  r3.box(6.1, 0.12, -1.9, 2.3, 0.2, 1.5, TONES.edge, 0.03);
  for (let side = -1; side <= 1; side += 2) r3.box(6.1, 0.36, -1.9 + side * 0.72, 2.3, 0.42, 0.09, TONES.edge, 0.03);
  r3.material('skin');
  for (let i = 0; i < 4; i++) {
    r3.box(5.35 + i * 0.5, 0.56, -1.9, 0.44, 0.44, 1.7, TONES.crust, 0.2);
    for (let k = -1; k <= 1; k++) r3.box(5.35 + i * 0.5, 0.775, -1.9 + k * 0.45, 0.24, 0.03, 0.07, TONES.crumb, 0.012);
  }
  // A bowl of strawberries.
  r3.shadow(5.7, 0.004, 0.9, 1.3 * 1.2, 1.3 * 1.2);
  r3.material('ceramic');
  r3.cylinder(5.7, 0.22, 0.9, 0.62, 0.44, TONES.tray);
  r3.cylinder(5.7, 0.43, 0.9, 0.55, 0.05, TONES.trayRim);
  for (let i = 0; i < 11; i++) r3.sphere(5.7 + Math.sin(i * 2.4) * 0.14 * Math.sqrt(i), 0.48 + (11 - i) * 0.025, 0.9 + Math.cos(i * 2.4) * 0.14 * Math.sqrt(i), 0.17, i % 3 ? TONES.berry : TONES.berryLight);
  // Flour on the wood.
  r3.material('matte');
  for (const [x, z, wide] of [[-5.1, 0.7, 1.5], [-4.5, -0.5, 0.6], [4.75, -0.9, 0.7]] as const) r3.cylinder(x, 0.004, z, wide / 2, 0.012, TONES.flour);
}

export function drawBakery(r3: Renderer3D): void {
  drawWall(r3);
  drawOven(r3);
  drawCounter(r3);
  drawThings(r3);
}

/** What glows in the oven: it breathes a little. */
export function drawEmbers(r3: Renderer3D, time: number): void {
  const { x, sill } = OVEN;
  const breath = r3.reducedMotion ? 1 : 1 + 0.12 * Math.sin(time * 1.7) + 0.05 * Math.sin(time * 4.3);
  r3.push();
  r3.glow(0.4);
  r3.material('matte');
  for (let i = 0; i < 5; i++) r3.sphere(x + (i - 2) * 0.46, sill - 0.02, WALL + 0.5 + (i % 2) * 0.12, 0.15 + (i % 3) * 0.03, TONES.ember);
  // Tongues of fire, the light ones in front.
  for (let i = 0; i < 7; i++) {
    const tall = (0.72 - 0.13 * Math.abs(i - 3)) * (r3.reducedMotion ? 1 : 1 + 0.16 * Math.sin(time * (3.1 + i * 0.37) + i * 2));
    r3.cone(x + (i - 3) * 0.33, sill + tall / 2, WALL + 0.42, 0.2, tall, TONES.ember);
    if (i % 2) r3.cone(x + (i - 3) * 0.33, sill + tall * 0.3, WALL + 0.6, 0.13, tall * 0.6, TONES.flame);
  }
  r3.pop();
  r3.halo(x, 0.75, WALL + 0.9, 4.4 * breath, HALO);
}
const HALO = [1, 0.42, 0.1, 0.3] as const;
