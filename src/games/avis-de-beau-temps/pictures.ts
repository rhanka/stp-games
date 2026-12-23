/** The first rooms of the cannery: later.ts has the others. `see.air` is the weather that the player has opened in the whole house. */
import type { Color, Renderer } from '../../gl/types';
import { bend, blend, faded, glow, grain, ink, oval, planks, ridge, shadeAcross, shadeDown, strand, vignette, water, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';

export const WIDE = WORLD.right - WORLD.left;
export const NIGHT = ink('#07101f');
export const PAPER = ink('#f1e6cc');
export const BRASS = ink('#d79a48');
export const SHINE = ink('#ffe3a6');
export const FROST = ink('#d9f2ff');
const LAMP = ink('#ffc56e');
const RED = ink('#d8402f');
const TILE = ink('#2f7f83');

// 1. The house

/** Tiles up to the rail, plaster above, and a floor of red squares. */
export function room(r: Renderer, plaster: Color, rail: number, ground: number) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, rail - WORLD.top, [[0, blend(plaster, NIGHT, 0.8)], [0.5, blend(plaster, NIGHT, 0.35)], [1, plaster]], 46);
  const rows = Math.ceil((ground - rail) / 11);
  for (let row = 0; row < rows; row++) for (let i = 0; i < 48; i++) {
    const [x, y] = [WORLD.left + i * 14 + (row % 2) * 7 - 7, rail + row * 11];
    r.rect(x, y, 13.3, 10.3, blend(TILE, grain(i + row * 50, 3) > 0.5 ? NIGHT : SHINE, 0.08 + 0.2 * grain(i + row * 50, 5)), { radius: 0.8 });
    r.rect(x + 1, y + 0.8, 11, 1, [1, 1, 1, 0.13]);
  }
  r.rect(WORLD.left, rail - 4, WIDE, 5, blend(TILE, SHINE, 0.5), { radius: 1 });
  shadeDown(r, WORLD.left, ground, WIDE, WORLD.bottom - ground, [[0, ink('#4d241f')], [0.3, ink('#8b4634')], [1, ink('#2a1418')]], 40);
  for (let i = -16; i < 17; i++) r.line(180 + i * 26, ground, 180 + i * 62, WORLD.bottom, 0.8, faded(NIGHT, 0.45));
  for (const [y, width] of [[ground + 9, 0.7], [ground + 23, 0.9], [ground + 44, 1.1], [ground + 76, 1.3]]) r.line(WORLD.left, y, WORLD.right, y, width, faded(NIGHT, 0.45));
  r.rect(WORLD.left, ground - 5, WIDE, 5, blend(TILE, NIGHT, 0.6));
}

/** A lamp of the workshop, in enamel. The wind of the house moves it. */
export function lamp(r: Renderer, x: number, y: number, see: Seen, power = 0.5) {
  const sway = Math.sin(see.time * (see.air === 'vent' ? 3 : 0.8)) * (see.air === 'vent' ? 9 : 1.2);
  r.line(x, WORLD.top, x + sway, y - 12, 1.2, NIGHT);
  glow(r, x + sway, y + 6, 200, LAMP, power);
  r.poly([x + sway - 4, y - 13, x + sway + 4, y - 13, x + sway + 19, y + 3, x + sway - 19, y + 3], ink('#1f5f5a'));
  r.poly([x + sway - 4, y - 13, x + sway - 1, y - 13, x + sway - 9, y + 3, x + sway - 19, y + 3], ink('#5fb0a2'));
  oval(r, x + sway, y + 3.4, 10, 4.2, ink('#fff4d3'));
}

const rest = (see: Seen, speed: number, wide = 1) => Math.sin(see.time * speed) * (see.air === 'vent' ? 5 : 0.5) * wide;

