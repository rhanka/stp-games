/** The porch of a cabin, on a night of snow: a red wool blanket under the cards, a lantern for each cell, firs around, and a fox asleep. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { BoardSize } from '../../gl3d/board/camera';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { NIGHT } from '../../grids/outdoors';
import { BOTTOM, CARD, LEFT, PITCH, TOP } from '../../patience/table';
import type { Setting } from '../../patience/view3d';
import { CELLS } from './rules';
import { C } from './view';

/** The snow gives back the light of the moon: by day the night is blue, in the evening it is deep. */
const MOON = { ...NIGHT, key: { ...NIGHT.key, color: [0.98, 0.98, 1.06] as const }, sky: [0.56, 0.6, 0.78] as const };
const DEEP = { ...NIGHT, key: { ...NIGHT.key, color: [0.74, 0.79, 1.02] as const }, sky: [0.51, 0.55, 0.8] as const };
/** Of the planks, then of the snow around them. */
const FLOOR = -0.07;
const SNOW = -0.55;

/** Under the moon, then under a few stars. */
const snowOf = (r3: Renderer3D): Color => (r3.theme.dark ? C.snowDeep : C.snow);

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const round = once(() => lathe([[0, 0], [0.7, 0.06], [1, 0.42], [0.8, 0.82], [0, 1]], 12));
/** A branch of a fir, all around, and the snow that lies on it. */
const skirt = once(() => lathe([[0, 0.12], [1, 0], [0.95, 0.08], [0.3, 0.72], [0, 0.8]], 11));
const cap = once(() => lathe([[0.62, 0.32], [0.66, 0.4], [0.3, 0.8], [0, 0.9]], 11));
const drift = once(() => lathe([[0, 0], [1, 0], [0.8, 0.45], [0.4, 0.88], [0, 1]], 16));

/** A shape of one metre, at its size. */
function set(r3: Renderer3D, mesh: Mesh, x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(wide, high, deep);
  r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

function look({ dark }: Theme, { columns, rows }: BoardSize): SceneLook {
  return { mood: dark ? DEEP : MOON, whole: true, stage: { min: [-columns / 2 - 8, SNOW, -rows / 2 - 7], max: [columns / 2 + 8, 4.5, rows / 2 + 3] } };
}

function drawFir(r3: Renderer3D, x: number, z: number, size: number, turn: number): void {
  r3.push();
  r3.translate(x, SNOW, z);
  r3.rotateY(turn);
  r3.scale(size);
  r3.material('wood', turn);
  r3.cylinder(0, 0.3, 0, 0.17, 0.7, C.trunk);
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.translate(0, 0.45 + i * 0.62, 0);
    r3.scale(1.25 - i * 0.28, 1.05, 1.25 - i * 0.28);
    r3.material('leaf', turn + i);
    r3.mesh(skirt(), 0, 0, 0, C.fir[i % 2]);
    r3.material('matte');
    r3.mesh(cap(), 0, 0.02, 0, snowOf(r3));
    r3.pop();
  }
  r3.pop();
}

/** Its wall of logs is behind the porch. The window is lit. */
function drawCabin(r3: Renderer3D, z: number): void {
  r3.push();
  r3.translate(-1.2, FLOOR, z);
  for (let i = 0; i < 9; i++) {
    r3.material('wood', i * 5);
    r3.box(0, 0.17 + i * 0.33, 0, 7.4 + (i % 2) * 0.3, 0.33, 0.4, i % 2 ? C.plank[0] : C.log, 0.14);
  }
  r3.box(2, 1.02, 0.2, 1.25, 2.04, 0.12, C.roof, 0.04);
  r3.box(-1.7, 1.45, 0.2, 1.8, 1.25, 0.12, C.trunk, 0.04);
  r3.material('brass');
  r3.sphere(1.55, 1, 0.31, 0.07, C.lit);
  r3.material('matte');
  r3.glow(1);
  for (const side of [-1, 1]) r3.box(-1.7 + side * 0.41, 1.45, 0.27, 0.72, 0.98, 0.04, C.window, 0);
  r3.glow(0);
  // The roof comes over the wall, under a good foot of snow.
  r3.translate(0, 3.2, 0.1);
  r3.rotateX(0.42);
  r3.material('wood', 2);
  r3.box(0, 0, -0.5, 8.6, 0.16, 2.6, C.roof, 0.03);
  r3.material('matte');
  r3.box(0, 0.24, -0.5, 8.7, 0.36, 2.66, snowOf(r3), 0.16);
  r3.pop();
}

