/** The square and the stage of the theatre: later.ts has the other rooms. All that matters here is a dark shape on a light wall. `see.has` gives what the player has done. */
import type { Color, Renderer } from '../../gl/types';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture } from '../../narrative/picture';

export const WIDE = WORLD.right - WORLD.left;
export const DARK = ink('#120b16');
export const SHADE = ink('#2a2036');
export const BRASS = ink('#c99a4b');
export const SHINE = ink('#ffe2a3');
export const PAPER = ink('#f0e3c6');
export const RED = ink('#a5283a');
export const WALL = ink('#fbeccb');
export const WOOD = ink('#8a5a34');

// 1. The shadows

type Shape = (r: Renderer, x: number, y: number, s: number, color: Color) => void;

export const elephant: Shape = (r, x, y, s, color) => {
  oval(r, x + 6 * s, y - 21 * s, 19 * s, 13 * s, color);
  for (const at of [-6, 1, 13, 20]) r.rect(x + at * s, y - 16 * s, 6 * s, 16 * s, color, { radius: 1.5 * s });
  oval(r, x - 14 * s, y - 27 * s, 10 * s, 9.5 * s, color);
  oval(r, x - 6 * s, y - 27 * s, 7 * s, 9 * s, color, 0.2);
  strand(r, bend([x - 20 * s, y - 27 * s], [x - 31 * s, y - 16 * s], [x - 33 * s, y - 33 * s], 9), 6 * s, color, 2.6 * s);
  strand(r, bend([x + 24 * s, y - 26 * s], [x + 30 * s, y - 22 * s], [x + 28 * s, y - 13 * s], 5), 1.6 * s, color);
};
export const boat: Shape = (r, x, y, s, color) => {
  r.poly([x - 26 * s, y - 13 * s, x + 26 * s, y - 13 * s, x + 17 * s, y, x - 17 * s, y], color);
  r.rect(x - 1.2 * s, y - 46 * s, 2.4 * s, 34 * s, color);
  r.poly([x + 2.5 * s, y - 42 * s, x + 23 * s, y - 16 * s, x + 2.5 * s, y - 16 * s], color);
  r.poly([x - 1 * s, y - 46 * s, x - 13 * s, y - 42 * s, x - 1 * s, y - 38 * s], color);
};
export const swan: Shape = (r, x, y, s, color) => {
  oval(r, x + 5 * s, y - 9 * s, 21 * s, 9 * s, color);
  r.poly([x + 12 * s, y - 15 * s, x + 31 * s, y - 22 * s, x + 23 * s, y - 6 * s], color);
  strand(r, bend([x - 11 * s, y - 9 * s], [x - 27 * s, y - 22 * s], [x - 13 * s, y - 32 * s], 9), 5.4 * s, color, 3.6 * s);
  oval(r, x - 13.5 * s, y - 34 * s, 5.4 * s, 4 * s, color, 0.3);
  r.poly([x - 17 * s, y - 36 * s, x - 26 * s, y - 31 * s, x - 17 * s, y - 31.5 * s], color);
};
/** `half`: 1 the right half, -1 the left one, 0 both. */
export function sun(r: Renderer, x: number, y: number, s: number, color: Color, half = 0) {
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2;
    const [a, b] = [Math.sin(angle), -Math.cos(angle)];
    if (half && Math.sign(a) !== half) continue;
    r.poly([x + a * 17 * s - b * 3 * s, y + b * 17 * s + a * 3 * s, x + a * 28 * s, y + b * 28 * s, x + a * 17 * s + b * 3 * s, y + b * 17 * s - a * 3 * s], color);
  }
  const points: number[] = [];
  for (let i = 0; i <= 24; i++) {
    const angle = half ? half * (i / 24) * Math.PI : (i / 24) * Math.PI * 2;
    points.push(x + Math.sin(angle) * 14 * s, y - Math.cos(angle) * 14 * s);
  }
  r.poly(points, color);
}
/** A child who waves a little. `hat`: that of Filoche, with its feather. */
export function child(r: Renderer, x: number, y: number, s: number, color: Color, time: number, hat = false) {
  const lean = Math.sin(time * 0.8) * 0.8 * s;
  for (const side of [-1, 1]) r.rect(x + side * 3.4 * s - 1.9 * s, y - 14 * s, 3.8 * s, 14 * s, color, { radius: 1.5 * s });
  r.poly([x - 5 * s + lean, y - 31 * s, x + 5 * s + lean, y - 31 * s, x + 8 * s, y - 11 * s, x - 8 * s, y - 11 * s], color);
  strand(r, bend([x - 4 * s + lean, y - 29 * s], [x - 11 * s, y - 24 * s], [x - 11 * s, y - 16 * s], 5), 3 * s, color, 2.4 * s);
  strand(r, bend([x + 4 * s + lean, y - 29 * s], [x + 12 * s, y - 27 * s], [x + 14 * s + lean, y - (36 + 3 * Math.sin(time * 2.2)) * s], 5), 3 * s, color, 2.4 * s);
  r.circle(x + lean, y - 37 * s, 6.6 * s, color);
  if (!hat) return;
  oval(r, x + lean, y - 42 * s, 12 * s, 2.4 * s, color, -0.08);
  r.poly([x - 6 * s + lean, y - 42 * s, x - 4 * s + lean, y - 51 * s, x + 5 * s + lean, y - 50 * s, x + 6.5 * s + lean, y - 42 * s], color);
  strand(r, bend([x + 4 * s + lean, y - 45 * s], [x + 11 * s, y - 60 * s], [x + 20 * s + lean, y - 56 * s], 7), 3.4 * s, color, 0.8 * s);
}