/** The open weather, over the room. Drawn last, under the dark of the corners. */
export function weather(r: Renderer, see: Seen) {
  const { air, time } = see;
  if (air === 'brume') for (let i = 0; i < 9; i++) for (let part = 0; part < 7; part++) {
    oval(r, WORLD.left + ((part * 112 + i * 53 + time * (4 + i)) % 780) - 40, 62 + i * 18, 74, 13 + 5 * grain(i + part, 4), [0.86, 0.92, 0.95, 0.055 + 0.018 * i]);
  }
  if (air === 'vent') for (let i = 0; i < 22; i++) {
    const [x, y] = [WORLD.left + ((grain(i, 2) * 700 + time * (130 + 90 * grain(i, 6))) % 720) - 40, 40 + grain(i, 3) * 160];
    strand(r, bend([x, y], [x + 26, y - 7 + 14 * grain(i, 8)], [x + 52, y], 8), 0.4, [0.93, 0.98, 1, 0.34], 1.4);
    if (i % 3 === 0) r.poly([x + 58, y, x + 63, y - 2, x + 66, y + 2, x + 60, y + 3], PAPER);
  }
  if (air === 'gel') {
    r.rect(WORLD.left, WORLD.top, WIDE, WORLD.bottom - WORLD.top, [0.62, 0.86, 1, 0.13]);
    r.rect(WORLD.left, 40, WIDE, 7, faded(FROST, 0.8), { radius: 3 }); // what they hang from
    for (let i = 0; i < 40; i++) {
      const x = WORLD.left + i * 17;
      r.poly([x, 46, x + 7, 46, x + 3.5, 54 + 17 * grain(i, 7)], faded(FROST, 0.62));
    }
    for (let i = 0; i < 34; i++) {
      const [x, y, s] = [grain(i, 3) * 360, 58 + grain(i, 4) * 170, 1.2 + 2 * grain(i, 5)];
      for (const a of [0, 1.05, 2.1]) r.line(x - Math.cos(a) * s, y - Math.sin(a) * s, x + Math.cos(a) * s, y + Math.sin(a) * s, 0.5, faded(FROST, 0.75));
    }
  }
  if (air === 'averse') for (let i = 0; i < 120; i++) {
    const [x, y] = [WORLD.left + grain(i, 3) * WIDE, -30 + ((grain(i, 4) * 260 + time * 210) % 270)];
    r.line(x, y, x - 1.6, y + 8 + 5 * grain(i, 5), 0.7, [0.72, 0.89, 1, 0.5]);
    if (i % 3 === 0) oval(r, x, 172 + grain(i, 9) * 64, 5 * ((time * 1.3 + grain(i, 6)) % 1), 1.6 * ((time * 1.3 + grain(i, 6)) % 1), [0.8, 0.93, 1, 0.26]);
  }
  if (air === 'soleil') {
    glow(r, 190, 10, 330, ink('#ffdc6b'), 0.75);
    for (let i = 0; i < 7; i++) {
      const a = 0.5 + i * 0.36 + Math.sin(time * 0.2) * 0.04;
      r.poly([190, -10, 190 + Math.cos(a) * 420, Math.sin(a) * 420, 190 + Math.cos(a + 0.13) * 420, Math.sin(a + 0.13) * 420], [1, 0.9, 0.5, 0.1]);
    }
  }
}

// 2. The jars

export const JARS = ['brume', 'averse', 'gel', 'vent', 'soleil'] as const;
type Jar = (typeof JARS)[number];
const LIGHT: Readonly<Record<Jar, string>> = { brume: '#c3ced6', averse: '#4b93d6', gel: '#9fe3f5', vent: '#8bd3a6', soleil: '#ffc736' };