function still(r3: Renderer3D, { columns, rows }: BoardSize): void {
  const [side, back] = [columns / 2, rows / 2];
  r3.material('matte');
  r3.box(0, SNOW - 0.3, 0, 90, 0.6, 90, snowOf(r3), 0);
  for (const [x, z, wide, deep, high] of [[-12, -13, 8, 5, 1.6], [9, -14, 10, 5, 2.1], [15, -4, 6, 7, 1.3], [-15, 3, 6, 7, 1.1], [13, 8, 6, 5, 0.7], [-7.2, 5.6, 2.4, 2, 0.5], [7.4, 1.8, 2.2, 2.6, 0.45]]) set(r3, drift(), x, SNOW - 0.1, z, wide, high, deep, snowOf(r3));
  // The planks of the porch, with snow blown on their ends.
  const [from, to] = [-back - 2.2, back + 1.7];
  const count = 15;
  const deep = (to - from) / count;
  for (let i = 0; i < count; i++) {
    r3.material('wood', i * 7);
    r3.box((i % 3) * 0.06 - 0.06, FLOOR - 0.11, from + (i + 0.5) * deep, 2 * side + 3.6, 0.22, deep - 0.03, mix(C.plank[i % 2], C.night, r3.theme.dark ? 0.35 : 0), 0.03);
  }
  r3.material('matte');
  for (const end of [-1, 1]) for (let i = 0; i < 5; i++) set(r3, drift(), end * (side + 1.75), FLOOR - 0.08, from + 0.7 + i * ((to - from - 1) / 4), 0.42 + (i % 2) * 0.16, 0.2, 0.95, snowOf(r3));
  // The blanket, with its darker border and its two lines of stitches.
  const [half, long] = [side + 0.12, back + 0.12];
  r3.material('cloth', 2);
  r3.box(0, -0.035, 0, 2 * half, 0.06, 2 * long, C.band, 0.02);
  r3.material('felt', 3);
  r3.box(0, -0.028, 0, 2 * half - 0.2, 0.056, 2 * long - 0.2, C.wool, 0);
  for (const z of [1.1, 0.72]) r3.box(0, -0.026, long - z, 2 * half - 0.2, 0.056, 0.2, C.band, 0);
  for (const end of [-1, 1]) for (let i = 0; i < 26; i++) r3.box(-half + 0.3 + (i * (2 * half - 0.6)) / 25, 0, end * (long - 0.16), 0.14, 0.012, 0.035, C.stitch, 0);
  drawCabin(r3, -back - 2.5);
  for (const [x, z, size, turn] of [[side + 3.4, -back - 1.8, 1.15, 0.4], [-side - 4.4, -back - 1.4, 1.3, 1.9], [side + 4.4, 1.6, 1.05, 2.6], [-side - 3.6, 1.4, 0.95, 0.9], [side + 6.6, -2.6, 1.5, 3.3], [-side - 7, -1.4, 1.5, 4], [6.2, -back - 6, 1.6, 5], [-side - 5.6, 5.6, 1.1, 1.3], [side + 5.8, 5.4, 1.2, 2]]) drawFir(r3, x, z, size, turn);
}

/** Behind its cell. A flame, a halo and a light on the wool once a card waits there. */
function drawLantern(r3: Renderer3D, x: number, z: number, lit: boolean, flicker: number): void {
  r3.push();
  r3.translate(x, 0, z);
  r3.material('steel');
  r3.box(0, 0.03, 0, 0.34, 0.06, 0.24, C.iron, 0.02);
  r3.box(0, 0.38, 0, 0.36, 0.05, 0.26, C.iron, 0.02);
  r3.cone(0, 0.45, 0, 0.14, 0.1, C.iron);
  for (const side of [-1, 1]) r3.box(side * 0.15, 0.2, 0.09, 0.03, 0.32, 0.03, C.iron, 0);
  r3.material('matte');
  r3.glow(lit ? 1 : 0);
  r3.box(0, 0.2, 0, 0.26, 0.3, 0.16, lit ? C.lit : C.glass, 0.03);
  r3.pop();
  if (!lit) return;
  r3.halo(x, 0.22, z, 0.95 + flicker, withAlpha(C.warm, 0.5));
  r3.halo(x, 0.02, z + 0.35, 2.3, withAlpha(C.warm, 0.22), true);
}

