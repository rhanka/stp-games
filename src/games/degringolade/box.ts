/** Rear views for the catalogue covers. */
import type { BoxKit, Look } from '../../core/box';
import type { Renderer } from '../../gl/types';
import { LOOKS } from './karts3d';
import { hex } from './solid';
import type { KartId, PilotId } from './state';

const ENAMEL: Look = { color: '#eef4f8', gloss: 0.7 };
const CHROME: Look = { color: '#c3c6c3', metal: true, gloss: 0.75 };
const RUBBER: Look = { color: '#151821', gloss: 0.3 };
const NAVY = '#1f2a48';
const TAIL: Look = { color: '#37e0ff', glow: 1.15 };

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#e7b873', far: '#5bb8ec', eye: [0.2, 1.9, 5.4], at: [0, 0.8, 0] });
  group({ turn: [0, -23, -5] }, () => {
    for (const x of [-0.64, -0.46, 0.46, 0.64]) {
      group({ at: [x, 0.26, 0.78], turn: [0, 0, 90] }, () => {
        turned([0, 0, 0], [[0, -0.07], [0.24, -0.07], [0.26, -0.04], [0.26, 0.04], [0.24, 0.07], [0, 0.07]], RUBBER);
      });
    }
    for (const x of [-0.56, 0.56]) {
      group({ at: [x, 0.16, -0.74], turn: [0, 0, 90] }, () => {
        turned([0, 0, 0], [[0, -0.07], [0.16, -0.07], [0.16, 0.07], [0, 0.07]], RUBBER);
      });
    }
    block([0, 0.56, 0.03], [1.12, 0.84, 1.52], ENAMEL, 0.06);
    block([0, 1, 0.03], [1.16, 0.16, 1.57], ENAMEL, 0.04);
    block([-0.22, 0.99, 0.83], [0.31, 0.09, 0.04], NAVY, 0.02);
    block([0.05, 0.90, 0.83], [0.41, 0.028, 0.04], TAIL, 0.008);
    group({ at: [0.39, 0.99, 0.84], turn: [90, 0, 0] }, () => {
      turned([0, 0, 0], [[0, 0], [0.065, 0], [0.065, 0.035], [0, 0.04]], TAIL);
    });

    group({ at: [0, 0.53, 0.82], turn: [90, 0, 0] }, () => {
      turned([0, 0, 0], [[0.33, 0], [0.42, 0], [0.43, 0.025], [0.41, 0.085], [0.35, 0.085], [0.33, 0.045], [0.33, 0]], CHROME);
      turned([0, 0, 0], [[0, 0], [0.35, 0], [0.35, 0.03], [0, 0.03]], NAVY);
    });
    for (const [x, y, angle, color] of [[-0.14, 0.6, -20, '#f3e9ce'], [0.13, 0.52, 33, '#99dfea'], [-0.06, 0.39, 16, '#cbcfe7']] as const) {
      group({ at: [x, y, 0.87], turn: [0, 0, angle] }, () => block([0, 0, 0], [0.16, 0.08, 0.03], color, 0.02));
    }
    rod([0.46, 0.35, 0.76], [0.58, 0.25, 1.00], 0.072, RUBBER);

    block([0, 1.02, -0.41], [0.45, 0.3, 0.58], NAVY, 0.08);
    ball([0, 1.38, -0.53], [0.48, 0.45, 0.48], ENAMEL);
    block([0, 1.36, -0.28], [0.38, 0.06, 0.03], TAIL, 0.015);
    for (const side of [-1, 1]) {
      cut([side * 0.16, 1.61, -0.53], [[-0.08, -0.09], [0.08, -0.09], [side * 0.06, 0.16]], 0.09, NAVY, 0.015);
    }
  });
}

/** Rear silhouettes for the flat race picture. */
export function drawFlat(r: Renderer, kart: KartId, pilot: PilotId): void {
  const look = LOOKS[pilot];
  const [body, trim, tail, suit, skin] = [look.body, look.trim, look.tail, look.suit, look.skin].map((color) => hex(color));
  const [white, chrome, rubber, wood] = [hex(0xeef4f8), hex(0xc3c6c3), hex(0x151821), hex(0xaa5925)];
  r.clear(hex(0x5bb8ec));
  r.poly([128, 240, 208, 240, 408, 640, -72, 640], hex(0x54565a));
  for (const side of [-1, 1]) r.line(168 + side * 40, 240, 168 + side * 240, 640, 6, side < 0 ? hex(0xffdb62) : hex(0xff4f45));

  const wheel = (x: number, y: number, w: number, h: number) => r.rect(x - w / 2, y, w, h, rubber, { radius: 8 });
  const driver = (y: number) => {
    r.circle(168, y, 26, pilot === 'nox' || pilot === 'vesper' ? body : skin);
    r.rect(143, y - 4, 50, 9, tail, { radius: 4 });
    r.rect(136, y + 23, 64, 45, suit, { radius: 9 });
  };

  switch (kart) {
    case 'frelon':
      for (const side of [-1, 1]) {
        wheel(168 + side * 65, 406, 23, 54);
        r.line(168 + side * 30, 374, 168 + side * 64, 283, 19, body);
        r.circle(168 + side * 65, 279, 14, white);
      }
      driver(327);
      r.poly([112, 416, 136, 365, 200, 365, 224, 416, 191, 463, 145, 463], body);
      r.circle(168, 389, 27, hex(0xf4c430));
      wheel(168, 445, 32, 75);
      break;
    case 'bulldog':
      for (const side of [-1, 1]) wheel(168 + side * 69, 411, 39, 109);
      driver(330);
      r.rect(104, 385, 128, 86, body, { radius: 6 });
      r.rect(126, 346, 9, 55, chrome);
      r.rect(201, 346, 9, 55, chrome);
      r.rect(79, 341, 178, 10, chrome);
      for (const side of [-1, 1]) {
        r.rect(168 + side * 76 - 10, 318, 20, 54, rubber, { radius: 4 });
        r.rect(168 + side * 88 - 6, 325, 12, 40, trim, { radius: 3 });
      }
      r.rect(136, 431, 64, 6, tail, { radius: 3 });
      break;
    case 'lame':
      for (const side of [-1, 1]) for (const out of [0, 1]) wheel(168 + side * (46 + out * 24), 452, 22, 64);
      driver(306);
      r.rect(96, 330, 144, 132, white, { radius: 14 });
      r.circle(168, 398, 50, chrome);
      r.circle(168, 398, 40, rubber);
      r.rect(145, 381, 14, 10, white, { radius: 3 });
      r.rect(177, 385, 14, 10, body, { radius: 3 });
      r.rect(159, 407, 14, 10, trim, { radius: 3 });
      r.rect(122, 340, 42, 14, body, { radius: 4 });
      r.circle(200, 347, 8, tail);
      break;
    case 'comete':
      for (const side of [-1, 1]) {
        wheel(168 + side * 55, 382, 11, 46);
        wheel(168 + side * 63, 435, 35, 85);
        r.line(168 + side * 34, 469, 168 + side * 24, 359, 6, chrome);
      }
      driver(319);
      r.poly([132, 382, 204, 382, 217, 467, 119, 467], body);
      r.circle(168, 422, 46, rubber);
      r.circle(168, 402, 45, body);
      r.rect(120, 411, 96, 6, chrome, { radius: 3 });
      r.rect(153, 351, 30, 9, wood, { radius: 4 });
      r.rect(100, 445, 136, 10, body, { radius: 3 });
      break;
  }
}
