/** A farm at dusk in the snow: a red barn with its lamps lit, firs, a fence, and the tracks of the fox. The bell of the barn swings when a goose is taken. */
import type { Ground, Layout } from '../../boards/types';
import { hex, mix } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { TABLE_TOP } from '../../gl3d/board/board';
import { type Mesh, lathe, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, isAtRest, lightOf } from '../../tiles/around';

const SNOW = hex(0xdfe4f2);
const TROD = hex(0xc3cbe2);
const TRACK = hex(0x929fc2);
const NIGHT = hex(0x232c50);
const BARN = hex(0xa8392f);
const BEAM = hex(0xf0e2cf);
const DOOR = hex(0x6b2a24);
const LIT = hex(0xffc864);
const FIR = [hex(0x2c5b50), hex(0x376b5a)];
const WOOD = hex(0x6a4c3b);
const BRASS = hex(0xd9a441);
const COAL = hex(0x2a2430);
const CARROT = hex(0xf08a2c);
const RED = hex(0xcf3a2c);

/** Seconds that the bell swings. */
const RING = 2.2;
/** At rest, always the same picture. */
const swingOf = (glad: number): number => (glad < RING ? 0.6 * (1 - glad / RING) * Math.sin(glad * 11) : 0);

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const yard = once(() => lathe([[0, 0], [6.6, 0], [6.4, 0.03], [0, 0.03]], 48));
const skirt = once(() => lathe([[0, 0.25], [1, 0], [0.55, 0.62], [0, 1.15]], 9));
const cap = once(() => lathe([[0, 0], [0.6, 0], [0.34, 0.36], [0, 0.72]], 9));
const bell = once(() => lathe([[0, -0.36], [0.24, -0.36], [0.17, -0.2], [0.13, -0.05], [0, 0]], 12));
const gable = once(() => plate([[-2.1, 0], [2.1, 0], [0, 1.5]], 3.2, 0.02));

/** Of the evening: everything is bluer. */
const toneOf = (dark: boolean) => (color: Color) => (dark ? mix(color, NIGHT, 0.55) : color);
type Tone = ReturnType<typeof toneOf>;

const at = (r3: Renderer3D, x: number, z: number, draw: () => void, turn = 0, size = 1) => {
  r3.push();
  r3.translate(x, 0, z);
  if (turn) r3.rotateY(turn);
  if (size !== 1) r3.scale(size);
  draw();
  r3.pop();
};

function drawBarn(r3: Renderer3D, tone: Tone, swing: number): void {
  r3.material('wood', 9);
  r3.box(0, 1.2, 0, 4.2, 2.4, 3.2, tone(BARN), 0.03);
  r3.mesh(gable(), 0, 2.4, 0, tone(BARN));
  r3.box(0, 0.95, 1.6, 1.7, 1.9, 0.12, tone(DOOR), 0.02);
  r3.material('matte');
  for (const side of [-1, 1]) {
    // The roof, and the snow that lies on it.
    r3.push();
    r3.translate(side * 1.12, 3.18, 0);
    r3.rotateZ(-side * 0.62);
    r3.box(0, 0, 0, 2.85, 0.12, 3.8, tone(WOOD), 0.02);
    r3.box(-side * 0.05, 0.15, 0, 2.7, 0.22, 3.7, tone(SNOW), 0.09);
    r3.pop();
    r3.box(side * 0.88, 0.97, 1.67, 0.13, 1.95, 0.08, tone(BEAM), 0);
    r3.push();
    r3.translate(0, 0.95, 1.68);
    r3.rotateZ(side * 0.73);
    r3.box(0, 0, 0, 0.12, 2.4, 0.05, tone(BEAM), 0);
    r3.pop();
  }
  r3.box(0, 1.95, 1.67, 1.9, 0.13, 0.08, tone(BEAM), 0);
  r3.push();
  r3.glow(0.85);
  for (const side of [-1, 1]) {
    r3.box(side * 1.5, 1.35, 1.6, 0.55, 0.6, 0.1, LIT, 0.03);
    r3.halo(side * 1.5, 1.35, 1.75, 1.9, [1, 0.7, 0.3, 0.35]);
    r3.halo(side * 1.5, 0.04, 2.6, 2.6, [1, 0.62, 0.25, 0.3], true);
  }
  r3.pop();
  for (const side of [-1, 1]) {
    r3.box(side * 1.5, 1.35, 1.67, 0.05, 0.6, 0.04, tone(BEAM), 0);
    r3.box(side * 1.5, 1.35, 1.67, 0.55, 0.05, 0.04, tone(BEAM), 0);
  }
  r3.box(0, 3.3, 1.85, 0.12, 0.12, 0.6, tone(WOOD), 0);
  r3.push();
  r3.translate(0, 3.24, 2);
  r3.rotateZ(swing);
  r3.scale(1.35);
  r3.material('brass');
  r3.mesh(bell(), 0, 0, 0, BRASS);
  drawDot(r3, 0, -0.38, 0, 0.07, WOOD);
  r3.pop();
}

