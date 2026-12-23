/** The first rooms of the station: later.ts has the others. Every room leans a little: what hangs says it, nobody else does. `see.has` gives what the player has done. */
import type { Color, Renderer } from '../../gl/types';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';

export const WIDE = WORLD.right - WORLD.left;
export const TALL = WORLD.bottom - WORLD.top;
export const DARK = ink('#06070d');
export const BRASS = ink('#c99a4b');
export const SHINE = ink('#ffe2a3');
export const LAMP = ink('#ffc36b');
export const PAPER = ink('#eadfc6');
export const WOOL = ink('#d2323a');
export const MOON = ink('#cfe0ff');
export const STEEL = ink('#7d8796');
const CREAM = ink('#e9d9b8');
/** What a plumb line does in a room that climbs a mountain. */
export const LEAN = 0.075;

// 1. Rooms

/** A wall and its wainscot, then the floor in front. */
export function room(r: Renderer, wall: Color, wood: Color, rail: number, ground: number, tone: Color) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, rail - WORLD.top, [[0, blend(wall, DARK, 0.75)], [0.45, blend(wall, DARK, 0.3)], [1, wall]], 46);
  for (let x = WORLD.left; x < WORLD.right; x += 13) r.rect(x, WORLD.top, 4, rail - WORLD.top, faded(DARK, 0.07));
  shadeDown(r, WORLD.left, rail, WIDE, ground - rail, [[0, wood], [1, blend(wood, DARK, 0.45)]], 24);
  if (ground - rail > 24) for (let x = WORLD.left + 2; x < WORLD.right; x += 34) {
    r.rect(x, rail + 7, 28, ground - rail - 13, blend(wood, DARK, 0.42), { radius: 1.5 });
    r.rect(x + 2, rail + 9, 25, ground - rail - 16, blend(wood, SHINE, 0.07), { radius: 1.5 });
    r.line(x + 2, rail + 9, x + 27, rail + 9, 0.7, faded(DARK, 0.7));
  }
  r.rect(WORLD.left, rail - 3, WIDE, 6, blend(wood, SHINE, 0.18));
  r.line(WORLD.left, rail - 2.6, WORLD.right, rail - 2.6, 0.9, faded(SHINE, 0.55));
  r.rect(WORLD.left, ground - 6, WIDE, 6, blend(wood, DARK, 0.55));
  shadeDown(r, WORLD.left, ground, WIDE, WORLD.bottom - ground, [[0, blend(tone, DARK, 0.55)], [0.25, tone], [1, blend(tone, DARK, 0.85)]], 40);
  for (let i = -16; i < 17; i++) r.line(180 + i * 24, ground, 180 + i * 58, WORLD.bottom, 0.7, faded(DARK, 0.4));
}

/** A lamp on its cord, and all its light. */
export function lamp(r: Renderer, x: number, y: number, see: Seen, shade: Color, light: Color = LAMP, power = 0.5) {
  const sway = see.has('volets') && !see.has('se-retourner') ? 0 : Math.sin(see.time * 0.9) * 0.012;
  const at = x + (y - WORLD.top) * (LEAN + sway);
  r.line(x, WORLD.top, at, y - 10, 1.2, DARK);
  glow(r, at, y + 5, 210, light, power);
  r.poly([at - 5, y - 11, at + 5, y - 10.4, at + 17, y + 3.4, at - 17, y + 0.6], shade);
  r.poly([at - 5, y - 11, at, y - 10.7, at - 4, y + 1.6, at - 17, y + 0.6], blend(shade, SHINE, 0.25));
  oval(r, at, y + 3, 9, 4.4, ink('#fff3cf'), LEAN);
  glow(r, at, y + 4, 34, light, 0.6);
}