// 2. The theatre

export function curtain(r: Renderer, x: number, width: number, top: number, bottom: number, tone: Color, time: number) {
  const folds = Math.max(3, Math.round(width / 11));
  const step = width / folds;
  for (let i = 0; i < folds; i++) {
    const sway = Math.sin(time * 0.6 + i) * 0.5;
    shadeAcross(r, x + i * step + sway, top, step + 0.6, bottom - top, [[0, blend(tone, DARK, 0.6)], [0.45, blend(tone, SHINE, 0.14)], [1, blend(tone, DARK, 0.5)]], 5);
  }
  r.rect(x, bottom - 5, width, 2.4, BRASS);
}
/** Walls of boards, warm where the lamp is, and the floor in front. */
export function room(r: Renderer, wall: Color, ground: number, x: number, y: number, power = 0.5) {
  r.rect(WORLD.left, WORLD.top, WIDE, ground - WORLD.top, blend(wall, DARK, 0.5));
  planks(r, WORLD.left, WORLD.top, WIDE, ground - WORLD.top, blend(wall, DARK, 0.42), 26, true);
  shadeDown(r, WORLD.left, WORLD.top, WIDE, 120, [[0, faded(DARK, 0.85)], [1, faded(DARK, 0)]], 30);
  planks(r, WORLD.left, ground, WIDE, WORLD.bottom - ground, blend(WOOD, DARK, 0.35), 9);
  r.rect(WORLD.left, ground - 4, WIDE, 5, blend(wall, DARK, 0.72));
  glow(r, x, y, 230, SHINE, power);
}
/** A lamp on its foot, turned to the left or to the right. */
export function spotlight(r: Renderer, x: number, y: number, s: number, side: number, lit: boolean, tone: Color = BRASS, light: Color = SHINE) {
  for (const foot of [-8, 0, 8]) r.line(x, y - 18 * s, x + foot * s, y, 1.8 * s, DARK);
  if (lit) glow(r, x + side * 14 * s, y - 26 * s, 48 * s, light, 0.7);
  r.poly([x - side * 9 * s, y - 32 * s, x + side * 7 * s, y - 35 * s, x + side * 11 * s, y - 38 * s, x + side * 11 * s, y - 15 * s, x + side * 7 * s, y - 18 * s, x - side * 9 * s, y - 20 * s], tone);
  oval(r, x + side * 11 * s, y - 26.5 * s, 3.4 * s, 11.5 * s, lit ? blend(light, [1, 1, 1, 1], 0.5) : ink('#4a4450'));
}
export const paper = (r: Renderer, x: number, y: number, width: number, height: number, lines: number, tone: Color = PAPER) => {
  r.rect(x + 1, y + 1.4, width, height, faded(DARK, 0.4));
  r.rect(x, y, width, height, tone, { radius: 1 });
  for (let i = 0; i < lines; i++) r.rect(x + 4, y + 5 + i * ((height - 8) / lines), (width - 8) * (0.6 + 0.4 * grain(i, x)), 1.3, faded(DARK, 0.55));
};
/** The three letters of the swan, as lines. `side` -1: seen from behind. */
export function letters(r: Renderer, x: number, y: number, s: number, side: number, color: Color) {
  r.line(x - side * 15 * s, y - 7 * s, x - side * 15 * s, y + 7 * s, 2.2 * s, color);
  r.circle(x, y, 7.5 * s, color, { stroke: 2.2 * s });
  r.line(x + side * 15 * s, y - 7 * s, x + side * 15 * s, y + 7 * s, 2.2 * s, color);
  r.line(x + side * 15 * s - 6 * s, y - 7 * s, x + side * 15 * s + 6 * s, y - 7 * s, 2.2 * s, color);
}