/** A jar and who lives in it: `x`, the middle of its foot at `y`. Before they have their names, all have the same colour, and only their manners tell them apart. */
export function jar(r: Renderer, x: number, y: number, s: number, which: Jar, see: Seen, isNamed: boolean) {
  const { time } = see;
  const tone = ink(isNamed ? LIGHT[which] : '#a9b9b4');
  const tilt = which === 'vent' ? Math.sin(time * 2.1) * 0.16 + 0.06 : 0;
  /** From the foot, up the jar that leans. */
  const at = (dx: number, up: number): [number, number] => [x + (dx * Math.cos(tilt) + up * Math.sin(tilt)) * s, y - (up * Math.cos(tilt) - dx * Math.sin(tilt)) * s];
  const shape = (color: Color, ...points: readonly [number, number][]) => r.poly(points.flatMap(([dx, up]) => at(dx, up)), color);
  const spot = (dx: number, up: number, size: number, color: Color) => r.circle(...at(dx, up), size * s, color);
  oval(r, x, y + 0.6 * s, 17 * s, 3 * s, faded(NIGHT, 0.55));
  glow(r, ...at(0, 20), 38 * s, tone, isNamed ? 0.5 : 0.26);
  shape(faded(blend(tone, NIGHT, 0.55), 0.92), [-14, 1], [14, 1], [16, 5], [16, 33], [12, 39], [-12, 39], [-16, 33], [-16, 5]);
  // What turns in it, and its face.
  for (let i = 0; i < 9; i++) {
    const a = time * (which === 'vent' ? 1.9 : 0.35) + i * 2.4;
    spot(Math.cos(a) * (3 + (i % 4) * 2), 17 + Math.sin(a * 0.8) * 9, 4.6 + (i % 3) * 1.3, faded(tone, 0.34));
  }
  const isAsleep = which === 'brume' || (which === 'soleil' && !isNamed);
  const blink = isAsleep || (time + x) % 4.4 < 0.14;
  for (const side of [-1, 1]) {
    if (blink) strand(r, [at(side * 5 - 2.4, 23), at(side * 5, 21.7), at(side * 5 + 2.4, 23)], 1 * s, NIGHT);
    else {
      spot(side * 5, 23, 2.9, [1, 1, 1, 0.95]);
      spot(side * 5 + 0.6, 22.6, 1.5, NIGHT);
    }
    spot(side * 9, 17.6, 1.9, ink('#f58a7c', 0.5));
  }
  if (which === 'brume') spot(0, 15.5, 1.5 + 0.8 * Math.sin(time * 1.6), NIGHT);
  else if (which === 'averse') strand(r, [at(-3.6, 15), at(-1.8, 16.4), at(0, 15), at(1.8, 16.4), at(3.6, 15)], 1 * s, NIGHT); // it holds back
  else strand(r, [at(-3.4, 17.2), at(0, 15), at(3.4, 17.2)], 1 * s, NIGHT);
  // The glass and the lid.
  shape([1, 1, 1, 0.3], [-13, 6], [-10.6, 6], [-10.6, 33], [-13, 32]);
  shape([1, 1, 1, 0.16], [9, 9], [12.6, 9], [12.6, 31], [9, 33]);
  shape(blend(BRASS, NIGHT, 0.35), [-12.5, 38], [12.5, 38], [12.5, 45], [-12.5, 45]);
  shape(BRASS, [-12.5, 41.6], [12.5, 41.6], [12.5, 45], [-12.5, 45]);
  if (which === 'brume') for (let i = 0; i < 3; i++) {
    const rise = (time * 0.32 + i / 3) % 1;
    const [zx, zy, z] = [x + (9 + rise * 9) * s, y - (45 + rise * 17) * s, (2 + 2.4 * rise) * s];
    strand(r, [[zx - z, zy - z], [zx + z, zy - z], [zx - z, zy + z], [zx + z, zy + z]], 1.1 * s, [1, 1, 1, 0.95 - rise * 0.6]);
  }
  if (which === 'averse') for (let i = 0; i < 7; i++) {
    const fall = (time * 0.16 + grain(i, 4)) % 1;
    const [dx, up] = [-13 + i * 4.3, 35 - fall * 30];
    r.poly([...at(dx, up + 3.4), ...at(dx + 1.5, up), ...at(dx - 1.5, up)], ink('#bfe6ff'));
    spot(dx, up - 0.4, 1.6, ink('#bfe6ff'));
  }
  if (which === 'gel') {
    shape(FROST, [-13.5, 40], [13.5, 40], [13, 46.5], [5, 48], [-4, 46.8], [-13, 47]);
    for (let i = 0; i < 7; i++) shape(FROST, [-13 + i * 4, 41], [-9.6 + i * 4, 41], [-11.3 + i * 4, 37 - 6 * grain(i, 2)]);
  }
  if (which === 'soleil' && !see.has('prendre-soleil')) {
    const cloth = ink('#efe7d8');
    shape(cloth, [-17.5, 2], [17.5, 2], [17.5, 12], [9, 14.6], [0, 12.6], [-9, 14.6], [-17.5, 12]);
    shape(cloth, [-15, 29], [15, 29], [16, 41], [9, 47], [0, 50], [-9, 47], [-16, 41]);
    for (const up of [5, 9, 33, 37]) r.line(...at(-15.5, up), ...at(15.5, up), 1.3 * s, ink('#c9483f'));
    shape(cloth, [-3, 48], [-12, 56], [-6, 58], [0, 50], [6, 58], [12, 56], [3, 48]);
  }
}

// 3. The scenes

/** A fishing boat with its lamp. */
function boat(r: Renderer, x: number, y: number, s: number) {
  r.poly([x - 15 * s, y - 5 * s, x + 16 * s, y - 6.5 * s, x + 10 * s, y + 1.5 * s, x - 10 * s, y + 1.5 * s], ink('#8d3d35'));
  r.line(x - 15 * s, y - 5 * s, x + 16 * s, y - 6.5 * s, 1.6 * s, PAPER);
  r.rect(x - 8 * s, y - 13 * s, 10 * s, 8 * s, ink('#38636b'), { radius: 1 });
  r.line(x + 5 * s, y - 6 * s, x + 5 * s, y - 24 * s, 1 * s, ink('#c9a184'));
  glow(r, x + 5 * s, y - 24 * s, 17 * s, LAMP, 0.7);
  r.circle(x + 5 * s, y - 24 * s, 1.7 * s, SHINE);
}

const DOOR = { x: 152, y: 110, width: 60, height: 60 };