/** Dark outside, or stars once all is known. */
export function stars(r: Renderer, x: number, y: number, width: number, height: number, see: Seen, seed: number, count = 26) {
  shadeDown(r, x, y, width, height, [[0, ink('#0a1330')], [0.7, ink('#26376b')], [1, ink('#7c8fc4')]], 18);
  for (let i = 0; i < count; i++) r.circle(x + 2 + grain(i, seed) * (width - 4), y + 2 + grain(i, seed + 1) * height * 0.7, 0.3 + 0.7 * grain(i, seed + 2), [1, 1, 0.94, 0.55 + 0.35 * Math.sin(see.time + i * 2)]);
  for (let i = 0; i < 7; i++) oval(r, x + width * grain(i, seed + 4), y + height, width * 0.22, height * (0.08 + 0.08 * grain(i, seed + 5)), ink('#dbe6ff', 0.4));
}

/** Boards that hide a window. */
export function shutter(r: Renderer, x: number, y: number, width: number, height: number, tone: Color) {
  r.rect(x, y, width, height, blend(tone, DARK, 0.6));
  for (let i = 0; i < height / 5; i++) {
    r.rect(x + 1.5, y + i * 5 + 0.8, width - 3, 3.6, blend(tone, SHINE, 0.05 + 0.08 * grain(i, x)));
    r.line(x + 1.5, y + i * 5 + 1, x + width - 1.5, y + i * 5 + 1, 0.5, faded(SHINE, 0.25));
  }
}

export function screws(r: Renderer, ...at: readonly (readonly [number, number])[]) {
  for (const [x, y] of at) {
    r.circle(x, y, 1.7, BRASS);
    r.line(x - 1.1, y - 0.6, x + 1.1, y + 0.6, 0.5, DARK);
  }
}

/** A sheet of paper with lines that nobody reads from here. */
export function sheet(r: Renderer, x: number, y: number, width: number, height: number, lines: number, head: Color = ink('#8f3b34')) {
  r.rect(x + 1.6, y + 2, width, height, faded(DARK, 0.45));
  shadeDown(r, x, y, width, height, [[0, PAPER], [1, blend(PAPER, DARK, 0.18)]], 10);
  r.rect(x + 3, y + 3.4, width - 6, 3.4, head);
  for (let i = 0; i < lines; i++) r.rect(x + 3.5, y + 11 + i * ((height - 15) / lines), (width - 7) * (0.55 + 0.45 * grain(i, x)), 1.2, ink('#6c5f4a', 0.6));
}

export function geranium(r: Renderer, x: number, y: number, s: number) {
  r.poly([x - 6 * s, y - 9 * s, x + 6 * s, y - 9 * s, x + 4.4 * s, y, x - 4.4 * s, y], ink('#a4573a'));
  r.rect(x - 7 * s, y - 11 * s, 14 * s, 3 * s, ink('#c07148'), { radius: s });
  for (let i = 0; i < 9; i++) oval(r, x + (grain(i, 3) - 0.5) * 17 * s, y - (13 + 8 * grain(i, 4)) * s, 3.6 * s, 2.7 * s, blend(ink('#3d6a45'), ink('#7fa463'), grain(i, 5)));
  for (let i = 0; i < 7; i++) r.circle(x + (grain(i, 6) - 0.5) * 14 * s, y - (19 + 8 * grain(i, 7)) * s, 2.1 * s, blend(ink('#e2705c'), ink('#ffb09a'), grain(i, 8)));
}