// 3. The first places

const charrette: Picture = {
  spots: { lampe: { x: 212, y: 60, width: 56, height: 76 } },
  draw(r, see) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 260, [[0, ink('#070b20')], [0.6, ink('#222a5c')], [1, ink('#6b5a86')]], 60);
    for (let i = 0; i < 70; i++) r.circle(WORLD.left + grain(i, 1) * WIDE, WORLD.top + grain(i, 2) * 170, 0.4 + 0.8 * grain(i, 3), [1, 1, 0.92, 0.5 + 0.35 * Math.sin(see.time + i * 2)]);
    glow(r, 62, 20, 60, ink('#dfe6ff'), 0.4);
    r.circle(62, 20, 12, ink('#f3f0dc'));
    r.circle(67, 17, 10.5, ink('#141a40'));
    // The houses around the square.
    for (let i = 0; i < 15; i++) {
      const [x, high] = [WORLD.left + i * 46, 50 + 40 * grain(i, 5)];
      r.rect(x, 178 - high, 44, high, ink('#1a1a38'));
      r.poly([x - 3, 178 - high, x + 47, 178 - high, x + 22, 160 - high], ink('#141330'));
      if (grain(i, 6) > 0.5) r.rect(x + 14, 190 - high, 8, 10, ink('#ffbe62', 0.75));
    }
    shadeDown(r, WORLD.left, 176, WIDE, WORLD.bottom - 176, [[0, ink('#3a3450')], [1, ink('#14101f')]], 30);
    for (let i = 0; i < 90; i++) oval(r, WORLD.left + grain(i, 8) * WIDE, 182 + grain(i, 9) * 120, 7, 2.2, faded(DARK, 0.25));
    glow(r, 240, 100, 190, SHINE, 0.55);
    oval(r, 184, 202, 118, 7, faded(DARK, 0.6));
    // The cart: a stage that is folded out, a square wheel in front and a round one behind.
    r.rect(92, 58, 176, 110, blend(WOOD, DARK, 0.6));
    shadeDown(r, 100, 66, 160, 92, [[0, blend(WALL, SHINE, 0.4)], [1, ink('#d9a662')]], 20);
    curtain(r, 94, 40, 62, 160, RED, see.time);
    curtain(r, 226, 40, 62, 160, RED, see.time + 2);
    for (let i = 0; i < 11; i++) r.poly([88 + i * 17, 48, 105 + i * 17, 48, 96.5 + i * 17, 70], i % 2 ? PAPER : RED);
    r.poly([80, 50, 282, 50, 268, 34, 94, 34], blend(WOOD, SHINE, 0.12));
    planks(r, 84, 160, 194, 18, WOOD, 2);
    r.rect(108, 172, 32, 32, blend(WOOD, DARK, 0.3), { stroke: 5 });
    r.line(108, 188, 140, 188, 2.6, WOOD);
    r.circle(238, 188, 18, blend(WOOD, DARK, 0.3), { stroke: 5 });
    for (let i = 0; i < 4; i++) r.line(238 - Math.cos(i * 0.785) * 15, 188 - Math.sin(i * 0.785) * 15, 238 + Math.cos(i * 0.785) * 15, 188 + Math.sin(i * 0.785) * 15, 1.8, WOOD);
    r.line(278, 168, 330, 186, 4, WOOD);
    // The pipe that speaks.
    strand(r, bend([92, 150], [52, 160], [56, 112], 10), 7, BRASS);
    r.poly([48, 114, 64, 114, 72, 96, 40, 96], BRASS);
    oval(r, 56, 96, 16, 4.5, DARK);
    // The only lamp, on its hook.
    r.line(240, 60, 240, 82, 1.6, DARK);
    glow(r, 240, 98, 62, SHINE, 0.9 + 0.06 * Math.sin(see.time * 5));
    r.rect(230, 82, 20, 5, BRASS, { radius: 1 });
    r.rect(231, 87, 18, 24, ink('#fff3cf'), { radius: 3 });
    r.rect(229, 110, 22, 5, BRASS, { radius: 1 });
    vignette(r, DARK, 0.5);
  },
};