function drawFir(r3: Renderer3D, tone: Tone, seed: number): void {
  r3.material('wood');
  r3.cylinder(0, 0.25, 0, 0.16, 0.5, tone(WOOD));
  for (let i = 0; i < 3; i++) {
    r3.push();
    r3.translate(0, 0.4 + i * 0.68, 0);
    r3.rotateY(seed + i);
    r3.scale(1.05 - i * 0.26);
    r3.material('leaf');
    r3.mesh(skirt(), 0, 0, 0, tone(FIR[(seed + i) % 2]));
    r3.material('matte');
    r3.mesh(cap(), 0, 0.47, 0, tone(SNOW));
    r3.pop();
  }
}

function drawFence(r3: Renderer3D, tone: Tone, posts: number): void {
  for (let i = 0; i < posts; i++) {
    r3.material('wood', i);
    r3.box(i, 0.4, 0, 0.14, 0.8, 0.14, tone(WOOD), 0.02);
    r3.material('matte');
    r3.box(i, 0.84, 0, 0.22, 0.12, 0.22, tone(SNOW), 0.05);
    if (i === posts - 1) return;
    for (const y of [0.3, 0.6]) r3.box(i + 0.5, y, 0, 0.9, 0.09, 0.07, tone(WOOD), 0);
    r3.box(i + 0.5, 0.67, 0, 0.85, 0.06, 0.1, tone(SNOW), 0);
  }
}

function drawSnowman(r3: Renderer3D, tone: Tone): void {
  // It leans back a little: its face is seen from above.
  r3.rotateX(-0.45);
  r3.material('matte');
  r3.sphere(0, 0.42, 0, 0.48, tone(SNOW));
  r3.sphere(0, 1.05, 0, 0.34, tone(SNOW));
  r3.cylinder(0, 0.8, 0, 0.3, 0.12, tone(RED));
  r3.cone(0, 1.5, -0.04, 0.26, 0.42, tone(RED));
  drawDot(r3, 0, 1.72, -0.04, 0.09, tone(SNOW));
  for (const side of [-1, 1]) drawDot(r3, side * 0.12, 1.13, 0.31, 0.045, COAL);
  for (const y of [0.35, 0.56]) drawDot(r3, 0, y, 0.47, 0.05, COAL);
  r3.push();
  r3.translate(0, 1.03, 0.45);
  r3.rotateX(Math.PI / 2);
  r3.cone(0, 0, 0, 0.06, 0.32, CARROT);
  r3.pop();
}

/** Two by two, from the firs to the board and away again. */
const TRACKS = Array.from({ length: 26 }, (_, i) => {
  const along = i / 25;
  return [5.9 - along * 10.6 + (i % 2) * 0.12, 5.6 + 1.5 * Math.sin(along * 3.4) + (i % 2) * 0.32] as const;
});

function drawFlatFir(r: Renderer, tone: Tone, x: number, y: number, size: number): void {
  r.circle(x + size * 0.15, y + size * 0.2, size, [0.1, 0.12, 0.3, 0.2]);
  for (const [i, share] of [1, 0.72, 0.42].entries()) {
    r.circle(x, y, size * share, tone(FIR[i % 2]));
    r.circle(x - size * 0.06, y - size * 0.08, size * share * 0.72, tone(SNOW));
  }
  r.circle(x, y, size * 0.12, tone(FIR[0]));
}

/** The barn from above: its two slopes of snow, the ridge, the light that falls from its windows, and the bell in front. */
function drawFlatBarn(r: Renderer, tone: Tone, x: number, y: number, size: number, swing: number): void {
  const [wide, deep] = [size * 2.4, size * 1.7];
  for (const side of [-1, 1]) {
    r.circle(x + side * wide * 0.3, y + deep * 0.56, size * 0.42, [1, 0.72, 0.32, 0.3]);
    r.circle(x + side * wide * 0.3, y + deep * 0.52, size * 0.22, [1, 0.8, 0.42, 0.55]);
  }
  r.rect(x - wide / 2 - 3, y - deep / 2 - 3, wide + 6, deep + 6, tone(BARN), roundOf(4));
  r.rect(x - wide / 2, y - deep / 2, wide / 2, deep, tone(SNOW), roundOf(3));
  r.rect(x, y - deep / 2, wide / 2, deep, tone(TROD), roundOf(3));
  r.line(x, y - deep / 2, x, y + deep / 2, size * 0.09, tone(WOOD));
  r.circle(x + swing * size * 0.4, y + deep / 2 + size * 0.14, size * 0.17, tone(WOOD));
  r.circle(x + swing * size * 0.4, y + deep / 2 + size * 0.14, size * 0.13, BRASS);
}