export interface Looks { coat: string; hair: string; skin: string; seated?: boolean; bun?: boolean; arms?: 'down' | 'up' | 'wave' | 'knit' }
/** Somebody, seen from the front. `y` is the ground. */
export function person(r: Renderer, x: number, y: number, s: number, see: Seen, { coat, hair, skin, seated = false, bun = false, arms = 'down' }: Looks) {
  const [cloth, face] = [ink(coat), ink(skin)];
  const breath = Math.sin(see.time * 1.2 + x) * 0.3 * s;
  const hip = y - (seated ? 15 : 24) * s;
  const neck = hip - 21 * s + breath;
  oval(r, x, y, 12 * s, 2.2 * s, faded(DARK, 0.5));
  for (const side of [-1, 1]) {
    r.line(x + side * 3.4 * s, hip, x + side * (seated ? 5 : 3.6) * s, y - 2 * s, 5.4 * s, ink('#23283a'));
    oval(r, x + side * (seated ? 6 : 4.4) * s, y - 1.6 * s, 4.2 * s, 2 * s, ink('#14151f'));
  }
  r.poly([x - 7 * s, neck + 2 * s, x + 7 * s, neck + 2 * s, x + 9.5 * s, hip + 7 * s, x - 9.5 * s, hip + 7 * s], cloth);
  r.poly([x + 1 * s, neck + 2 * s, x + 7 * s, neck + 2 * s, x + 9.5 * s, hip + 7 * s, x + 2 * s, hip + 7 * s], blend(cloth, DARK, 0.28));
  r.rect(x - 7 * s, neck - 0.5 * s, 14 * s, 6 * s, cloth, { radius: 3 * s });
  const arm = (side: number, ...points: [number, number][]) => {
    strand(r, [[x + side * 6.4 * s, neck + 3 * s], ...points.map(([a, b]) => [x + side * a * s, neck + b * s] as [number, number])], 3.9 * s, blend(cloth, side < 0 ? SHINE : DARK, 0.12));
    const [a, b] = points.at(-1)!;
    r.circle(x + side * a * s, neck + b * s, 2 * s, face);
  };
  if (arms === 'up') for (const side of [-1, 1]) arm(side, [11, -3], [12, -13]);
  else if (arms === 'knit') for (const side of [-1, 1]) arm(side, [9.5, 9], [3.4, 13 + side * Math.sin(see.time * 5) * 0.7]);
  else {
    arm(-1, [9, 10], [8, 19]);
    if (arms === 'wave') arm(1, [11, 0], [14 + Math.sin(see.time * 4) * 2.4, -11]);
    else arm(1, [9, 10], [8, 19]);
  }
  const head = neck - 6.6 * s;
  oval(r, x, head + 0.5 * s, 6.4 * s, 6.9 * s, ink(hair));
  oval(r, x, head + 1 * s, 4.7 * s, 5.5 * s, face);
  oval(r, x, head - 3.7 * s, 5 * s, 2.9 * s, ink(hair));
  if (bun) r.circle(x, head - 8 * s, 3.2 * s, ink(hair));
  for (const side of [-1, 1]) r.circle(x + side * 1.8 * s, head + 0.8 * s, 0.6 * s, DARK);
  strand(r, bend([x - 1.5 * s, head + 3.4 * s], [x, head + 4.6 * s], [x + 1.5 * s, head + 3.4 * s], 4), 0.6 * s, ink('#6b2f2a'));
}

// 2. The scenes

const TIMETABLE = { x: 18, y: 58, width: 54, height: 58 };
const KNITTER = { x: 80, y: 88, width: 72, height: 92 };
const BAROMETER = { x: 154, y: 56, width: 48, height: 52 };
const DOOR = { x: 288, y: 58, width: 58, height: 122 };
const GRATING = { x: 156, y: 134, width: 60, height: 48 };

