/** The storeroom, the room of the lamps, what is behind the screen, and the end of the story: loaded while the round goes, and kept offline with the game. */
import type { Color, Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { boat, BRASS, child, curtain, DARK, elephant, icons, letters, PAPER, paper, RED, room, SHADE, SHINE, spotlight, swan, WALL, WIDE, WOOD } from './pictures';

/** `half`: 1 the right half, -1 the left one, 0 both. */
function sun(r: Renderer, x: number, y: number, s: number, color: Color, half = 0) {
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

const [GLASS_RED, GLASS_BLUE] = [ink('#e2574c'), ink('#4f86e0')];

// 1. The storeroom

const TONES = ['#c65b45', '#4c86a8', '#5e9560', '#c99a3a', '#8a64a3'].map((hex) => ink(hex));
const HANG = { x: 78, y: 56, width: 184, height: 72 };
/** On the floor, in no useful order. The rules of the wall give it. */
export const FALLEN = ['toits-bleus', 'montcaillou', 'vaubrume', 'sablefin'] as const;
/** On the wall, once the order is found: the pieces of the curtain, and whether the wheel is square. */
const TOWNS = [['vaubrume', 0, false], ['montcaillou', 1, false], ['sablefin', 2, false], ['pre-long', 2, true], ['toits-bleus', 3, true]] as const;

function poster(r: Renderer, x: number, y: number, tone: Color, pieces: number, square: boolean) {
  r.rect(x + 1, y + 1.5, 31, 48, faded(DARK, 0.4));
  r.rect(x, y, 31, 48, PAPER, { radius: 1 });
  r.rect(x + 2, y + 2, 27, 23, tone);
  r.rect(x + 5, y + 6, 21, 13, RED);
  for (let i = 0; i < pieces; i++) r.rect(x + 7 + i * 6, y + 9 + (i % 2) * 3, 4, 4, SHINE);
  if (square) r.rect(x + 6, y + 18, 6, 6, DARK, { stroke: 1.5 });
  else r.circle(x + 9, y + 21, 3.2, DARK, { stroke: 1.5 });
  r.circle(x + 23, y + 21, 3.2, DARK, { stroke: 1.5 });
  for (let i = 0; i < 3; i++) r.rect(x + 4, y + 30 + i * 5, 23 - i * 4, 1.5, faded(DARK, 0.5));
}

const reserve: Picture = {
  spots: {
    armoire: { x: 272, y: 56, width: 74, height: 78 }, 'sous-armoire': { x: 272, y: 137, width: 74, height: 45 },
    tas: { x: 104, y: 134, width: 132, height: 48 }, etiquette: { x: 14, y: 56, width: 56, height: 52 },
    affiches: HANG, 'derriere-affiche': HANG,
  },
  draw(r, see) {
    room(r, ink('#5f6f58'), 152, 170, 50, 0.55);
    r.line(170, WORLD.top, 170, 18, 1.2, DARK);
    glow(r, 170, 26, 60, SHINE, 0.8);
    r.poly([158, 26, 182, 26, 175, 14, 165, 14], blend(RED, DARK, 0.2));
    oval(r, 170, 27, 8, 4, ink('#fff3cf'));
    // The rail of the posters.
    r.rect(76, 58, 188, 4, BRASS, { radius: 2 });
    if (see.has('affiches')) TOWNS.forEach(([town, pieces, square], i) => {
      if (town !== 'pre-long' || see.has('sous-armoire')) poster(r, 82 + i * 36.5, 66, TONES[i], pieces, square);
    });
    else for (let i = 0; i < 5; i++) {
      r.rect(82 + i * 36.5, 66, 31, 48, faded(PAPER, 0.16), { radius: 1 });
      r.circle(97.5 + i * 36.5, 65, 2.4, BRASS);
    }
    paper(r, 18, 58, 46, 46, 6);
    r.circle(41, 58, 2.2, RED);
    // The posters that fell.
    if (!see.has('affiches')) FALLEN.forEach((town, i) => {
      const [x, y] = [122 + i * 28, 160 + (i % 2) * 9];
      const turn = -0.4 + i * 0.3;
      r.rect(x - 15, y - 8, 32, 18, faded(DARK, 0.35), { rotation: turn });
      r.rect(x - 16, y - 9, 32, 18, PAPER, { rotation: turn });
      r.rect(x - 13, y - 6.5, 26, 8, TONES[TOWNS.findIndex(([name]) => name === town)], { rotation: turn });
    });
    // The wardrobe of masks.
    r.rect(272, 38, 74, 118, blend(WOOD, DARK, 0.62), { radius: 2 });
    r.poly([268, 40, 350, 40, 340, 28, 278, 28], WOOD);
    for (const x of [278, 324]) r.rect(x, 156, 8, 7, DARK);
    if (see.has('armoire')) {
      r.rect(278, 46, 62, 104, ink('#1c1220'));
      for (let i = 0; i < 4; i++) {
        const [x, y] = [293 + (i % 2) * 31, 72 + Math.floor(i / 2) * 42];
        oval(r, x, y, 10, 13, [PAPER, ink('#e2a14b'), ink('#8fb3bd'), ink('#d77f6c')][i]);
        for (const side of [-1, 1]) oval(r, x + side * 4, y - 2, 2.2, 3, DARK);
        strand(r, bend([x - 4, y + 5], [x, y + (i % 2 ? 2 : 10)], [x + 4, y + 5], 5), 1.4, DARK);
      }
      r.poly([272, 42, 254, 34, 254, 168, 272, 154], blend(WOOD, SHINE, 0.08));
    } else {
      for (const x of [277, 311]) {
        shadeAcross(r, x, 44, 31, 107, [[0, blend(WOOD, SHINE, 0.16)], [1, blend(WOOD, DARK, 0.35)]], 8);
        r.rect(x + 5, 52, 21, 38, blend(WOOD, DARK, 0.3), { stroke: 1.4 });
        r.rect(x + 5, 98, 21, 44, blend(WOOD, DARK, 0.3), { stroke: 1.4 });
      }
      r.circle(309, 98, 5, BRASS);
      r.rect(308, 97, 2, 5, DARK);
    }
    if (!see.easy && !see.has('sous-armoire')) r.poly([294, 160, 320, 160, 326, 170, 298, 172], PAPER);
    // A basket of swords, and a drum.
    for (let i = 0; i < 4; i++) r.line(28 + i * 6, 160, 20 + i * 11, 118 + (i % 2) * 6, 2, i % 2 ? BRASS : ink('#9aa3ad'));
    r.poly([16, 146, 58, 146, 52, 178, 22, 178], WOOD);
    for (let i = 0; i < 4; i++) r.line(17 + i, 152 + i * 7, 57 - i, 152 + i * 7, 1.5, faded(DARK, 0.45));
    vignette(r, DARK, 0.45);
  },
};

// 2. The room of the lamps

const WHEEL = { x: 14, y: 114, width: 60, height: 68 };
const ROPES = [96, 116, 140, 166];

/** Not in the easy story, which never needs them. */
function posterAndBox(r: Renderer, see: Seen) {
  // The new poster, with its garlands.
  paper(r, 272, 58, 68, 56, 0, ink('#ffe9b0'));
  for (let i = 0; i < 6; i++) r.poly([275 + i * 10.5, 62, 284 + i * 10.5, 62, 279.5 + i * 10.5, 71], [RED, GLASS_BLUE, BRASS][i % 3]);
  sun(r, 306, 91, 0.55, ink('#e58a2c'));
  // The box with one hand.
  r.rect(272, 130, 70, 50, blend(WOOD, DARK, 0.2), { radius: 3 });
  r.rect(275, 133, 64, 44, blend(RED, DARK, 0.3), { radius: 2 });
  r.circle(307, 155, 19, PAPER);
  for (let i = 0; i < 12; i++) r.circle(307 + Math.cos(i * 0.5236) * 15.5, 155 + Math.sin(i * 0.5236) * 15.5, 1, DARK);
  const hour = see.has('boite') ? 3.665 : 0;
  r.line(307, 155, 307 + Math.sin(hour) * 11, 155 - Math.cos(hour) * 11, 2.2, DARK);
  r.circle(307, 155, 2.4, BRASS);
}

const cabine: Picture = {
  spots: {
    panneau: { x: 14, y: 56, width: 60, height: 52 }, sacs: { x: 80, y: 56, width: 102, height: 74 },
    roue: WHEEL, poulies: WHEEL, 'ombre-poisson': { x: 80, y: 134, width: 102, height: 48 },
    cadran: { x: 188, y: 56, width: 72, height: 72 }, 'affiche-neuve': { x: 266, y: 56, width: 80, height: 62 },
    boite: { x: 266, y: 124, width: 80, height: 58 },
  },
  draw(r, see) {
    room(r, ink('#4f5a72'), 160, 130, 120, 0.4);
    paper(r, 18, 58, 52, 46, 5, ink('#d9c08a'));
    // Four ropes, or three at the easy level, and the bags that each one holds. Then the painted cloth that has come down, with its half of a circle.
    r.rect(82, 28, 100, 7, WOOD);
    if (see.has('poulies')) {
      for (const x of [90, 174]) r.line(x, WORLD.top, x, 48, 1.4, PAPER);
      shadeDown(r, 84, 46, 96, 84, [[0, WALL], [1, ink('#dfb77c')]], 14);
      r.rect(84, 128, 96, 4, WOOD, { radius: 2 });
      sun(r, 132, 88, 1.2, SHADE, -1);
    } else ROPES.slice(0, see.easy ? 3 : 4).forEach((x, i) => {
      r.circle(x, 36, 5, BRASS, { stroke: 2 });
      r.line(x, WORLD.top, x, 62, 1.4, PAPER);
      for (let bag = 0; bag <= i; bag++) {
        const y = 66 + bag * 15;
        oval(r, x, y + 5, 8.5, 7.5, blend(ink('#b58a57'), DARK, 0.12 * (bag % 2)));
        r.rect(x - 3, y - 4, 6, 4, ink('#8a6236'), { radius: 1 });
      }
    });
    // The big wheel, and its crank once it is there.
    r.circle(44, 148, 29, blend(BRASS, DARK, 0.35), { stroke: 6 });
    const turned = see.has('poulies') ? 0.6 : 0;
    for (let i = 0; i < 6; i++) r.line(44, 148, 44 + Math.cos(i * 1.047 + turned) * 26, 148 + Math.sin(i * 1.047 + turned) * 26, 3, blend(BRASS, DARK, 0.2));
    r.circle(44, 148, 8, BRASS);
    if (see.has('roue')) {
      strand(r, [[44, 148], [62, 136], [70, 136]], 4, ink('#aab2bd'));
      r.rect(66, 131, 10, 10, RED, { radius: 2 });
    } else r.rect(41, 145, 6, 6, DARK);
    // Two lamps on a shelf.
    planks(r, 82, 176, 100, 7, WOOD, 1);
    const [red, blue] = [see.has('verre-rouge'), see.has('verre-bleu')];
    spotlight(r, 108, 176, 0.95, 1, red, BRASS, red ? GLASS_RED : SHINE);
    spotlight(r, 158, 176, 0.95, -1, blue, BRASS, blue ? GLASS_BLUE : SHINE);
    // The shutter, or the evening outside with the dial of the wall in front.
    r.rect(188, 52, 72, 78, WOOD, { radius: 2 });
    if (see.has('ombre-poisson')) {
      shadeDown(r, 193, 57, 62, 68, [[0, ink('#f6b36a')], [1, ink('#f7dba0')]], 14);
      r.rect(199, 63, 50, 62, ink('#e8c793'));
      r.circle(224, 84, 19, PAPER);
      r.circle(224, 84, 19, blend(WOOD, DARK, 0.2), { stroke: 1.6 });
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (i / 8);
        r.line(224 + Math.cos(a) * 14, 84 + Math.sin(a) * 14, 224 + Math.cos(a) * 17, 84 + Math.sin(a) * 17, 1.2, DARK);
      }
      r.poly([223, 83, 225, 85, 211, 91], faded(SHADE, 0.8));
      r.poly([222, 84, 226, 84, 224, 72], BRASS);
      r.rect(207, 109, 34, 8, faded(DARK, 0.2));
      glow(r, 224, 90, 90, ink('#ffd08a'), 0.45);
    } else for (let i = 0; i < 9; i++) r.rect(193, 57 + i * 7.6, 62, 6.4, blend(ink('#58705c'), SHINE, 0.05 + 0.08 * grain(i, 3)));
    r.rect(222.5, 52, 3, see.has('ombre-poisson') ? 6 : 78, blend(WOOD, DARK, 0.3));
    if (!see.easy) posterAndBox(r, see);
    vignette(r, DARK, 0.42);
  },
};

// 3. Behind the screen

const BIG = { x: 188, y: 134, width: 158, height: 48 };
/** Wolf, moon, pirate, king: from left to right once they hang, at each level. */
const COSTUMES = ['#4d5663', '#e9e2c8', '#273043', '#7a3f9a'].map((hex) => ink(hex));
const HUNG = [0, 1, 2, 3];
const HUNG_EASY = [3, 0, 1];

const derriere: Picture = {
  spots: {
    phrases: { x: 14, y: 56, width: 60, height: 60 }, loge: { x: 80, y: 56, width: 102, height: 126 },
    'crochet-filoche': { x: 188, y: 56, width: 48, height: 72 }, ecran: { x: 242, y: 56, width: 104, height: 72 },
    'ombre-soleil': BIG, 'dire-oui': BIG,
  },
  draw(r, see) {
    room(r, ink('#6a4a68'), 158, 300, 80, 0.35);
    paper(r, 18, 58, 50, 54, 7);
    // Four hooks, and the costumes: in a heap, or each one at its place.
    r.rect(82, 60, 98, 6, WOOD, { radius: 2 });
    const hung = see.easy ? HUNG_EASY : HUNG;
    hung.forEach((i, at) => {
      const tone = COSTUMES[i];
      const x = (see.easy ? 107 : 95) + at * 24;
      strand(r, bend([x, 64], [x, 76], [x + 5, 70], 5), 1.8, BRASS);
      if (see.has('loge')) {
        r.poly([x - 6, 74, x + 6, 74, x + 11, 126, x - 11, 126], tone);
        r.line(x, 78, x, 124, 0.8, faded(DARK, 0.4));
        if (i === 0) for (const side of [-1, 1]) r.poly([x + side * 6, 75, x + side * 2, 75, x + side * 5, 66], tone);
        if (i === 1) r.circle(x, 98, 5, SHINE);
        if (i === 2) for (let stripe = 0; stripe < 4; stripe++) r.rect(x - 8, 84 + stripe * 10, 16, 3, PAPER);
        if (i === 3) for (let tooth = -1; tooth < 2; tooth++) r.poly([x - 3 + tooth * 5, 74, x + 3 + tooth * 5, 74, x + tooth * 5, 67], BRASS);
      } else oval(r, 131 + (((i * 3) % 4) - 1.5) * 15, 162 + (i % 2) * 6, 24, 11, tone, i % 2 ? 0.25 : -0.2);
    });
    // The hook with one costume only: horns and big eyes.
    r.rect(196, 58, 32, 5, WOOD, { radius: 2 });
    r.poly([204, 72, 220, 72, 230, 124, 194, 124], ink('#3f5c46'));
    for (const side of [-1, 1]) {
      r.poly([212 + side * 8, 74, 212 + side * 3, 72, 212 + side * 11, 63], PAPER);
      r.circle(212 + side * 5, 84, 3.6, SHINE);
      r.circle(212 + side * 5, 84, 1.5, DARK);
    }
    for (let i = 0; i < 4; i++) r.poly([203 + i * 5, 94, 208 + i * 5, 94, 205.5 + i * 5, 100], PAPER);
    // The screen, light through the cloth: what is written there is seen the other way.
    r.rect(240, 42, 270, 92, blend(WOOD, DARK, 0.3));
    shadeDown(r, 245, 47, 260, 82, [[0, ink('#f3d49a')], [0.5, WALL], [1, ink('#e2b878')]], 18);
    glow(r, 296, 88, 70, [1, 1, 0.92, 1], 0.5);
    if (see.has('ombre-soleil')) sun(r, 294, 90, 1.25, SHADE);
    else {
      if (see.has('poulies')) sun(r, 294, 90, 1.25, SHADE, -1);
      if (see.has('ombre-cygne')) letters(r, see.has('poulies') ? 322 : 296, 88, see.has('poulies') ? 0.75 : 1.5, -1, faded(SHADE, 0.8));
    }
    // The big lamp on its wheels.
    oval(r, 240, 182, 34, 4, faded(DARK, 0.5));
    if (see.has('ombre-soleil')) glow(r, 262, 150, 120, SHINE, 0.8);
    spotlight(r, 238, 180, 1.35, 1, see.has('ombre-soleil'), blend(BRASS, RED, 0.25));
    for (const x of [227, 249]) r.circle(x, 181, 3, ink('#9aa3ad'));
    if (see.has('ombre-soleil')) child(r, 322, 182, 0.95, faded(SHADE, 0.85), see.time, true);
    vignette(r, DARK, 0.42);
  },
};

// 4. The end

/** A lit wall between two curtains, for the last pages. */
const stage = (r: Parameters<Picture['draw']>[0], time: number, floor: number) => {
  r.rect(WORLD.left, WORLD.top, WIDE, WORLD.bottom - WORLD.top, DARK);
  shadeDown(r, -20, 20, 400, floor - 20, [[0, ink('#f2c777')], [0.5, blend(WALL, SHINE, 0.4)], [1, ink('#e8ad5f')]], 34);
  glow(r, 180, 96, 190, [1, 0.96, 0.8, 1], 0.65);
  planks(r, WORLD.left, floor, WIDE, WORLD.bottom - floor, WOOD, 6);
  curtain(r, WORLD.left, 148, WORLD.top, floor + 6, RED, time);
  curtain(r, 362, 148, WORLD.top, floor + 6, RED, time + 2);
  r.rect(WORLD.left, 14, WIDE, 9, BRASS, { radius: 4 });
};
const card = (i: number, of: number) => ({ x: 14 + (i * 332) / of + 2, y: 118, width: 332 / of - 4, height: 64 });

const deuxOmbres: Picture = {
  spots: { 'role-rire': card(0, 3), 'role-briller': card(1, 3), 'role-raconter': card(2, 3) },
  draw(r, see) {
    stage(r, see.time, 176);
    child(r, 150, 112, 1.35, faded(SHADE, 0.85), see.time - 0.6);
    child(r, 208, 112, 1.5, SHADE, see.time + 1, true);
    // A red nose, a star and a book.
    const lift = Math.sin(see.time * 1.5) * 1.5;
    r.circle(69, 150 + lift, 17, RED);
    r.circle(63, 144 + lift, 5, [1, 1, 1, 0.5]);
    glow(r, 180, 150, 46, [1, 1, 0.8, 1], 0.8);
    for (let i = 0; i < 5; i++) {
      // 1.2566: a fifth of a turn.
      const a = -Math.PI / 2 + i * 1.2566;
      r.poly([180 + Math.cos(a) * 22, 150 - lift + Math.sin(a) * 22, 180 + Math.cos(a + 0.8) * 10, 150 - lift + Math.sin(a + 0.8) * 10, 180, 150 - lift, 180 + Math.cos(a - 0.8) * 10, 150 - lift + Math.sin(a - 0.8) * 10], ink('#e58a2c'));
    }
    for (const side of [-1, 1]) {
      r.poly([291, 138 + lift, 291 + side * 25, 132 + lift, 291 + side * 25, 162 + lift, 291, 168 + lift], ink('#33557a'));
      r.poly([291, 137 + lift, 291 + side * 22, 131 + lift, 291 + side * 22, 158 + lift, 291, 164 + lift], PAPER);
      for (let i = 0; i < 4; i++) r.line(291 + side * 4, 143 + i * 5 + lift, 291 + side * 18, 139.5 + i * 5 + lift, 1, faded(DARK, 0.5));
    }
    vignette(r, DARK, 0.35);
  },
};

const coulisses: Picture = {
  spots: { 'debut-elephant': card(0, 4), 'debut-bateau': card(1, 4), 'debut-cygne': card(2, 4), 'debut-soleil': card(3, 4) },
  draw(r, see) {
    stage(r, see.time, 190);
    curtain(r, 0, 360, WORLD.top, 100, blend(RED, DARK, 0.15), see.time);
    const hop = (i: number) => Math.max(0, Math.sin(see.time * 2 - i * 1.5)) * 2.5;
    elephant(r, 58, 176 - hop(0), 1.05, SHADE);
    boat(r, 139, 176 - hop(1), 1.05, SHADE);
    swan(r, 220, 176 - hop(2), 1.15, SHADE);
    sun(r, 304, 150 - hop(3), 1, SHADE);
    vignette(r, DARK, 0.35);
  },
};

const pancarte: Picture = {
  spots: { 'ecrit-bravo': card(0, 3), 'ecrit-coucou': card(1, 3), 'ecrit-chut': card(2, 3) },
  draw(r, see) {
    room(r, ink('#7a3f45'), 150, 180, 70, 0.6);
    r.rect(176, 84, 8, 90, blend(WOOD, SHINE, 0.2));
    r.rect(112, 20, 136, 78, WOOD, { radius: 3 });
    r.rect(118, 26, 124, 66, ink('#fff6df'), { radius: 1 });
    // The brush waits in front of the sign.
    const dip = Math.sin(see.time * 1.3) * 2;
    strand(r, [[246, 74 + dip], [222, 60 + dip]], 4, BRASS);
    r.poly([224, 57 + dip, 219, 64 + dip, 208, 53 + dip], RED);
    // Three pots: hands that clap, a hand that waves, and lips with a finger.
    ([ink('#e58a2c'), ink('#3f8f6a'), ink('#4f6fb5')] as const).forEach((tone, i) => {
      const x = 69 + i * 111;
      oval(r, x, 177, 32, 4, faded(DARK, 0.5));
      r.poly([x - 26, 134, x + 26, 134, x + 23, 176, x - 23, 176], blend(PAPER, DARK, 0.12));
      oval(r, x, 134, 26, 6, tone);
      const hand = (at: number, tilt: number) => {
        oval(r, at, 158, 6, 7, tone, tilt);
        for (let f = -1.5; f < 2; f++) r.line(at + f * 3, 155, at + f * 4 + tilt * 14, 144.5, 2.4, tone);
      };
      if (i === 0) for (const side of [-1, 1]) hand(x + side * 8, -side * 0.4);
      else if (i === 1) hand(x, 0.3);
      else {
        oval(r, x, 156, 13, 5.5, tone);
        r.line(x - 12, 156, x + 12, 156, 1, PAPER);
        r.line(x, 146, x, 172, 4.4, blend(tone, DARK, 0.4));
      }
    });
    vignette(r, DARK, 0.42);
  },
};

const spectacle: Picture = {
  draw(r, see) {
    stage(r, see.time, 172);
    const first = see.has('debut-bateau') ? boat : see.has('debut-cygne') ? swan : see.has('debut-elephant') ? elephant : null;
    if (first) first(r, 118 + Math.sin(see.time * 0.5) * 6, 160, 1.5, SHADE);
    else sun(r, 118, 116 - Math.min(20, see.time * 3), 1.5, SHADE);
    child(r, 220, 162, 1.7, SHADE, see.time * 1.5, true);
    child(r, 268, 162, 1.35, faded(SHADE, 0.85), see.time - 0.6);
    // The first row is full.
    for (let i = 0; i < 19; i++) {
      const [x, y] = [-132 + i * 34, 214 - Math.max(0, Math.sin(see.time * 2.4 + i * 1.9)) * 3];
      const tone = blend([ink('#5a3b52'), ink('#3c4c68'), ink('#6b4a35')][i % 3], DARK, 0.35);
      oval(r, x, y + 27, 15, 22, tone);
      r.circle(x, y, 9, blend(tone, [0.9, 0.6, 0.4, 1], 0.25));
      r.circle(x, y - 3, 9.2, tone);
      if (i % 4 === 1) for (const side of [-1, 1]) strand(r, [[x + side * 10, y + 18], [x + side * 14, y - 12]], 4, tone);
    }
    for (let i = 0; i < 26; i++) {
      const fall = (grain(i, 4) * 200 + see.time * (12 + 14 * grain(i, 5))) % 200;
      r.rect(20 + grain(i, 6) * 320, fall - 10, 4, 2.4, [RED, SHINE, ink('#4f86e0'), ink('#3f8f6a')][i % 4], { rotation: see.time + i });
    }
    vignette(r, DARK, 0.35);
  },
};

const HANDLE = 'M12 2v9M8 11h8v3H8zM9 14l-3 7h12l-3-7';
Object.assign(icons, {
  'corde-1': HANDLE,
  'corde-2': HANDLE,
  'corde-3': HANDLE,
  'corde-4': HANDLE,
  cle: 'M6 4h7a4 4 0 0 1-7 5zM8 6h.500M11 6h.500M9.5 10l8 9M15 16l2.5-2M17.5 19l2.5-2',
  pancarte: 'M6 3h12v10H6zM12 13v8',
  parapluie: 'M12 2v2M12 4l3.5 11h-7zM12 15v4a2 2 0 0 0 4 0',
  canne: 'M9 21V8a4 4 0 0 1 8 0v2',
  manivelle: 'M4 6h4v4H4zM8 8h6v9h4M20 17a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0',
  'verre-rouge': 'M12 4a8 8 0 1 0 .1 0M6 9l9-4M5 13l13-6M6 17l13-6M10 19l8-4',
  'verre-bleu': 'M12 4a8 8 0 1 0 .1 0M9 9v.500M14 8v.500M8 14v.500M12 12v.500M16 13v.500M12 17v.500',
  ampoule: 'M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8zM9.5 20h5M10.5 22h3M10 10l2 2 2-2',
  'grand-rond': 'M12 3a9 9 0 1 0 .1 0',
  'petit-rond': 'M12 9a3 3 0 1 0 .1 0',
  vaubrume: 'M4 4h16v11H4zM8 15v5M16 15v5M9 4v11M15 4v11',
  montcaillou: 'M3 19l6-12 4 7 3-5 5 10z',
  sablefin: 'M3 18c3-3 6-3 9 0s6 3 9 0M12 4a4 4 0 1 0 .1 0',
  'pre-long': 'M3 18h18M6 18c0-4-1-6-2-8M11 18c0-5 1-8 2-11M17 18c0-4 1-6 2-7',
  'toits-bleus': 'M3 12l5-6 5 6M5 11v9h6v-9M12 13l4-5 5 5M14 12v8h5v-8',
  roi: 'M4 18V7l4 5 4-7 4 7 4-5v11zM4 21h16',
  lune: 'M15 3a9 9 0 1 0 5 14A8 8 0 0 1 15 3',
  pirate: 'M3 12c5-7 13-7 18 0-5-2-13-2-18 0M12 14a3 3 0 1 0 .1 0M7 21l10-4M7 17l10 4',
  loup: 'M5 4l4 4h6l4-4v9l-7 8-7-8zM9 12h.500M14.5 12h.500M11 17h2',
});

const later: Later = { reserve, cabine, derriere, 'deux-ombres': deuxOmbres, coulisses, 'pancarte-vide': pancarte, spectacle };
export default later;