/** The cannery on its cape, seen from the path. One window is lit, and the glass room has a cold. */
const nuit: Picture = {
  spots: { 'courir-voir': DOOR },
  draw(r, see) {
    const { time } = see;
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 250, [[0, ink('#050b1d')], [0.5, ink('#173057')], [1, ink('#4f6f94')]], 70);
    for (let i = 0; i < 90; i++) r.circle(WORLD.left + grain(i, 3) * WIDE, WORLD.top + grain(i, 5) * 190, 0.35 + 0.75 * grain(i, 7), [1, 1, 0.92, 0.45 + 0.35 * Math.sin(time * 1.3 + i * 2)]);
    glow(r, 338, 40, 90, ink('#dfeaff'), 0.4);
    r.circle(338, 40, 13, ink('#f4f1dc'));
    for (const [dx, dy, size] of [[-4, -3, 3], [4, 3, 2.2], [3, -6, 1.5]]) r.circle(338 + dx, 40 + dy, size, ink('#dcd9c4'));
    water(r, 158, [[0, ink('#456a8d')], [0.3, ink('#1f3f63')], [1, ink('#0a1830')]], ink('#bcd6ec'), time, [{ x: 34, color: LAMP, width: 5, strength: 0.5 }, { x: -18, color: LAMP, width: 4, strength: 0.4 }, { x: 6, color: ink('#f4f1dc'), width: 15, strength: 0.3 }]);
    // The village, far away, and its garlands.
    ridge(r, 160, 16, 2.4, ink('#152b47'), 162);
    for (const [x, y, s] of [[34, 169, 1], [-18, 163, 0.7], [-74, 176, 1.3]]) boat(r, x, y + Math.sin(time * 1.1 + x) * 0.8, s);
    for (let i = 0; i < 11; i++) {
      const [x, y] = [322 + i * 9, 140 + 6 * Math.sin(i * 1.05) ** 2];
      if (i < 10) {
        r.rect(x, y - 1, 7, 24, ink('#22395a'));
        r.poly([x - 1, y - 1, x + 3.5, y - 6 - 3 * grain(i, 2), x + 8, y - 1], ink('#2d4a6e'));
        if (grain(i, 8) > 0.4) r.rect(x + 2, y + 4, 2.4, 3, LAMP);
      }
      r.circle(x, y, 1, [LAMP, RED, ink('#8bd3a6')][i % 3]);
    }
    // The cape.
    r.poly([60, 166, 96, 158, 330, 156, 420, 168, 520, 180, 520, 320, -40, 320, 22, 196], ink('#1b3233'));
    for (let i = 0; i < 90; i++) {
      const y = 176 + 120 * grain(i, 21) ** 1.4;
      oval(r, WORLD.left + 120 + grain(i, 22) * 540, y, 14 + (y - 170) * 0.3, 2 + (y - 170) * 0.05, ink(grain(i, 23) > 0.5 ? '#27474a' : '#132628', 0.55));
    }
    // The path: slabs that grow as they come near, with the light of the door on them.
    r.poly([152, 170, 212, 170, 224, 200, 272, 320, 80, 320, 134, 200], ink('#3c4240'));
    for (let row = 0, y = 176; y < 300; row++) {
      const high = 5 + row * 2.2;
      const half = 30 + (y - 170) * 0.46;
      for (let i = 0; i < 4; i++) {
        const [x, wide] = [180 + (i - 2) * half * 0.5 + (row % 2) * 3, half * 0.5 - 2.4];
        r.rect(x, y, wide, high - 1.6, blend(ink('#8b8268'), NIGHT, 0.12 + 0.3 * grain(i + row * 4, 5) + row * 0.035), { radius: 2 });
        r.line(x + 2, y + 0.8, x + wide - 2, y + 0.8, 0.7, faded(SHINE, 0.3));
      }
      y += high;
    }
    glow(r, 182, 184, 46, LAMP, 0.35);
    // The shore: stones, a landing stage, crates, and reeds.
    for (let i = 0; i < 26; i++) oval(r, 58 - i * 4 + 5 * grain(i, 3), 170 + i * 5.6, 5 + i * 0.36, 3 + i * 0.2, blend(ink('#5d7276'), NIGHT, 0.5 * grain(i, 4)));
    for (const x of [20, 40, 60]) r.rect(x, 177, 3, 17, ink('#2d211c'));
    planks(r, 10, 174, 66, 5, ink('#7b5a3e'), 1);
    for (const [x, y, s] of [[70, 156, 15], [82, 160, 11]]) {
      planks(r, x, y, s, s, ink('#8c6239'), 3);
      r.rect(x, y, s, s, ink('#4c3020'), { stroke: 1.2 });
    }
    r.line(14, 176, 14, 160, 2, ink('#2d211c'));
    glow(r, 14, 158, 20, LAMP, 0.6);
    r.circle(14, 158, 2.4, SHINE);
    for (let i = 0; i < 44; i++) {
      const [x, y] = [i % 2 ? 28 + grain(i, 31) * 72 : 268 + grain(i, 31) * 180, 206 + grain(i, 32) * 44];
      const long = 26 + 26 * grain(i, 33);
      const top = [x + 5 + 2.5 * Math.sin(time * 0.9 + i), y - long] as const;
      strand(r, bend([x, y], [x, y - long * 0.6], top, 5), 1.5, ink(i % 3 ? '#3b6a5c' : '#5f8a63'), 0.5);
      if (i % 3 === 0) oval(r, top[0], top[1], 1.7, 5, ink('#8a5a3a'), 0.1);
    }
    // A fence, a net that dries, and floats.
    for (let i = 0; i < 6; i++) r.rect(322 + i * 24, 164 + i * 1.6, 3.4, 22, ink('#5b4335'));
    strand(r, [[322, 170], [460, 179]], 2, ink('#7b5a3e'));
    for (let i = 0; i < 12; i++) {
      strand(r, bend([324 + i * 6, 170 + i * 0.4], [327 + i * 6, 184], [322 + i * 6, 192]), 0.6, ink('#a9bfb4', 0.6));
      if (i % 3 === 0) r.circle(326 + i * 6, 171 + i * 0.4, 2.6, i % 2 ? RED : ink('#e0a52f'));
    }
    for (let i = 0; i < 60; i++) {
      const [x, y] = [WORLD.left + 130 + grain(i, 11) * 520, 178 + grain(i, 12) * 100];
      if (x < 100 || x > 256) strand(r, bend([x, y], [x + 1, y - 5], [x + 4 + 1.5 * Math.sin(time + i), y - 9 - 6 * grain(i, 13)], 4), 0.9, ink('#41685a'), 0.3);
    }
    // The factory: brick, roofs like a saw, the chimney and its stopped smoke.
    r.rect(292, 34, 14, 82, ink('#6d3a35'));
    for (let i = 0; i < 9; i++) r.rect(292, 38 + i * 9, 14, 1, faded(NIGHT, 0.4));
    r.rect(289, 30, 20, 6, ink('#8d4c40'), { radius: 1 });
    shadeAcross(r, 88, 100, 226, 70, [[0, ink('#8a4b40')], [0.5, ink('#6d3a38')], [1, ink('#3c2531')]], 40);
    for (let row = 0; row < 9; row++) for (let i = 0; i < 19; i++) if (grain(i + row * 20, 6) > 0.55) r.rect(90 + i * 11.8, 103 + row * 7.4, 9, 2.6, faded(ink('#c67f63'), 0.25));
    for (let i = 0; i < 3; i++) {
      const x = 214 + i * 34;
      r.poly([x, 101, x, 76, x + 34, 101], ink('#27313f'));
      r.poly([x + 1.5, 99, x + 1.5, 81, x + 9, 86.4, x + 9, 99], ink('#5b7f94', 0.65));
    }
    // The glass room on the roof, grey inside: somebody holds a sneeze.
    const sneeze = Math.max(0, Math.sin(time * 0.9)) ** 12;
    r.poly([104, 101, 104, 78, 146, 58, 188, 78, 188, 101], ink('#3f7c84', 0.62));
    glow(r, 146, 86, 52, ink('#b9d7dd'), 0.34 + 0.4 * sneeze);
    for (const [dx, dy, size] of [[-17, 3, 9], [-6, -5, 11], [8, -4, 11], [19, 3, 8], [0, 2, 11]]) r.circle(146 + dx * (1 + 0.12 * sneeze), 86 + dy, size * (1 + 0.14 * sneeze), ink('#aebcc8'));
    for (const side of [-1, 1]) strand(r, [[146 + side * 6 - 2.2, 84], [146 + side * 6, 85.4], [146 + side * 6 + 2.2, 84]], 1.1, NIGHT);
    r.circle(146, 91, 1.6 + 2.6 * sneeze, NIGHT);
    for (const x of [104, 125, 146, 167, 188]) r.line(x, 101, x, 78 - 20 * (1 - Math.abs(x - 146) / 42), 1.3, ink('#d6e6de'));
    strand(r, [[102, 79], [146, 57.6], [190, 79]], 2.2, ink('#d6e6de'));
    r.line(102, 101, 316, 101, 3, ink('#c9a184'));
    // The launcher, in copper, and a weathercock.
    r.poly([250, 78, 262, 78, 260, 68, 252, 68], ink('#5d3a22'));
    r.line(256, 70, 272, 48, 8, BRASS);
    r.line(254.6, 68.4, 270.6, 46.4, 2, SHINE);
    oval(r, 273, 46.6, 6, 3, ink('#5d3a22'), 0.65);
    const turn = Math.cos(time * 0.5);
    r.line(228, 92, 228, 60, 1.2, NIGHT);
    r.poly([228 - 8 * turn, 60, 228 + 7 * turn, 55, 228 + 7 * turn, 64], BRASS);
    // The sign, the lit window, and the door.
    r.rect(118, 105, 128, 15, ink('#17363c'), { radius: 2 });
    r.rect(118, 105, 128, 15, BRASS, { radius: 2, stroke: 1 });
    for (let i = 0; i < 4; i++) oval(r, 133 + i * 9, 112.5, 3.8, 1.7, ink('#c8d6da'));
    r.line(172, 112.5, 178, 112.5, 1.4, SHINE);
    JARS.forEach((which, i) => r.rect(186 + i * 10, 108.4, 6, 8, ink(LIGHT[which]), { radius: 1.6 }));
    for (const x of [100, 270]) {
      const isLit = x === 270;
      if (isLit) glow(r, x + 13, 141, 62, LAMP, 0.65);
      r.rect(x, 128, 26, 27, ink('#d9c6a4'), { radius: 1 });
      r.rect(x + 2.5, 130.5, 21, 22, isLit ? ink('#ffd888') : ink('#152238'));
      r.rect(x + 12, 130, 2, 23, ink('#d9c6a4'));
      r.rect(x + 2, 140, 22, 1.8, ink('#d9c6a4'));
    }
    glow(r, 182, 128, 40, LAMP, 0.35);
    r.rect(162, 125, 40, 45, ink('#17363c'), { radius: 3 });
    planks(r, 165, 128, 34, 42, ink('#2c8080'), 5, true);
    r.circle(194, 151, 2, SHINE);
    r.circle(182, 139, 5, ink('#ffd888'));
    r.poly([152, 170, 212, 170, 217, 176, 147, 176], ink('#a08d72'));
    vignette(r, NIGHT, 0.45);
  },
};