const salle: Picture = {
  spots: {
    'lire-horaires': TIMETABLE, 'ouvrir-boite': { x: 18, y: 122, width: 56, height: 58 },
    'parler-ozanne': KNITTER, 'demander-echarpe': KNITTER,
    'voir-barometre': BAROMETER, 'relire-barometre': BAROMETER,
    grille: GRATING, trappe: GRATING,
    'ecouter-radiateur': { x: 222, y: 96, width: 60, height: 60 },
    'pousser-porte': DOOR, sortir: DOOR,
  },
  draw(r, see) {
    room(r, ink('#7f7350'), ink('#1f5a45'), 104, 160, ink('#5b3f2c'));
    // The window over the radiator, shut until the whole station is.
    r.rect(218, 34, 62, 58, ink('#173d30'), { radius: 2 });
    if (see.has('se-retourner')) {
      stars(r, 222, 38, 54, 50, see, 11);
      r.rect(247.5, 38, 3, 50, ink('#173d30'));
      glow(r, 249, 70, 70, MOON, 0.22);
    } else for (const x of [222, 250]) shutter(r, x, 38, 26, 50, ink('#2f6d55'));
    r.rect(214, 90, 70, 5, ink('#2c7458'), { radius: 1 });
    // The timetable, the barometer, and a geranium with its screws.
    r.rect(18, 54, 52, 62, ink('#173d30'), { radius: 1 });
    sheet(r, 21, 57, 46, 56, 8, ink('#1f3f6b'));
    r.circle(178, 80, 21, ink('#5d3a22'));
    r.circle(178, 80, 18.5, BRASS);
    r.circle(178, 80, 15.5, PAPER);
    for (let i = 0; i < 13; i++) {
      const [a, b] = [Math.cos(2.4 + i * 0.39), Math.sin(2.4 + i * 0.39)];
      r.line(178 + a * 12, 80 + b * 12, 178 + a * 14.6, 80 + b * 14.6, 0.8, DARK);
    }
    const sinks = see.has('volets') ? 2.85 : 4.2 - Math.min(0.6, see.time * 0.01);
    r.line(178, 80, 178 + Math.cos(sinks) * 12, 80 + Math.sin(sinks) * 12, 1.6, DARK);
    r.line(178, 80, 178 + Math.cos(5.13) * 11, 80 + Math.sin(5.13) * 11, 1.1, ink('#d59a2c'));
    r.circle(178, 80, 2, BRASS);
    r.circle(172, 73, 5, [1, 1, 1, 0.28]);
    geranium(r, 136, 100, 0.9);
    screws(r, [131, 98], [141, 98]);
    // Bench, knitter, and a scarf as long as a platform.
    r.rect(6, 132, 150, 5, ink('#8d5f35'), { radius: 1.5 });
    r.line(6, 132.6, 156, 132.6, 1, faded(SHINE, 0.75));
    r.rect(6, 118, 150, 4, ink('#744b2a'), { radius: 1.5 });
    for (const x of [12, 76, 146]) r.rect(x, 118, 4.5, 50, ink('#54351f'));
    screws(r, [14, 166], [78, 166], [148, 166]);
    person(r, 114, 170, 1.45, see, { coat: '#5c4a78', hair: '#d8d3cc', skin: '#e3b796', seated: true, bun: true, arms: 'knit' });
    if (!see.has('demander-echarpe')) {
      strand(r, bend([114, 124], [118, 150], [96, 166]).concat(bend([96, 166], [60, 178], [84, 184])), 9, blend(WOOL, DARK, 0.25));
      strand(r, bend([114, 124], [118, 150], [96, 166]).concat(bend([96, 166], [60, 178], [84, 184])), 5.5, WOOL);
    } else strand(r, bend([114, 126], [122, 132], [116, 140]), 6, WOOL);
    for (const side of [-1, 1]) r.line(114 - side * 9, 119, 114 + side * 5, 127, 1, ink('#e8eef5'));
    if (!see.has('parler-ozanne')) {
      r.circle(142, 164, 7.5, WOOL);
      for (let i = 0; i < 4; i++) strand(r, bend([135.5, 161 + i * 2], [142, 156 + i * 3], [148.5, 161 + i * 2], 5), 0.7, blend(WOOL, DARK, 0.35));
    }
    // The cake in its box, which slides.
    r.rect(22, 113, 44, 19, ink('#e4d6bd'), { radius: 1 });
    r.rect(20, 109, 48, 6, ink('#f6ecd8'), { radius: 1 });
    r.rect(41, 109, 4, 23, ink('#7fa0c9'));
    for (const side of [-1, 1]) oval(r, 43 + side * 5, 107, 5, 2.6, ink('#9cb9dc'), side * 0.4);
    // The radiator, and its frost.
    for (let i = 0; i < 7; i++) {
      shadeAcross(r, 228 + i * 7, 108, 6, 44, [[0, ink('#d8d2bd')], [0.5, ink('#aaa48f')], [1, ink('#5f5b4e')]], 4);
      r.circle(231 + i * 7, 108, 3, ink('#cfc8b2'));
    }
    r.rect(225, 148, 54, 4, ink('#6d685a'));
    for (let i = 0; i < 18; i++) r.circle(228 + grain(i, 5) * 47, 110 + grain(i, 6) * 13, 0.9, [0.9, 0.97, 1, 0.75]);
    // The door of the platform.
    r.rect(288, 34, 60, 130, ink('#143529'), { radius: 1 });
    shadeAcross(r, 293, 39, 50, 125, [[0, ink('#35775c')], [0.5, ink('#28614a')], [1, ink('#1b4636')]], 10);
    r.rect(300, 48, 36, 40, ink('#0d1622'), { radius: 2 });
    if (see.has('micro') && see.has('tourner')) {
      shadeDown(r, 300, 48, 36, 40, [[0, ink('#ffb45e')], [1, ink('#ff7f6b')]], 10);
      glow(r, 318, 70, 60, ink('#ffb060'), 0.5);
    }
    r.rect(302, 94, 32, 15, PAPER);
    for (let i = 0; i < 3; i++) r.rect(305, 97 + i * 4, 26 - i * 5, 1.3, ink('#8f3b34'));
    r.circle(337, 122, 3.2, BRASS);
    r.rect(335.6, 128, 2.8, 5, DARK);
    // The grating.
    r.poly([164, 164, 210, 164, 218, 182, 156, 182], ink('#17120f'));
    if (see.has('trappe')) {
      r.poly([168, 166, 207, 166, 212, 180, 162, 180], ink('#02040a'));
      for (const x of [178, 197]) r.line(x, 160, x + (x - 187) * 0.2, 182, 2.4, ink('#b08a55'));
      for (let i = 0; i < 3; i++) r.line(178, 167 + i * 5, 197, 167 + i * 5, 2, ink('#b08a55'));
      r.poly([164, 164, 210, 164, 206, 142, 168, 142], ink('#3a3734'));
    }
    const [up, down] = see.has('trappe') ? [142, 163] : [165, 181];
    for (let i = 0; i < 9; i++) r.line(168 + i * 4.8, up, (see.has('trappe') ? 166 : 160) + i * (see.has('trappe') ? 5.3 : 6.6), down, 1.7, ink('#8d8377'));
    if (!see.has('grille')) r.circle(196, 175, 1.6 + 0.5 * Math.sin(see.time * 2), SHINE);
    if (see.has('grille')) for (let i = 0; i < 3; i++) r.circle(174 + i * 13, see.has('trappe') ? 153 : 173, 3.4, BRASS);
    lamp(r, 196, 24, see, ink('#8a3f2c'));
    vignette(r, DARK);
  },
};