const SHEET = { x: 82, y: 56, width: 184, height: 92 };
const PIPE = { x: 14, y: 56, width: 60, height: 126 };

const scene: Picture = {
  spots: {
    'ombre-elephant': SHEET, 'ombre-bateau': SHEET, 'ombre-cygne': SHEET,
    ecouter: PIPE, coups: PIPE,
    mot: { x: 276, y: 56, width: 70, height: 62 }, 'ramasser-carnet': { x: 276, y: 130, width: 60, height: 52 },
  },
  draw(r, see) {
    const next = !see.has('ombre-elephant') ? elephant : !see.has('ombre-bateau') ? boat : see.has('ombre-cygne') ? null : swan;
    room(r, ink('#7a3f45'), 162, 174, 90, 0.4);
    shadeDown(r, 74, 38, 200, 120, [[0, blend(WALL, DARK, 0.12)], [0.5, WALL], [1, ink('#e3bd84')]], 26);
    glow(r, 174, 100, 100, [1, 1, 0.94, 1], 0.7);
    curtain(r, WORLD.left, 226, WORLD.top, 166, RED, see.time);
    curtain(r, 272, 240, WORLD.top, 166, RED, see.time + 3);
    r.rect(WORLD.left, 26, WIDE, 9, BRASS, { radius: 4 });
    // The shadows already found stay at the edges of the wall, the next one is a pale outline.
    if (next) {
      const y = next === boat ? 144 : 138;
      // An edge of the same width all around: the shape in dark at eight places, then in light over them.
      for (let i = 0; i < 8; i++) next(r, 172 + Math.cos(i * 0.785) * 1.7, y + Math.sin(i * 0.785) * 1.7, 2, ink('#a5283a'));
      next(r, 172, y, 2, ink('#fdf0d2'));
      if (next !== swan) r.rect(84, 40, 180, 3, blend(WOOD, DARK, 0.2));
    } else letters(r, 176, 96, 1.7, 1, SHADE);
    if (see.has('ombre-elephant')) elephant(r, 106, 156, 0.62, SHADE);
    if (see.has('ombre-bateau')) boat(r, 244, 156, 0.62, SHADE);
    if (see.has('ombre-cygne')) swan(r, 146, 156, 0.7, SHADE);
    // Your shadow moves after you: one is at the foot of the wall, the other one a little later.
    child(r, 206, 160, 0.8, faded(SHADE, 0.75), see.time - 0.9);
    child(r, 196, 216, 1.15, ink('#3f6f86'), see.time);
    spotlight(r, 104, 218, 1.3, 1, true);
    // The pipe of Ombeline, with the marks of her knocks.
    strand(r, [[44, WORLD.top], [44, 128]], 13, blend(BRASS, DARK, 0.35));
    strand(r, [[42, WORLD.top], [42, 128]], 5, blend(BRASS, SHINE, 0.45));
    r.poly([38, 126, 50, 126, 64, 150, 24, 150], BRASS);
    oval(r, 44, 150, 20, 6, DARK);
    for (const y of [58, 112]) r.rect(35, y, 18, 5, blend(BRASS, SHINE, 0.3), { radius: 2 });
    // The slate.
    r.rect(280, 58, 62, 54, WOOD, { radius: 2 });
    r.rect(285, 63, 52, 44, ink('#26343a'));
    if (see.has('mot')) letters(r, 311, 85, 1, -1, PAPER);
    else for (let i = 0; i < 3; i++) r.line(291 + i * 15, 98, 301 + i * 15, 98, 1.6, ink('#dfe8e2', 0.75));
    r.rect(304, 112, 14, 3, PAPER, { radius: 1 });
    if (see.has('ombre-cygne') && !see.easy && !see.has('ramasser-carnet')) {
      r.poly([288, 172, 318, 166, 326, 178, 295, 184], ink('#33557a'));
      r.poly([290, 171, 318, 165.5, 325, 176, 296, 182], PAPER);
      r.line(304, 168.5, 311, 179, 1, faded(DARK, 0.6));
    }
    vignette(r, DARK, 0.45);
  },
};

export const pictures: Readonly<Record<string, Picture>> = { charrette, scene };

/** The things and the options, as line drawings: later.ts brings them all. Until then, their names alone are shown. */
export const icons: Record<string, string> = {};