/** From above the letter that stands out: the name lies on the wall there. */
const LETTERS = { x: 74, y: 99, width: 52, height: 75 };

/** The hall: the night rules, the letter box, the board of the alarm, and the door of the maps. */
const entree: Picture = {
  spots: { 'lire-consigne': { x: 16, y: 58, width: 50, height: 64 }, 'lire-faire-part': LETTERS, 'chauffer-faire-part': LETTERS, 'porte-cartes': { x: 268, y: 56, width: 76, height: 124 } },
  draw(r, see) {
    const { time } = see;
    const isCalm = see.has('sortir-orage');
    const beat = isCalm ? 0 : 0.5 + 0.5 * Math.sin(time * 5);
    room(r, ink('#d9b27c'), 112, 172);
    // The night rules.
    r.rect(18, 58, 46, 60, ink('#6b4229'), { radius: 1.5 });
    r.rect(21, 61, 40, 54, PAPER);
    r.rect(25, 65, 32, 6, ink('#2f7f83'), { radius: 1 });
    for (let i = 0; i < 5; i++) {
      r.circle(27, 78 + i * 7, 1.5, RED);
      r.rect(31, 77 + i * 7, 25 - 9 * grain(i, 4), 1.7, ink('#6f6a60'));
    }
    // The letter box, and what comes out of it.
    r.rect(80, 116, 40, 42, ink('#8e2a24'), { radius: 4 });
    shadeAcross(r, 82, 118, 36, 38, [[0, ink('#ef6a4c')], [0.6, RED], [1, ink('#9d2b25')]], 9);
    r.rect(87, 125, 26, 4, NIGHT, { radius: 1.5 });
    if (!see.has('lire-faire-part')) {
      r.poly([91, 127, 112, 127, 115, 112, 94, 112], PAPER);
      r.circle(103.6, 119, 2.5, ink('#e9728b'));
    }
    r.rect(92, 138, 16, 11, ink('#ffd888'), { radius: 1 });
    r.rect(96, 158, 8, 16, ink('#4a2b27'));
    // The board of the alarm.
    glow(r, 163, 78, 84, isCalm ? ink('#8bd3a6') : RED, 0.14 + 0.36 * beat);
    r.rect(122, 56, 82, 44, ink('#1b2430'), { radius: 4 });
    r.rect(122, 56, 82, 44, BRASS, { radius: 4, stroke: 2 });
    for (let i = 0; i < 5; i++) {
      r.rect(130 + i * 14, 63, 9, 13, ink('#31424d'), { radius: 2 });
      r.rect(131.6 + i * 14, 60.8, 5.8, 2.6, BRASS, { radius: 0.8 });
      if (i === 2) r.rect(130 + i * 14, 63, 9, 13, isCalm ? ink('#8bd3a6') : blend(ink('#4d1d1c'), ink('#ff6a50'), beat), { radius: 2 });
    }
    for (let i = 0; i < 2; i++) r.rect(130, 82 + i * 6, 64 - i * 22, 2.2, blend(ink('#5b3a2a'), LAMP, 0.45 + 0.55 * beat), { radius: 1 });
    // The lamp of the alarm: its glass, with the bulb inside, on a base that is screwed to the board.
    const glass = isCalm ? ink('#5a7f69') : blend(ink('#7c231d'), ink('#ff7a5d'), beat);
    r.rect(157, 40, 12, 15, glass, { radius: 6 });
    r.rect(161, 45, 4, 9, blend(glass, SHINE, 0.25 + 0.5 * beat), { radius: 2 });
    r.line(159.4, 45.5, 159.4, 50, 1, blend(glass, SHINE, 0.5));
    r.rect(153, 53, 20, 4, ink('#6b4229'), { radius: 1 });
    r.rect(155, 51, 16, 2.4, BRASS, { radius: 1 });
    // The hooks, the coats and the boots.
    planks(r, 206, 104, 56, 7, ink('#8c5a34'), 1);
    ([['#e0a52f', 216], ['#355f8f', 234], ['#7c4a68', 252]] as const).forEach(([coat, x], i) => {
      const cloth = ink(coat);
      const sway = rest(see, 2.3 + i * 0.4);
      r.line(x, 106, x, 112, 2.4, BRASS);
      r.poly([x - 4, 111, x + 4, 111, x + 9 + sway, 152, x - 9 + sway, 152], cloth);
      r.poly([x + 0.6, 111, x + 4, 111, x + 9 + sway, 152, x + 1.4 + sway, 152], blend(cloth, NIGHT, 0.32));
      strand(r, [[x - 4, 114], [x - 9 + sway * 0.8, 128], [x - 10 + sway * 2, 141]], 4, blend(cloth, SHINE, 0.13));
      strand(r, [[x + 4, 114], [x + 8.6 + sway * 0.8, 128], [x + 9.4 + sway * 2, 141]], 4, blend(cloth, NIGHT, 0.2));
      for (let button = 0; button < 3; button++) r.circle(x - 1.6 + sway * button * 0.2, 121 + button * 9, 0.9, SHINE);
      for (const side of [-1, 1]) {
        r.rect(x + side * 4 - 3, 163, 6, 13, blend(cloth, NIGHT, 0.45), { radius: 1.6 });
        oval(r, x + side * 4 + side, 176, 4.6, 2.4, blend(cloth, NIGHT, 0.55));
      }
    });
    // The door of the maps: three dials under a bee.
    const isOpen = see.has('porte-cartes');
    r.rect(270, 50, 74, 126, ink('#5d3a22'), { radius: 3 });
    if (isOpen) {
      shadeDown(r, 275, 55, 64, 121, [[0, ink('#ffd888')], [1, ink('#a8683a')]], 24);
      for (let i = 0; i < 3; i++) r.rect(281 + i * 19, 66 + 7 * (i % 2), 15, 22, PAPER);
      r.poly([339, 55, 339, 176, 325, 184, 325, 47], ink('#2a6467'));
    } else {
      planks(r, 275, 55, 64, 121, ink('#2f7377'), 4, true);
      for (const y of [64, 160]) r.rect(275, y, 64, 5, BRASS);
      r.circle(307, 92, 14, PAPER);
      r.circle(307, 92, 14, BRASS, { stroke: 2 });
      for (const side of [-1, 1]) oval(r, 307 + side * 5, 87.6, 5, 2.9, ink('#a9d9e8', 0.9), side * -0.5);
      oval(r, 307, 93.5, 4, 6.4, ink('#f0b02f'));
      for (const dy of [-2, 1.4, 4.6]) r.line(303.6, 93.5 + dy, 310.4, 93.5 + dy, 1.4, NIGHT);
      r.circle(307, 86.4, 2.6, NIGHT);
      for (let i = 0; i < 3; i++) {
        r.circle(289 + i * 18, 124, 8.4, blend(BRASS, NIGHT, 0.5));
        r.circle(289 + i * 18, 124, 6.8, BRASS);
        for (let notch = 0; notch < 6; notch++) r.circle(289 + i * 18 + Math.cos(notch * 1.047) * 5.2, 124 + Math.sin(notch * 1.047) * 5.2, 0.7, NIGHT);
        r.line(289 + i * 18, 124, 289 + i * 18, 119.4, 1.5, NIGHT);
      }
      r.circle(332, 144, 3, SHINE);
    }
    lamp(r, 236, 26, see);
    weather(r, see);
    vignette(r, NIGHT, 0.5);
  },
};