/** The five cups of the line, from their own drawings, in no useful order: the clues give it. */
export const CUPS = ['t-cascade', 't-moulin', 't-arbre', 't-pont', 't-tunnel'] as const;
export const GLAZE: Readonly<Record<string, string>> = { 't-tunnel': '#4a4f63', 't-arbre': '#5f8d55', 't-moulin': '#c9834a', 't-cascade': '#5b9cc0', 't-pont': '#a7626d' };
const LINE = ['t-moulin', 't-pont', 't-tunnel', 't-cascade', 't-arbre'];

function cup(r: Renderer, x: number, y: number, which: string, s = 1) {
  const glaze = ink(GLAZE[which]);
  r.circle(x + 8 * s, y - 6 * s, 3.4 * s, glaze, { stroke: 1.7 * s });
  r.poly([x - 8 * s, y - 12 * s, x + 8 * s, y - 12 * s, x + 5.6 * s, y, x - 5.6 * s, y], glaze);
  r.poly([x - 8 * s, y - 12 * s, x - 3 * s, y - 12 * s, x - 2.6 * s, y, x - 5.6 * s, y], blend(glaze, SHINE, 0.35));
  oval(r, x, y - 12 * s, 8 * s, 2.1 * s, blend(glaze, SHINE, 0.55));
  const mark = ink('#fff4dc');
  if (which === 't-moulin') for (const a of [0.5, 2.07]) r.line(x - Math.cos(a) * 4 * s, y - 5.5 * s - Math.sin(a) * 4 * s, x + Math.cos(a) * 4 * s, y - 5.5 * s + Math.sin(a) * 4 * s, 1.2 * s, mark);
  if (which === 't-pont') strand(r, bend([x - 4 * s, y - 3 * s], [x, y - 11 * s], [x + 4 * s, y - 3 * s], 7), 1.3 * s, mark);
  if (which === 't-tunnel') oval(r, x, y - 4.6 * s, 3.4 * s, 3.4 * s, DARK);
  if (which === 't-cascade') for (const dx of [-2, 0, 2]) r.line(x + dx * s, y - 9 * s, x + dx * s, y - 2.5 * s, 1 * s, mark);
  if (which === 't-arbre') {
    r.line(x, y - 2 * s, x, y - 5 * s, 1.1 * s, mark);
    r.circle(x, y - 6.8 * s, 2.7 * s, mark);
  }
}