function drawFlat(r: Renderer, layout: Layout, glad: number): void {
  const tone = toneOf(r.theme.dark);
  const { cell } = layout;
  const [x, y] = [layout.x + 3 * cell, layout.y + 3 * cell];
  r.clear(tone(SNOW));
  const wide = r.width > r.height;
  r.circle(x, y, cell * (wide ? 4.9 : 4.3), tone(TROD));
  const swing = swingOf(r.reducedMotion ? Infinity : glad);
  if (wide) {
    for (const [i, [across, down]] of [[-4.5, -2.7], [-4.3, 2.9], [4.5, 3]].entries()) drawFlatFir(r, tone, x + across * cell, y + down * cell, cell * (0.62 + 0.08 * i));
    drawFlatBarn(r, tone, r.width - 38, r.height - 42, 25, swing);
    return;
  }
  // In the corners that the cross leaves free, the snow and the tracks.
  for (const [i, [across, away]] of TRACKS.entries()) if (i % 2 === 0 || cell > 30) r.circle(x + across * cell * 0.72, y + (away - 1.4) * cell, cell * 0.09, tone(TRACK));
  const top = y - 4.9 * cell;
  drawFlatBarn(r, tone, 104, top - 56, 52, swing);
  for (const [across, up, size] of [[232, 34, 28], [288, 78, 34], [336, 22, 24], [22, 128, 26], [206, 118, 22]]) drawFlatFir(r, tone, across, top - up, size);
  const foot = y + 4.95 * cell;
  drawFlatFir(r, tone, 318, foot + 34, 26);
  for (let i = 0; i < 7; i++) {
    r.line(8 + i * 30, foot + 44, 34 + i * 30, foot + 44, 5, tone(WOOD));
    r.circle(6 + i * 30, foot + 44, 6, tone(WOOD));
    r.circle(6 + i * 30, foot + 43, 4.5, tone(SNOW));
  }
}

export const ground: Ground = {
  look: ({ dark }) => ({
    mood: lightOf(dark, [1.72, 1.2, 1], [0.36, 0.42, 0.72]),
    stage: { min: [-9, TABLE_TOP, -11], max: [9, 4, 8] },
    follows: true,
    whole: true,
    background: dark ? NIGHT : hex(0xc9b6d6),
    ambient: dark ? 0.36 : 0.5,
  }),
  drawFlat,
  drawSolid(r3, { views }, glad) {
    const tone = toneOf(r3.theme.dark);
    r3.push();
    r3.translate(0, TABLE_TOP, 0);
    // The board turns; the farm stays around who looks.
    r3.rotateY(Math.atan2(-views[0].view[8], views[0].view[0]));
    r3.material('matte');
    r3.box(0, -0.25, 0, 90, 0.5, 90, tone(SNOW), 0);
    r3.mesh(yard(), 0, 0, 0, tone(TROD));
    // A flat screen shows less behind the board, and more beside it: under the message of the page.
    const wide = r3.width > r3.height;
    const barn = () => drawBarn(r3, tone, swingOf(isAtRest(r3) ? Infinity : glad));
    if (wide) at(r3, -7.4, -1.2, barn, 0.5, 0.6);
    else at(r3, -2.2, -9.6, barn, 0.22);
    const firs = wide ? [[-6.4, -5.6, 1], [6.9, -4.2, 1.1], [8.3, -2.6, 0.8], [7.6, 5, 0.9], [-7.8, 4.4, 1]] : [[1.9, -10.4, 1.1], [3.6, -8.8, 1.3], [5.6, -10, 1.2], [5.2, -7, 0.85], [-5.9, -8, 1], [4.4, 7.8, 0.8]];
    for (const [i, [x, z, size]] of firs.entries()) at(r3, x, z, () => drawFir(r3, tone, i), 0, size);
    if (wide) at(r3, 7.2, 1.6, () => drawSnowman(r3, tone), -0.5, 0.9);
    else {
      at(r3, 1.8, -6.7, () => drawFence(r3, tone, 5), 0.06);
      at(r3, -5.6, -5.9, () => drawFence(r3, tone, 2), -0.1);
      at(r3, 0.4, 7.6, () => drawSnowman(r3, tone), -0.2, 0.85);
    }
    r3.material('matte');
    for (const [x, z] of TRACKS) r3.cylinder(x, 0.035, z, 0.1, 0.012, tone(TRACK));
    r3.pop();
  },
};