const NAMES = { x: 16, y: 122, width: 240, height: 54 };
const JAR_AT = (i: number) => 40 + i * 48;

const bocaux: Picture = {
  spots: {
    'prendre-averse': { x: 66, y: 60, width: 46, height: 60 }, 'prendre-gel': { x: 114, y: 60, width: 46, height: 60 }, 'prendre-soleil': { x: 210, y: 60, width: 46, height: 60 },
    'voir-bocaux': NAMES, bocaux: NAMES, 'porte-froide': { x: 266, y: 58, width: 78, height: 118 },
  },
  draw(r, see) {
    const { time } = see;
    const isNamed = see.has('bocaux');
    room(r, ink('#7d8f7c'), 120, 176);
    // The shelf: five places, and the plate of each name.
    r.rect(8, 40, 256, 142, ink('#3d2618'), { radius: 3 });
    planks(r, 13, 46, 246, 74, ink('#6f4629'), 5);
    shadeDown(r, 13, 46, 246, 74, [[0, faded(NIGHT, 0.6)], [0.4, faded(NIGHT, 0.1)], [1, faded(NIGHT, 0)]], 16);
    r.rect(5, 119, 262, 7, ink('#a86d3e'), { radius: 1 });
    r.line(5, 119.6, 267, 119.6, 1.1, faded(SHINE, 0.8));
    planks(r, 13, 126, 246, 50, ink('#59361f'), 3);
    r.rect(3, 176, 266, 8, ink('#8c5a34'), { radius: 1 });
    JARS.forEach((which, i) => {
      const x = JAR_AT(i);
      r.rect(x - 19, 136, 38, 22, BRASS, { radius: 2 });
      r.rect(x - 17, 138, 34, 18, isNamed ? PAPER : ink('#2b1c14'), { radius: 1 });
      for (const side of [-1, 1]) r.circle(x + side * 15, 147, 1, ink('#5d3a22'));
      if (!isNamed) {
        strand(r, bend([x - 3, 144], [x + 1, 139], [x + 3, 144], 6), 1.4, faded(SHINE, 0.75));
        r.line(x + 3, 144, x, 148, 1.4, faded(SHINE, 0.75));
        r.circle(x, 151.6, 0.9, faded(SHINE, 0.75));
      } else {
        r.circle(x - 8, 147, 4.2, ink(LIGHT[which]));
        for (let line = 0; line < 2; line++) r.rect(x - 1, 143.4 + line * 4.6, 13 - line * 4, 1.8, ink('#6f6a60'));
      }
      // Fog and wind go with the player at once, the others when they are taken down.
      if (isNamed && (which === 'brume' || which === 'vent' || see.has(`prendre-${which}`))) oval(r, x, 118.6, 15, 1.6, faded(NIGHT, 0.45));
      else jar(r, x, 118, 1.22, which, see, isNamed);
    });
    // The door of the cold room.
    const isOpen = see.has('porte-froide');
    glow(r, 306, 118, 84, FROST, 0.34);
    r.circle(306, 118, 42, ink('#4e6470'));
    r.circle(306, 118, 38, ink('#9fb6bf'));
    r.circle(306, 118, 33, isOpen ? ink('#dff5ff') : ink('#c3d9e0'));
    if (isOpen) {
      for (let i = 0; i < 5; i++) r.poly([286 + i * 10, 88 + 3 * Math.abs(i - 2), 292 + i * 10, 88 + 3 * Math.abs(i - 2), 289 + i * 10, 101 + 7 * grain(i, 4)], [1, 1, 1, 0.9]);
      oval(r, 306, 142, 24, 5, ink('#a9d3e4'));
    } else {
      for (let i = 0; i < 26; i++) {
        const [a, far] = [grain(i, 3) * 6.28, 15 + 17 * grain(i, 4)];
        r.line(306 + Math.cos(a) * far, 118 + Math.sin(a) * far, 306 + Math.cos(a + 0.16) * 32, 118 + Math.sin(a + 0.16) * 32, 0.7, [1, 1, 1, 0.65]);
      }
      // As on a die.
      for (const [dx, dy] of [[-13, -13], [13, -13], [0, 0], [-13, 13], [13, 13]]) {
        r.circle(306 + dx, 118 + dy, 5, ink('#5f7682'));
        r.circle(306 + dx - 0.6, 118 + dy - 0.8, 3.8, isNamed ? blend(FROST, SHINE, 0.5 + 0.5 * Math.sin(time * 2)) : ink('#a6bdc7'));
        r.line(303.4 + dx, 118 + dy, 308.4 + dx, 118 + dy, 1, ink('#5f7682'));
      }
    }
    for (let i = 0; i < 6; i++) r.circle(306 + Math.cos(i * 1.047 + 0.5) * 40, 118 + Math.sin(i * 1.047 + 0.5) * 40, 1.7, ink('#dbe7ea'));
    lamp(r, 132, 20, see, 0.42);
    weather(r, see);
    vignette(r, NIGHT, 0.5);
  },
};