const buffet: Picture = {
  spots: {
    'prendre-avis': { x: 16, y: 58, width: 52, height: 62 }, 'lire-ardoise': { x: 78, y: 56, width: 78, height: 52 },
    tasses: { x: 104, y: 112, width: 140, height: 52 }, 'prendre-aimant': { x: 280, y: 58, width: 64, height: 120 },
  },
  draw(r, see) {
    room(r, ink('#dcb98a'), ink('#b9642f'), 116, 170, ink('#6d4a38'));
    for (let row = 0; row < 4; row++) for (let i = 0; i < 50; i++) r.rect(WORLD.left + i * 13.4, 64 + row * 13, 12.6, 12.2, blend(CREAM, (i + row) % 5 ? ink('#c9a06b') : ink('#e08a45'), 0.25 + 0.3 * grain(i + row * 60, 3)), { radius: 0.8 });
    // The neon.
    glow(r, 200, 22, 230, ink('#ffd9a0'), 0.5);
    r.rect(112, 16, 176, 7, ink('#fff6df'), { radius: 3.5 });
    glow(r, 200, 20, 100, ink('#ffb066'), 0.4);
    // Notice, slate, hooks.
    if (!see.has('prendre-avis')) sheet(r, 22, 62, 40, 52, 6, ink('#b3372e'));
    else for (const [x, y] of [[24, 64], [60, 64]]) r.circle(x, y, 1.6, STEEL);
    r.rect(80, 56, 74, 48, ink('#7c4c2b'), { radius: 2 });
    r.rect(84, 60, 66, 40, ink('#25302f'));
    for (let i = 0; i < 5; i++) r.rect(89, 65 + i * 6.6, 54 * (0.6 + 0.4 * grain(i, 8)), 1.5, ink('#e6ece4', 0.75));
    r.circle(143, 93, 3.4, ink('#e6ece4', 0.6), { stroke: 1 });
    r.rect(166, 58, 100, 42, ink('#8c4c26'), { radius: 2 });
    planks(r, 169, 61, 94, 36, ink('#b06c38'), 3);
    LINE.forEach((which, i) => {
      const x = 180 + i * 18;
      strand(r, bend([x, 70], [x + 1, 79], [x + 5, 75], 6), 1.6, BRASS);
      if (see.has('tasses')) cup(r, x - 4, 91, which, 0.85);
    });
    // The counter and its edge, as on a boat.
    shadeDown(r, WORLD.left, 146, 424, 60, [[0, ink('#d8793a')], [1, ink('#5b2c1b')]], 20);
    for (let i = 0; i < 11; i++) r.rect(-140 + i * 38, 154, 31, 46, faded(DARK, 0.16), { radius: 2 });
    r.rect(WORLD.left, 138, 428, 9, ink('#efe2c4'), { radius: 1.5 });
    r.rect(WORLD.left, 134, 428, 4, BRASS, { radius: 2 });
    r.line(WORLD.left, 134.8, 278, 134.8, 1, SHINE);
    // The coffee that tries to say something.
    r.rect(44, 116, 21, 19, ink('#f7efdf'), { radius: 3 });
    r.circle(68, 125, 5, ink('#f7efdf'), { stroke: 2.2 });
    r.poly([46, 118.6, 63, 121.4, 63, 123, 46, 120.4], ink('#4b2917'));
    for (let i = 0; i < 2; i++) strand(r, bend([50 + i * 7, 113], [46 + i * 7 + Math.sin(see.time + i) * 3, 104], [52 + i * 7, 94], 7), 1.2, [1, 1, 1, 0.22], 0.4);
    if (!see.has('tasses')) {
      r.poly([112, 131, 240, 131, 246, 137, 106, 137], ink('#e8e3d5'));
      for (let i = 0; i < 9; i++) r.line(116 + i * 15, 131, 113 + i * 15.6, 137, 1.4, ink('#5f86a8'));
      CUPS.forEach((which, i) => cup(r, 124 + i * 25, 134 - (i % 2), which, 1.25));
    } else {
      // The note behind the cups: a crescent, a round, a star.
      r.rect(176, 100, 24, 31, PAPER);
      r.circle(188, 106.5, 3.4, DARK);
      r.circle(189.8, 105.6, 3, PAPER);
      r.circle(188, 116, 3, DARK);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * 1.2566;
        r.poly([188 + Math.cos(a) * 4, 125.5 + Math.sin(a) * 4, 188 + Math.cos(a + 1.6) * 1.8, 125.5 + Math.sin(a + 1.6) * 1.8, 188 + Math.cos(a - 1.6) * 1.8, 125.5 + Math.sin(a - 1.6) * 1.8], DARK);
      }
    }
    // The fridge.
    r.rect(284, 54, 58, 128, ink('#5a3a2c'), { radius: 7 });
    shadeAcross(r, 287, 57, 52, 122, [[0, ink('#fff1d2')], [0.6, ink('#dcc59b')], [1, ink('#8d7454')]], 12);
    r.rect(287, 96, 52, 2, ink('#8d7454'));
    r.rect(292, 102, 4, 26, STEEL, { radius: 2 });
    r.rect(292, 74, 4, 16, STEEL, { radius: 2 });
    if (!see.has('prendre-aimant')) {
      r.rect(303, 106, 30, 21, ink('#7fb0ce'));
      r.poly([303, 127, 333, 127, 333, 119, 322, 112, 311, 121, 303, 117], ink('#4f7a58'));
      r.rect(312, 100, 13, 10, WOOL, { radius: 2 });
      r.rect(315, 102.6, 7, 2, PAPER);
    }
    geranium(r, 312, 54, 0.9);
    vignette(r, DARK, 0.42);
  },
};

