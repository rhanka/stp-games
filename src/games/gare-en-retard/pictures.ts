/** Inside the station, before the turn. Every room leans a little: what hangs says it, nobody else does. `see.has` gives what the player has done. */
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
const LEAN = 0.075;

// 1. Rooms

/** A wall and its wainscot, then the floor in front. */
function room(r: Renderer, wall: Color, wood: Color, rail: number, ground: number, tone: Color) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, rail - WORLD.top, [[0, blend(wall, DARK, 0.75)], [0.45, blend(wall, DARK, 0.3)], [1, wall]], 46);
  for (let x = WORLD.left; x < WORLD.right; x += 13) r.rect(x, WORLD.top, 4, rail - WORLD.top, faded(DARK, 0.07));
  shadeDown(r, WORLD.left, rail, WIDE, ground - rail, [[0, wood], [1, blend(wood, DARK, 0.45)]], 24);
  for (let x = WORLD.left + 2; x < WORLD.right; x += 34) {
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
function lamp(r: Renderer, x: number, y: number, see: Seen, shade: Color, light: Color = LAMP, power = 0.5) {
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

function screws(r: Renderer, ...at: readonly (readonly [number, number])[]) {
  for (const [x, y] of at) {
    r.circle(x, y, 1.7, BRASS);
    r.line(x - 1.1, y - 0.6, x + 1.1, y + 0.6, 0.5, DARK);
  }
}

/** A sheet of paper with lines that nobody reads from here. */
function sheet(r: Renderer, x: number, y: number, width: number, height: number, lines: number, head: Color = ink('#8f3b34')) {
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

/** She checks the tickets. `key`: what hangs from her collar, a key that passes for a bell. */
export function goat(r: Renderer, x: number, y: number, s: number, see: Seen, key: boolean, chews = true) {
  const coat = ink('#d9d2c4');
  const shade = ink('#a39a8c');
  oval(r, x + 2 * s, y, 24 * s, 3 * s, faded(DARK, 0.5));
  for (const [at, tone] of [[-9, shade], [15, shade], [-13, coat], [19, coat]] as const) {
    r.line(x + at * s, y - 20 * s, x + at * s, y - 2 * s, 3.8 * s, tone);
    r.rect(x + at * s - 2.3 * s, y - 3 * s, 4.6 * s, 3 * s, ink('#2d2723'));
  }
  oval(r, x + 3 * s, y - 25 * s, 21 * s, 11.5 * s, coat);
  oval(r, x + 6 * s, y - 20 * s, 17 * s, 6.5 * s, faded(shade, 0.6));
  r.poly([x + 22 * s, y - 33 * s, x + 30 * s, y - 37 * s, x + 25 * s, y - 27 * s], coat);
  r.poly([x - 16 * s, y - 24 * s, x - 5 * s, y - 34 * s, x - 11 * s, y - 52 * s, x - 23 * s, y - 48 * s], coat);
  const [hx, hy] = [x - 19 * s, y - 52 * s];
  for (const side of [-1, 1]) strand(r, bend([hx + side * 2.5 * s + 2 * s, hy - 6 * s], [hx + side * 5 * s + 5 * s, hy - 17 * s], [hx + side * 6 * s + 12 * s, hy - 15 * s], 7), 3.2 * s, ink('#5b4c3e'), 1.2 * s);
  for (const side of [-1, 1]) oval(r, hx + side * 9 * s, hy - 1 * s, 6 * s, 2.3 * s, shade, side * 0.35);
  oval(r, hx, hy, 7 * s, 8 * s, coat);
  const jaw = chews ? Math.sin(see.time * 4) * 1.1 * s : 0;
  oval(r, hx - 1 * s + jaw, hy + 8 * s, 4.7 * s, 5 * s, ink('#efe9dc'));
  for (const side of [-1, 1]) {
    r.circle(hx + side * 4 * s, hy - 1 * s, 1.8 * s, ink('#e6b54a'));
    r.rect(hx + side * 4 * s - 1.3 * s, hy - 1.5 * s, 2.6 * s, 1 * s, DARK);
    r.circle(hx + side * 1.5 * s - 1 * s + jaw, hy + 7 * s, 0.6 * s, ink('#7a5b52'));
  }
  r.poly([hx - 3 * s, hy + 12 * s, hx + 2 * s, hy + 12 * s, hx - 1 * s + jaw, hy + 20 * s], ink('#efe9dc'));
  // The cap
  r.rect(hx - 7.5 * s, hy - 12 * s, 15 * s, 6 * s, ink('#23365f'), { radius: 2 * s });
  r.rect(hx - 9.5 * s, hy - 7 * s, 15 * s, 2.3 * s, DARK, { radius: 1 * s });
  r.circle(hx, hy - 9.4 * s, 1.5 * s, BRASS);
  strand(r, bend([x - 21 * s, y - 40 * s], [x - 14 * s, y - 33 * s], [x - 7 * s, y - 37 * s], 6), 2.6 * s, ink('#7c2f2b'));
  if (!key) return;
  const [bx, by] = [x - 15 * s, y - 34 * s];
  r.poly([bx - 2 * s, by, bx + 2 * s, by, bx + 4.6 * s, by + 8 * s, bx - 4.6 * s, by + 8 * s], BRASS);
  r.poly([bx - 1.4 * s, by, bx, by, bx - 1 * s, by + 8 * s, bx - 3.4 * s, by + 8 * s], SHINE);
  for (const dx of [-3.4, 0, 3.4]) r.rect(bx + dx * s - 0.8 * s, by + 8 * s, 1.6 * s, 2.4 * s, BRASS);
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
      r.rect(176, 104, 26, 17, PAPER);
      for (const [dy, k] of [[4, 0], [8.5, 1], [13, 2]]) r.circle(189, 104 + dy, 1.5 + 0.2 * k, DARK);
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

const GOAT = { x: 146, y: 72, width: 96, height: 110 };

/** The suitcase of the chief, with its stickers: where, and what. Each one lies over the one before, which only the edges tell: neither left to right nor top to bottom does. */
export const STICKERS = [['v-volcan', -12, -6], ['v-ours', 4, -8], ['v-palmier', 17, 3], ['v-phare', -1, 9]] as const;
export function sticker(r: Renderer, which: string, x: number, y: number, s: number) {
  const back = { 'v-volcan': '#d77b4a', 'v-ours': '#6fa1a8', 'v-palmier': '#e8c36a', 'v-phare': '#4c6ea5' }[which]!;
  r.circle(x + 0.6 * s, y + 1 * s, 11 * s, faded(DARK, 0.4));
  r.circle(x, y, 11 * s, ink('#f7efdb'));
  r.circle(x, y, 9.7 * s, ink(back));
  if (which === 'v-volcan') {
    r.poly([x - 7.5 * s, y + 5 * s, x - 2 * s, y - 3 * s, x + 2 * s, y - 3 * s, x + 7.5 * s, y + 5 * s], ink('#4b2a2c'));
    r.poly([x - 2 * s, y - 3 * s, x + 2 * s, y - 3 * s, x + 1 * s, y + 1.5 * s, x - 0.6 * s, y - 0.6 * s], ink('#ffcf5b'));
    r.circle(x + 1 * s, y - 6 * s, 2 * s, ink('#f4e8d8', 0.8));
  } else if (which === 'v-ours') {
    for (const side of [-1, 1]) r.circle(x + side * 4 * s, y - 4 * s, 2.3 * s, ink('#4c352a'));
    oval(r, x, y, 6 * s, 5.6 * s, ink('#6b4a39'));
    oval(r, x, y + 2 * s, 2.8 * s, 2.2 * s, ink('#c9a684'));
    for (const side of [-1, 1]) r.circle(x + side * 2.4 * s, y - 1 * s, 0.8 * s, DARK);
    r.circle(x, y + 1.2 * s, 0.9 * s, DARK);
  } else if (which === 'v-palmier') {
    strand(r, bend([x - 1.5 * s, y + 7 * s], [x + 1 * s, y + 1 * s], [x, y - 3 * s], 6), 1.9 * s, ink('#7b5230'));
    for (const [dx, dy] of [[-7, -1], [-5, -6], [1, -8], [6, -5], [7, 0]]) strand(r, bend([x, y - 3 * s], [x + dx * 0.6 * s, y + (dy - 3.4) * s], [x + dx * s, y + dy * s], 5), 2.1 * s, ink('#2f6d46'), 0.6 * s);
  } else {
    r.poly([x - 3 * s, y + 7 * s, x + 3 * s, y + 7 * s, x + 1.8 * s, y - 3 * s, x - 1.8 * s, y - 3 * s], ink('#fdf6e6'));
    for (const dy of [-0.5, 3.6]) r.rect(x - 2.6 * s, y + dy * s, 5.2 * s, 1.9 * s, WOOL);
    r.rect(x - 1.9 * s, y - 6 * s, 3.8 * s, 3 * s, ink('#ffdf7a'));
    for (const side of [-1, 1]) r.poly([x + side * 2 * s, y - 5 * s, x + side * 8.6 * s, y - 7.4 * s, x + side * 8.6 * s, y - 2.6 * s], ink('#ffe9a0', 0.7));
  }
}
export function suitcase(r: Renderer, x: number, y: number, s: number, open: boolean) {
  oval(r, x, y + 27 * s, 46 * s, 4 * s, faded(DARK, 0.5));
  r.rect(x - 9 * s, y - 30 * s, 18 * s, 9 * s, ink('#4a2c1a'), { radius: 4 * s, stroke: 3 * s });
  r.rect(x - 42 * s, y - 23 * s, 84 * s, 50 * s, ink('#4b2d1b'), { radius: 5 * s });
  shadeDown(r, x - 40 * s, y - 21 * s, 80 * s, 46 * s, [[0, ink('#b0733f')], [0.4, ink('#935a30')], [1, ink('#54301c')]], 14);
  for (const dx of [-37, 31]) r.rect(x + dx * s, y - 23 * s, 6 * s, 50 * s, ink('#5c3820'));
  if (open) {
    r.rect(x - 40 * s, y - 25 * s, 80 * s, 9 * s, DARK, { radius: 2 * s });
    for (let i = 0; i < 9; i++) r.rect(x - 34 * s + i * 7.4 * s, y - 27 * s, 4 * s, 8 * s, i % 2 ? ink('#e9e5da') : ink('#6888b8'));
  }
  for (const [which, dx, dy] of STICKERS) sticker(r, which, x + dx * s, y + dy * s + 2 * s, s * 0.92);
}

const consigne: Picture = {
  spots: {
    casiers: { x: 16, y: 58, width: 124, height: 116 }, 'voir-chevre': GOAT, collier: GOAT,
    'voir-autocollants': { x: 250, y: 84, width: 94, height: 48 }, valise: { x: 250, y: 134, width: 94, height: 48 },
  },
  draw(r, see) {
    room(r, ink('#5f6672'), ink('#5e4532'), 150, 166, ink('#4a4038'));
    // Four aisles of boxes, up to the ceiling.
    for (let aisle = -3; aisle < 7; aisle++) for (let row = 0; row < 8; row++) for (let i = 0; i < 4; i++) {
      const [x, y] = [aisle * 66 + i * 15 - 2, 22 + row * 16.6 - 20];
      const tone = blend(ink('#8b623e'), ink('#4d5665'), 0.25 + 0.45 * grain(aisle * 40 + row * 7 + i, 5));
      r.rect(x, y, 14.2, 15.6, blend(tone, DARK, 0.55));
      r.rect(x + 1.2, y + 1.2, 11.8, 13, tone, { radius: 0.8 });
      r.line(x + 1.2, y + 1.4, x + 13, y + 1.4, 0.6, faded(SHINE, 0.3));
      r.rect(x + 4, y + 4, 6, 3, faded(PAPER, 0.75));
      r.circle(x + 10.6, y + 10.4, 0.9, BRASS);
    }
    for (let aisle = -3; aisle < 7; aisle++) r.rect(aisle * 66 - 8, WORLD.top, 5, 236, ink('#3a2a20'));
    // The three dials.
    r.rect(44, 122, 66, 32, ink('#2a1f1a'), { radius: 3 });
    r.rect(46, 124, 62, 28, BRASS, { radius: 2 });
    for (let i = 0; i < 3; i++) {
      r.circle(57 + i * 20, 138, 8, ink('#4a3318'));
      r.circle(57 + i * 20, 138, 6, PAPER);
      r.line(57 + i * 20, 138, 57 + i * 20 + Math.cos(i * 2 - 1) * 5, 138 + Math.sin(i * 2 - 1) * 5, 1.5, DARK);
    }
    // The ladder leans, the tickets hang aside.
    for (let i = 0; i < 6; i++) {
      r.line(244 + i * 17, 62, 244 + i * 17 + 9 * LEAN * 2, 72, 0.7, PAPER);
      r.rect(241 + i * 17, 72, 8, 6, blend(PAPER, LAMP, 0.3), { radius: 1 });
    }
    r.line(238, 62, 360, 62, 1.6, ink('#2a1f1a'));
    glow(r, 196, 86, 150, LAMP, 0.42);
    planks(r, 246, 170, 104, 10, ink('#7a5232'), 1);
    for (const x of [252, 336]) r.rect(x, 178, 8, 30, ink('#4b3120'));
    if (see.has('casiers')) suitcase(r, 297, 144, 0.98, see.has('valise'));
    else {
      r.rect(262, 140, 30, 30, ink('#5a6a78'), { radius: 3 });
      r.rect(297, 126, 26, 44, ink('#6c4535'), { radius: 5 });
      r.rect(305, 118, 10, 9, ink('#3b2720'), { radius: 3, stroke: 2.4 });
    }
    goat(r, 196, 180, 1.55, see, !see.has('collier'));
    if (!see.has('se-retourner')) {
      r.poly([150, 114, 170, 110, 172, 120, 153, 125], PAPER);
      for (let i = 0; i < 3; i++) r.line(154, 116 + i * 2.6, 168, 113.4 + i * 2.6, 0.6, ink('#6c5f4a'));
    }
    lamp(r, 184, 26, see, ink('#48566a'));
    vignette(r, DARK);
  },
};

const PHONE = { x: 16, y: 56, width: 50, height: 62 };

const guichet: Picture = {
  spots: {
    telephone: PHONE, rappel: PHONE, 'bouton-annonce': { x: 16, y: 122, width: 50, height: 58 },
    'voir-plan': { x: 72, y: 60, width: 56, height: 54 }, tourner: { x: 134, y: 56, width: 52, height: 58 },
    'voir-poinconneuse': { x: 70, y: 118, width: 52, height: 60 }, micro: { x: 126, y: 118, width: 50, height: 60 }, mouchard: { x: 180, y: 118, width: 54, height: 60 },
    escalier: { x: 244, y: 58, width: 98, height: 122 },
  },
  draw(r, see) {
    const lit = see.has('signal');
    room(r, ink('#4a3a30'), ink('#3a2519'), 118, 172, ink('#33231c'));
    planks(r, WORLD.left, WORLD.top, WIDE, 188, ink('#4d3222'), 44, true);
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 188, [[0, faded(DARK, 0.8)], [0.6, faded(DARK, 0.35)], [1, faded(DARK, 0.15)]], 30);
    glow(r, 150, 104, 150, ink('#9fe0a8'), 0.36);
    // The telephone, and its bell when it wants something.
    const rings = !see.has('telephone') || (lit && !see.has('rappel'));
    const shake = rings ? Math.sin(see.time * 38) * (Math.sin(see.time * 2.4) > 0 ? 1 : 0) : 0;
    r.rect(24, 58, 34, 54, ink('#1b1312'), { radius: 4 });
    r.rect(26, 60, 30, 50, ink('#6b3a24'), { radius: 3 });
    for (const x of [34, 48]) r.circle(x + shake * 0.5, 66, 4.6, BRASS);
    r.circle(41, 86, 9.5, BRASS);
    for (let i = 0; i < 10; i++) r.circle(41 + Math.cos(i * 0.6) * 6.8, 86 + Math.sin(i * 0.6) * 6.8, 1.3, DARK);
    r.rect(19 + shake, 72, 6, 32, DARK, { radius: 3 });
    for (const y of [70, 100]) r.rect(17 + shake, y, 10, 7, DARK, { radius: 3 });
    if (rings) for (let i = 0; i < 3; i++) strand(r, bend([60 + i * 4, 58 - i * 2], [65 + i * 5, 66], [60 + i * 4, 74 + i * 2], 6), 1.2, ink('#ffe2a3', 0.75 - i * 0.2));
    // The plan and the lever.
    r.rect(74, 60, 52, 52, ink('#22160f'), { radius: 1 });
    r.rect(77, 63, 46, 46, lit ? ink('#bcd3e6') : ink('#4c5a68'));
    r.circle(100, 86, 15, ink('#31506f', lit ? 0.8 : 0.35), { stroke: 1.4 });
    r.rect(96, 76, 8, 20, ink('#31506f', lit ? 0.9 : 0.35));
    r.line(100, 109, 100, 98, 2, ink('#31506f', lit ? 0.8 : 0.35));
    r.rect(136, 58, 48, 54, ink('#6e4f2a'), { radius: 3 });
    r.rect(139, 61, 42, 48, ink('#10161c'), { radius: 2 });
    const pushed = see.has('tourner') ? -0.7 : 0.7;
    strand(r, bend([146, 72], [160, 62], [174, 72], 8), 2, BRASS);
    r.line(160, 100, 160 + Math.sin(pushed) * 30, 100 - Math.cos(pushed) * 30, 4.4, STEEL);
    r.circle(160 + Math.sin(pushed) * 30, 100 - Math.cos(pushed) * 30, 5, lit ? WOOL : ink('#6a2a2c'));
    r.circle(160, 100, 5, BRASS);
    r.poly([143, 63, 156, 63, 144, 92], [1, 1, 1, 0.12]);
    // The door of the stairs, and three pipes across it.
    r.rect(248, 30, 94, 140, ink('#1b100b'), { radius: 1 });
    if (see.has('escalier')) {
      shadeDown(r, 254, 36, 82, 134, [[0, ink('#3b4c78')], [1, ink('#0c1020')]], 20);
      for (let i = 0; i < 8; i++) {
        r.rect(258 + i * 4, 160 - i * 14, 74 - i * 5, 9, blend(ink('#7d5637'), ink('#34406a'), i / 8));
        r.line(258 + i * 4, 160 - i * 14, 332 - i, 160 - i * 14, 1, faded(SHINE, 0.5 - i * 0.05));
      }
      for (const [x, to] of [[256, 288], [334, 322]]) r.line(x, 142, to, 40, 2.4, BRASS);
    } else {
      planks(r, 254, 36, 82, 134, ink('#6b4327'), 5, true);
      r.rect(278, 46, 34, 9, BRASS, { radius: 1 });
      [[254, 78, 82], [263, 106, 64], [273, 134, 44]].forEach(([x, y, width]) => {
        r.rect(x, y + 3, width, 13, faded(DARK, 0.5), { radius: 6 });
        shadeDown(r, x, y, width, 13, [[0, ink('#ffd7a6')], [0.3, ink('#d98a4e')], [1, ink('#6f3317')]], 7);
        r.rect(x - 1.5, y - 1, 5, 15, ink('#7b3b1d'), { radius: 1 });
        r.rect(x + width - 3.5, y - 1, 5, 15, ink('#7b3b1d'), { radius: 1 });
      });
    }
    // The desk, and what is on it.
    shadeDown(r, WORLD.left, 158, 392, 60, [[0, ink('#6d4327')], [1, ink('#1d110c')]], 20);
    r.rect(WORLD.left, 153, 394, 7, ink('#94613a'), { radius: 1 });
    r.line(WORLD.left, 153.7, 244, 153.7, 1, faded(ink('#d6ffd0'), 0.7));
    r.rect(22, 130, 38, 24, ink('#2a1c17'), { radius: 3 });
    r.circle(41, 141, 9.4, BRASS);
    r.circle(41, 140, 7, ink('#e6563f'));
    oval(r, 39, 137.4, 3.2, 1.7, [1, 1, 1, 0.55]);
    r.poly([80, 153, 112, 153, 108, 146, 84, 146], STEEL);
    r.rect(85, 132, 22, 16, ink('#4f5a69'), { radius: 2 });
    r.line(100, 133, 116, 124, 4, STEEL);
    r.circle(116, 124, 3.4, ink('#2a1c17'));
    for (let i = 0; i < 4; i++) r.circle(89 + i * 4.8, 140, 1.4, DARK);
    for (let i = 0; i < 12; i++) r.circle(78 + grain(i, 3) * 40, 152 - grain(i, 4) * 1.5, 0.9, PAPER);
    r.line(151, 153, 151, 137, 2.6, STEEL);
    oval(r, 151, 153, 11, 2.4, ink('#2d343f'));
    if (lit) {
      oval(r, 151, 131, 7.4, 9, ink('#c3ccd8'));
      for (let i = 0; i < 5; i++) r.line(145, 126 + i * 2.6, 157, 126 + i * 2.6, 0.6, DARK);
      r.circle(158, 149, 2, ink('#ff6a4d'));
      glow(r, 158, 149, 12, ink('#ff6a4d'), 0.7);
    } else r.poly([140, 151, 162, 151, 158, 126, 152, 121, 144, 125], ink('#7b7263'));
    r.rect(186, 130, 40, 24, ink('#3c2a1f'), { radius: 3 });
    r.rect(191, 135, 30, 11, lit ? ink('#ffdf9b') : ink('#1a1412'));
    if (lit) strand(r, bend([214, 148], [232, 150], [226, 164]).concat(bend([226, 164], [218, 176], [232, 184])), 6, PAPER);
    // The lamp of the desk.
    const green = ink('#2f8f5c');
    r.line(128, 153, 128, 122, 2.2, BRASS);
    r.poly([110, 124, 146, 126, 139, 113, 117, 112], green);
    r.poly([110, 124, 122, 124.6, 124, 112.4, 117, 112], blend(green, ink('#d6ffd0'), 0.5));
    r.poly([112, 124.2, 144, 126, 170, 153, 86, 153], ink('#d9ffcf', 0.13));
    glow(r, 128, 128, 46, ink('#d9ffb8'), 0.5);
    vignette(r, DARK, 0.62);
  },
};

const BLIND = { x: 206, y: 56, width: 138, height: 124 };

/** What each chief had behind him: from left to right, as they hang. */
export const VIEWS = ['noir', 'arbre', 'cascade', 'moulin'] as const;
export function portrait(r: Renderer, x: number, y: number, s: number, who: number, view: (typeof VIEWS)[number]) {
  r.rect(x - 13 * s, y - 16 * s, 26 * s, 32 * s, ink('#3b2616'), { radius: s });
  r.rect(x - 11.6 * s, y - 14.6 * s, 23.2 * s, 29.2 * s, BRASS);
  r.rect(x - 10 * s, y - 13 * s, 20 * s, 26 * s, ink('#7d6a56'));
  // The same window, another view.
  r.rect(x - 8 * s, y - 11 * s, 16 * s, 12 * s, view === 'noir' ? DARK : ink('#b9cbd6'));
  if (view === 'cascade') for (const dx of [-3.5, -1.2, 1]) r.line(x + dx * s, y - 11 * s, x + (dx + 0.6) * s, y - 1 * s, 1.7 * s, ink('#f7fcff'));
  if (view !== 'noir') r.rect(x - 8 * s, y - 2.4 * s, 16 * s, 3.4 * s, ink('#5f7f5d'));
  if (view === 'arbre') {
    r.line(x - 4 * s, y - 2 * s, x - 4 * s, y - 6 * s, 1.1 * s, ink('#4a3223'));
    r.circle(x - 4 * s, y - 7.4 * s, 2.7 * s, ink('#3f6b45'));
  }
  if (view === 'moulin') {
    r.poly([x - 6.4 * s, y - 2 * s, x - 2.4 * s, y - 2 * s, x - 3.2 * s, y - 7 * s, x - 5.6 * s, y - 7 * s], ink('#8d5b3e'));
    for (const a of [0.6, 2.17]) r.line(x - 4.4 * s - Math.cos(a) * 4 * s, y - 7 * s - Math.sin(a) * 4 * s, x - 4.4 * s + Math.cos(a) * 4 * s, y - 7 * s + Math.sin(a) * 4 * s, 0.9 * s, ink('#f3ead6'));
  }
  strand(r, [[x + 5 * s, y - 11 * s], [x + 6.4 * s, y - 7 * s], [x + 5.2 * s, y - 4 * s]], 0.4 * s, [1, 1, 1, 0.8]); // the same crack
  r.poly([x - 8.6 * s, y - 11.6 * s, x - 5.4 * s, y - 11.6 * s, x - 7 * s, y + 1 * s, x - 8.6 * s, y + 2 * s], ink('#8f3f3f'));
  const coat = ink('#243559');
  r.poly([x - 9 * s, y + 13 * s, x - 6 * s, y + 5 * s, x + 6 * s, y + 5 * s, x + 9 * s, y + 13 * s], coat);
  const [skin, hair] = [['#d9a67f', '#3a2a22'], ['#8d5b3f', '#1c1718'], ['#edc5a2', '#c9b9a5'], ['#c98f67', '#7a3a22']][who];
  oval(r, x, y + 0.6 * s, 4 * s, 4.8 * s, ink(skin));
  if (who === 1 || who === 2) for (const side of [-1, 1]) oval(r, x + side * 4 * s, y + 1.6 * s, 1.6 * s, 4 * s, ink(hair));
  else oval(r, x, y + 3.2 * s, who ? 2.8 * s : 3.4 * s, who ? 1 * s : 2 * s, ink(hair));
  r.rect(x - 5 * s, y - 6.4 * s, 10 * s, 3.4 * s, coat, { radius: s });
  r.rect(x - 5.4 * s, y - 3.6 * s, 10.8 * s, 1.1 * s, DARK);
  for (const side of [-1, 1]) {
    if (view === 'moulin') r.line(x + (side * 1.6 - 0.8) * s, y, x + (side * 1.6 + 0.8) * s, y, 0.5 * s, DARK); // eyes shut
    else r.circle(x + side * 1.6 * s, y, 0.55 * s, DARK);
  }
}

const grenier: Picture = {
  spots: {
    'voir-portraits': { x: 14, y: 56, width: 122, height: 52 }, noms: { x: 14, y: 110, width: 122, height: 44 },
    'lire-carnet': { x: 140, y: 112, width: 60, height: 62 }, volets: BLIND, 'lire-reglement': BLIND,
  },
  draw(r, see) {
    const open = see.has('volets');
    room(r, ink('#33416b'), ink('#2a355a'), 156, 170, ink('#3a3548'));
    planks(r, WORLD.left, WORLD.top, WIDE, 240, ink('#39456b'), 40, true);
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 240, [[0, faded(DARK, 0.75)], [0.5, faded(DARK, 0.3)], [1, faded(DARK, 0.1)]], 34);
    // The roof.
    for (const [x, to] of [[-10, 74], [370, 286]]) r.poly([x, 150, to, -70, x < 0 ? -150 : 510, -70, x < 0 ? -150 : 510, 150], faded(DARK, 0.38));
    r.line(-14, 160, 78, -70, 5, ink('#1d2543'));
    r.line(374, 160, 282, -70, 5, ink('#1d2543'));
    // The portraits.
    r.rect(12, 56, 126, 56, ink('#1a1f38'));
    planks(r, 14, 57, 122, 54, ink('#6d4c36'), 3);
    VIEWS.forEach((view, i) => portrait(r, 30 + i * 30, 84, 1.02, i, view));
    r.rect(12, 116, 126, 34, ink('#24284a'), { radius: 1 });
    planks(r, 14, 118, 122, 30, ink('#5c412f'), 2);
    for (let i = 0; i < 4; i++) {
      const [x, y] = see.has('noms') ? [18 + i * 30, 122] : [18 + i * 30, 132 + (i % 2) * 3];
      r.rect(x, y, 24, 10, blend(BRASS, DARK, 0.4), { radius: 1.5 });
      r.rect(x + 0.7, y, 22.6, 8.6, BRASS, { radius: 1.5 });
      r.rect(x + 5, y + 3.4, 13, 1.6, ink('#51381a'));
      screws(r, [x + 2.6, y + 4], [x + 20.8, y + 4]);
    }
    // The iron blind, or the night.
    r.rect(202, 38, 146, 126, ink('#141a33'), { radius: 2 });
    if (open) {
      stars(r, 208, 44, 134, 114, see, 31, 60);
      glow(r, 300, 74, 46, MOON, 0.7);
      r.circle(300, 74, 13, ink('#f2f6ff'));
      r.circle(296, 71, 3, ink('#ccd8f0'));
      for (let i = 0; i < 12; i++) oval(r, 214 + grain(i, 51) * 122, 152 + grain(i, 52) * 5, 15 + 14 * grain(i, 53), 5, ink('#c3d3f6', 0.55));
      r.rect(272.5, 44, 4, 114, ink('#1c2547'));
      r.rect(208, 44, 134, 9, ink('#5a6788'));
      for (let i = 0; i < 6; i++) r.rect(216 + i * 20, 47, 14, 1.4, PAPER);
      r.poly([208, 170, 342, 170, 300, 262, 88, 262], ink('#b9cdff', 0.16));
      glow(r, 250, 130, 150, MOON, 0.24);
    } else {
      for (let i = 0; i < 12; i++) {
        shadeDown(r, 208, 44 + i * 9.5, 134, 9.6, [[0, ink('#8390b0')], [0.4, ink('#55617f')], [1, ink('#262e49')]], 5);
        r.line(208, 44 + i * 9.5, 342, 44 + i * 9.5, 0.6, ink('#c6d2f0', 0.5));
      }
      if (see.has('noms')) {
        r.rect(262, 96, 28, 28, ink('#39435f'), { radius: 3 });
        r.rect(269, 103, 14, 14, DARK);
        screws(r, [265, 99], [287, 99], [265, 121], [287, 121]);
      }
      r.line(208, 158.6, 342, 158.6, 1.2, ink('#dfe9ff', 0.6 + 0.25 * Math.sin(see.time * 1.3)));
      glow(r, 275, 159, 46, MOON, 0.3);
    }
    // The bed, with its edges, and the table.
    r.rect(-90, 158, 120, 20, ink('#4d6494'), { radius: 4 });
    r.rect(-90, 172, 128, 16, ink('#5a3f31'), { radius: 2 });
    r.rect(30, 150, 7, 42, ink('#6d4c36'), { radius: 1.5 });
    planks(r, 142, 152, 58, 6, ink('#8a6244'), 1);
    for (const x of [146, 191]) r.rect(x, 158, 5, 30, ink('#4d3527'));
    r.poly([152, 151, 174, 151, 177, 143, 155, 143], ink('#8c3b36'));
    r.poly([155, 149, 173, 149, 175, 144.6, 157, 144.6], PAPER);
    r.circle(188, 142, 8, ink('#8a94a8'));
    r.circle(188, 142, 6.3, PAPER);
    r.line(188, 142, 188, 137.6, 1, DARK);
    r.line(188, 142, 185, 143.4, 1, DARK);
    for (const side of [-1, 1]) r.circle(188 + side * 5, 133.6, 2.7, BRASS);
    screws(r, [182, 151], [194, 151]);
    glow(r, 160, 118, 62, open ? MOON : LAMP, open ? 0.14 : 0.34);
    if (!open) {
      r.poly([157, 143, 167, 143, 164, 126, 160, 126], ink('#efe5cf'));
      oval(r, 162, 121 + Math.sin(see.time * 7) * 0.4, 2, 4.4, ink('#ffd87a'));
    }
    vignette(r, DARK, 0.6);
  },
};

export const pictures: Readonly<Record<string, Picture>> = { salle, buffet, consigne, guichet, grenier };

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