/** The five, near enough to hear them. */
const closer: Picture = {
  draw(r, see) {
    planks(r, WORLD.left, WORLD.top, WIDE, 236, ink('#6f4629'), 9);
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 236, [[0, faded(NIGHT, 0.75)], [0.6, faded(NIGHT, 0.15)], [1, faded(NIGHT, 0.05)]], 40);
    glow(r, 180, 90, 210, LAMP, 0.3);
    r.rect(WORLD.left, 160, WIDE, 14, ink('#a86d3e'));
    r.line(WORLD.left, 160.8, WORLD.right, 160.8, 1.4, faded(SHINE, 0.8));
    shadeDown(r, WORLD.left, 174, WIDE, WORLD.bottom - 174, [[0, ink('#24140d')], [1, NIGHT]], 20);
    JARS.forEach((which, i) => jar(r, 44 + i * 68, 160, 1.72, which, see, see.has('bocaux')));
    vignette(r, NIGHT, 0.45);
  },
};

export const pictures: Readonly<Record<string, Picture>> = { nuit, entree, bocaux, 'cinq-bocaux': closer };

/** The weathers, as line drawings. later.ts brings the things of the bag. */
export const icons: Record<string, string> = {
  brume: 'M4 8h11M18 8h2M4 12h3M10 12h10M6 16h12', vent: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6', gel: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500',
  averse: 'M7 14a4 4 0 1 1 1-7.900A5 5 0 0 1 17.500 8 3 3 0 0 1 17 14zM8 17l-1 3M12.500 17l-1 3M17 17l-1 3', soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
};