/** Curled up on the planks; at the end it sits up, and jumps for joy. */
function drawFox(r3: Renderer3D, won: number | null, time: number, calm: boolean): void {
  const awake = won !== null;
  const part = (x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color) => set(r3, round(), x, y, z, wide, high, deep, color);
  r3.material('fur');
  if (awake && !calm) r3.translate(0, 0.32 * Math.abs(Math.sin(won * 6)), 0);
  const beat = awake && !calm ? 0.35 * Math.sin(won * 9) : 0;
  if (awake) {
    part(0, 0, -0.05, 0.3, 0.74, 0.34, C.fur);
    part(0, 0.1, 0.16, 0.17, 0.5, 0.15, C.white);
    for (const side of [-1, 1]) part(side * 0.14, 0, 0.26, 0.08, 0.12, 0.13, C.dark);
    for (let i = 0; i < 5; i++) r3.sphere(0.3 + i * 0.13, 0.14 + i * 0.09, -0.15 + beat * i * 0.2, 0.17 - Math.abs(i - 2) * 0.025, i > 3 ? C.white : C.furDark);
  } else {
    part(0, 0, 0, 0.62, calm ? 0.44 : 0.44 + 0.015 * Math.sin(time * 1.6), 0.5, C.fur);
    for (let i = 0; i < 8; i++) r3.sphere(0.58 * Math.cos(2.5 - i * 0.26), 0.13, 0.48 * Math.sin(2.5 - i * 0.26), 0.17 - Math.abs(i - 4) * 0.012, i < 3 ? C.white : C.furDark);
  }
  // The head, on its paws or up.
  r3.push();
  r3.translate(awake ? 0 : -0.3, awake ? 0.62 : 0.2, awake ? 0.1 : 0.32);
  part(0, 0, 0, 0.27, 0.36, 0.24, C.fur);
  part(0, 0.02, 0.2, 0.12, 0.16, 0.2, C.white);
  r3.sphere(0, 0.12, 0.4, 0.045, C.dark);
  for (const side of [-1, 1]) {
    r3.cone(side * 0.16, 0.4, -0.02, 0.09, 0.24, C.furDark);
    r3.box(side * 0.11, 0.2, 0.215, awake ? 0.055 : 0.1, awake ? 0.08 : 0.02, 0.03, C.dark, 0);
  }
  r3.pop();
}

export const setting: Setting = {
  look,
  still,
  moving(r3, place, { won, time, state }) {
    const calm = r3.reducedMotion;
    for (let i = 0; i < CELLS; i++) {
      const [x, z] = place(LEFT + i * PITCH, TOP);
      drawLantern(r3, x, z - 0.86, state.piles[i].length > 0, calm ? 0 : 0.05 * Math.sin(time * 5 + i * 2));
    }
    // Before the blanket on an upright screen, between the buttons; beside it on a flat one.
    const [right] = place(LEFT + 6 * PITCH, TOP);
    const [, front] = place(0, BOTTOM - CARD.height);
    const wide = r3.width > r3.height;
    const [x, z] = wide ? [right + 1.3, 1.6] : [0, front + 1.5];
    r3.shadow(x, FLOOR + 0.006, z, 1.4, 1.1);
    r3.push();
    r3.translate(x, FLOOR, z);
    r3.rotateY(wide ? -0.35 : -0.15);
    drawFox(r3, won, time, calm);
    r3.pop();
  },
  stand(r3, x, z, rise) {
    r3.material('wood', x * 3);
    r3.box(x, rise / 2 - 0.004, z, 1.08, rise - 0.004, 1.47, C.slab, 0.03);
  },
};