export const pictures: Readonly<Record<string, Picture>> = { salle, buffet };

/** The things and the options, as line drawings. */
export const icons: Readonly<Record<string, string>> = {
  laine: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M5 9c5-1 10 1 13 8M7 6c5 0 9 3 12 7M5 14c3 0 6 2 8 6M18 18l3 3',
  aimant: 'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4',
  'canne-a-cle': 'M4 3c6 0 8 3 8 8M9 11v5a3 3 0 0 0 6 0v-5h-2v5a1 1 0 0 1-2 0v-5zM4 3v3',
  'avis-papier': 'M6 3h12v18l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500L6 21zM9 7h6M9 11h6M9 15h4',
  manivelle: 'M4 6h4v4H4zM8 8h6v9h4M20 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0',
  echarpe: 'M8 3c-3 2-3 6 0 7s8 0 8-3-5-5-8-4M9 10l-3 10h5l1-9M12 11l4 9h-5',
  'cle-voisine': 'M9 3a4 4 0 0 0-1 8l-1 6h10l-1-6a4 4 0 0 0-1-8zM8 17v3M12 17v4M16 17v3M12 5v2',
  'cle-nouee': 'M16 4a3.500 3.500 0 1 0 .1 0M13.500 10L6 17.500M8 15.500l2 2M6 17.500l1.500 1.500M17 11c4 3 3 6 0 7s-4 3-2 4',
  'notre-cle': 'M16 4a4 4 0 1 0 .1 0M13 11L4 20M7 17l2.500 2.500M9.500 14.500L12 17',
  't-tunnel': 'M3 20V13a9 9 0 0 1 18 0v7h-5v-7a4 4 0 0 0-8 0v7z',
  't-arbre': 'M12 21v-7M12 14a5.500 5.500 0 1 0-.1 0M8 21h8M12 17l3-2',
  't-moulin': 'M9 21l1.500-10h3L15 21zM12 10L6 4M12 10l6-6M12 10l-6 5M12 10l6 5',
  't-cascade': 'M3 5h7M7 5v13M11 5v14M15 5v13M15 5h6M4 20c2-2 4-2 6 0s4 2 6 0 3-2 4-1',
  't-pont': 'M2 9h20M4 9v11M20 9v11M8 20v-3a4 4 0 0 1 8 0v3M2 6h20',
  'v-volcan': 'M3 20l6-10h6l6 10zM9 10l2 3 2-2 2 2M11 6c0-2 3-2 2-4',
  'v-ours': 'M6 5a2.500 2.500 0 1 0 0 5M18 5a2.500 2.500 0 1 1 0 5M12 5a7.500 7.500 0 1 0 .1 0M9 11v1M15 11v1M10 15h4l-2 2z',
  'v-palmier': 'M11 21c2-5 2-8 1-12M12 9c-4-3-7-2-9 1M12 9c-2-4-1-6 1-7M12 9c4-3 7-2 9 1M12 9c4 0 5 3 5 6M12 9c-4 0-5 3-5 5',
  'v-phare': 'M9 21l1-12h4l1 12zM10 9V5h4v4M9.500 14h5M4 4l4 2M20 4l-4 2M4 9l4-2M20 9l-4-2',
  'c-tempete': 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 9.500 1A3.500 3.500 0 0 1 17 14M12 11l-3 5h4l-2 5',
  'c-pente': 'M3 19h18L3 8zM14 9a2 2 0 1 0 .1 0',
  'c-souris': 'M4 16c0-5 4-7 8-7s7 3 7 7zM8 9a3 3 0 1 1 3-3M19 16c3 0 3 4-1 4M8 13v.5',
  'c-altitude': 'M12 21V4M6 10l6-6 6 6M5 21h14',
  'c-rails': 'M12 3a6 6 0 1 0 .1 0M12 8v2M3 17h18M6 17v4M12 17v4M18 17v4',
  'r-roue': 'M12 4a8 8 0 1 0 .1 0M12 4v16M4 12h16M6.500 6.500l11 11M17.500 6.500l-11 11',
  'r-carre': 'M5 5h14v14H5zM12 5v4M10 10h4v4h-4z',
  'r-etoile': 'M12 3l2.600 6.200 6.700.500-5.100 4.400 1.600 6.500L12 17.100l-5.800 3.500 1.600-6.500-5.100-4.400 6.700-.500z',
  'r-croix': 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
};
