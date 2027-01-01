/** Over the race: the place and the gadget. The page says the lap, once. Nothing else, in the corners, on nothing: the road is what one looks at. */
import { tied } from '../../core/words';
import { withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Color, Renderer } from '../../gl/types';
import type { Area } from '../../gl3d/types';
import type { Button, Wheel } from './controls';
import { LOOKS } from './karts3d';
import { isReady } from './powers';
import { STAGES } from './show';
import { type GadgetId, type Kart, type KartId, type PilotId, stageOf } from './state';
import { hex } from './solid';
import type { Texts } from './texts';

export const WHITE = hex(0xffffff);
const INK = hex(0x0b0a1e);
/** Under a button: dark enough for white letters on sand, on foam and on water. */
const DISC = withAlpha(INK, 0.62);
export const CORAL = hex(0xff4f45);

/** Letters with a dark edge all around and their shade under them: they read on anything. */
function edged(r: Renderer, text: string, x: number, y: number, size: number, color: Color, how: { align?: 'left' | 'center' | 'right'; weight?: 'title' | 'label' }): void {
  for (const [dx, dy] of [[0.045, 0.06], [-0.04, 0], [0.02, -0.04]]) r.text(text, x + size * dx, y + size * dy, size, withAlpha(INK, 0.75), how);
  r.text(text, x, y, size, color, how);
}
/** Never under 12 CSS pixels. */
export function say(r: Renderer, text: string, x: number, y: number, wanted: number, color: Color, align: 'left' | 'center' | 'right' = 'center'): void {
  const size = readable(r, wanted);
  edged(r, text, x, y, size, color, { align, weight: 'title' });
}

/** Where the buttons are, on this screen: under the right thumb or under the left one, above what the page keeps. */
export function placeButtons(r: Renderer, free: Area, wheel: Wheel, left: boolean): void {
  const { pixels = 1 } = r;
  wheel.fit(pixels, Math.min(free.width, free.height) * pixels);
  const { buttons } = wheel;
  const bottom = free.y + free.height;
  const { use, slide } = buttons;
  use.r = readable(r, 60, 52) / 2;
  slide.r = readable(r, 84, 72) / 2;
  // On a very low screen the buttons grow: both stay whole, one above the other.
  const edge = Math.max(50, slide.r + 2);
  slide.x = use.x = left ? free.x + edge : free.x + free.width - edge;
  slide.y = bottom - edge;
  use.y = slide.y - slide.r - use.r - 10;
  // Those that steer are under the other thumb, side by side.
  const { left: one, right: other } = buttons;
  if (!one || !other) return;
  one.r = other.r = slide.r;
  one.y = other.y = slide.y;
  one.x = left ? free.x + free.width - 3 * slide.r - 12 : free.x + edge;
  other.x = one.x + 2 * slide.r + 8;
}

/** What the buttons leave of this area, on their other side. */
export function besideButtons({ x, y, width, height }: Area, { slide }: Wheel['buttons'], left: boolean): Area {
  const edge = left ? slide.x + slide.r + 6 : slide.x - slide.r - 6;
  return left ? { x: edge, y, width: x + width - edge, height } : { x, y, width: edge - x, height };
}

export function drawRace(r: Renderer, texts: Texts, { x: left, y: top }: { readonly x: number; readonly y: number }, kart: Kart, count: number): void {
  const rank = Math.min(count, kart.rank + 1);
  const size = 46;
  const color = rank === 1 ? hex(0xffe14a) : WHITE;
  say(r, `${rank}`, left, top + size * 0.5, size, color, 'left');
  const wide = r.measureText(`${rank}`, size, { weight: 'title' });
  say(r, texts.ordinal(rank), left + wide + 2, top + 13, 17, color, 'left');
}

export function drawSocks(r: Renderer, corner: { x: number; y: number }, unique: number, age: number): void {
  const x = corner.x, y = corner.y + 48;
  const pairs = unique >> 1;
  r.rect(x, y, 50, 36, DISC, { radius: 7 });
  for (let i = 0; i < 2; i++) {
    const left = x + 9 + 17 * i;
    const fill = pairs === 3 || age < 0.35 || (!i && unique % 2) ? WHITE : hex(0x777887);
    r.rect(left + 5, y + 5, 8, 19, fill, { radius: 2 });
    r.rect(left, y + 16, 13, 8, fill, { radius: 2 });
  }
  for (let i = 0; i < 3; i++) {
    r.rect(x + 10 + i * 12, y + 28, 6, i < pairs ? 4 : 1, WHITE);
  }
}

/** A small mark on the road under the thumb, hardly there, that takes the colour of the slide. Nothing without a thumb. */
export function drawThumb(r: Renderer, { ring, travel }: Wheel, kart: Kart): void {
  if (!ring) return;
  const stage = kart.slide !== 0 ? stageOf(kart.charge) : -1;
  const color = stage < 0 ? WHITE : STAGES[stage];
  const { x, y, pull } = ring;
  r.line(x - travel, y, x + travel, y, 3, withAlpha(INK, 0.25));
  r.line(x, y, x + pull * travel, y, 3, withAlpha(color, 0.6));
  r.circle(x + pull * travel, y, stage < 0 ? 9 : 11 + stage * 2, withAlpha(color, stage < 0 ? 0.35 : 0.7));
}

/** Drawn with a few shapes, in one line of light, as all the signs of the town. */
function drawIcon(r: Renderer, id: GadgetId, x: number, y: number, k: number): void {
  const line = (x0: number, y0: number, x1: number, y1: number, color = WHITE, wide = 2.6) => r.line(x + x0 * k, y + y0 * k, x + x1 * k, y + y1 * k, wide * k, color);
  if (id === 'pneu') {
    r.circle(x, y, 13 * k, WHITE, { stroke: 5 * k });
    r.circle(x, y, 4 * k, CORAL);
  } else if (id === 'matelas') {
    r.rect(x - 14 * k, y - 6 * k, 28 * k, 12 * k, WHITE, { radius: 4 * k });
    for (const at of [-7, 0, 7]) line(at, -6, at, 6, CORAL, 2.4);
  } else if (id === 'mousse') {
    for (const [dx, dy, radius] of [[-7, 4, 7], [6, 5, 8], [0, -6, 7]]) r.circle(x + dx * k, y + dy * k, radius * k, WHITE, { stroke: 2.6 * k });
  } else if (id === 'parapluie') {
    r.poly([x - 14 * k, y, x + 14 * k, y, x, y - 13 * k], WHITE);
    line(0, 0, 0, 13);
    line(0, 13, 5, 13);
  } else if (id === 'gant') {
    r.circle(x + 5 * k, y - 2 * k, 9 * k, CORAL);
    for (let i = 0; i < 3; i++) line(-14 + i * 5, i % 2 ? 6 : -4, -9 + i * 5, i % 2 ? -4 : 6);
  } else if (id === 'canette') {
    r.rect(x - 7 * k, y - 13 * k, 14 * k, 26 * k, WHITE, { radius: 3 * k });
    r.rect(x - 7 * k, y - 4 * k, 14 * k, 9 * k, CORAL);
  } else {
    r.rect(x - 14 * k, y - 10 * k, 28 * k, 20 * k, WHITE, { radius: 2 * k });
    for (const at of [-7, 0, 7]) r.rect(x + (at - 2) * k, y - 10 * k, 4 * k, 12 * k, INK);
  }
}

const RIM = { stroke: 2 };
/** The corners of the two arrows, written again at each picture. */
const POINTS = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
function drawArrow(r: Renderer, { x, y, r: radius }: Button, side: number, points: number[]): void {
  r.circle(x, y, radius, DISC);
  r.circle(x, y, radius, WHITE, RIM);
  points[0] = x + side * 14;
  points[2] = points[4] = x - side * 9;
  points[1] = y;
  points[3] = y - 15;
  points[5] = y + 15;
  r.poly(points, WHITE);
}

export function drawButtons(r: Renderer, texts: Texts, { buttons, shown }: Wheel, kart: Kart): void {
  const { use, slide, left, right } = buttons;
  const round = ({ x, y, r: radius }: Button, color: Color) => {
    r.circle(x, y, radius, DISC);
    r.circle(x, y, radius, color, { stroke: 2 });
  };
  if (left && right) {
    drawArrow(r, left, -1, POINTS[0]);
    drawArrow(r, right, 1, POINTS[1]);
  }
  if (kart.gadget) {
    round(use, CORAL);
    drawIcon(r, kart.gadget, use.x, use.y, 1.15);
    say(r, texts.gadgets[kart.gadget], use.x, use.y - use.r - 10, 14, WHITE);
    if (kart.count > 1) say(r, `${kart.count}`, use.x + 22, use.y - 20, 17, WHITE);
  } else if (isReady(kart)) {
    // Six rays in the colour of the pilot.
    const color = hex(LOOKS[kart.pilot].tail);
    round(use, color);
    for (let i = 0; i < 6; i++) {
      const [cos, sin] = [Math.cos((i * Math.PI) / 3 + 0.5), Math.sin((i * Math.PI) / 3 + 0.5)];
      r.line(use.x + cos * 6, use.y + sin * 6, use.x + cos * 17, use.y + sin * 17, 4, color);
    }
  } else if (kart.opening > 0) {
    round(use, withAlpha(WHITE, 0.4));
    for (let i = 0; i < 3; i++) r.circle(use.x + (i - 1) * 13, use.y, Math.floor(kart.opening * 6) % 3 === i ? 5 : 3, WHITE);
  }
  if (!shown.slide) return; // the button of the slide is for thumbs
  const stage = kart.slide !== 0 ? stageOf(kart.charge) : 0;
  round(slide, withAlpha(stage ? STAGES[stage] : WHITE, stage ? 0.9 : 0.28));
  edged(r, texts.slide, slide.x, slide.y, readable(r, 13), WHITE, { weight: 'label' });
}

export function drawCount(r: Renderer, texts: Texts, free: Area, time: number, sprint = false): void {
  const [x, y] = [free.x + free.width / 2, free.y + free.height * 0.3];
  if (sprint && time < 0) {
    r.rect(x - 58, y - 12, 116, 24, DISC, { radius: 12 });
    for (let i = 0; i < 5; i++) r.circle(x + (i - 2) * 23, y, 7, i < -time ? CORAL : INK);
  } else if (time < 0 && time > -3) {
    const left = Math.ceil(-time);
    say(r, `${left}`, x, y, 84 * (0.8 + 0.2 * (-time - left + 1)), left === 1 ? hex(0xb8ff2e) : WHITE);
  } else if (time >= 0 && time < 0.9) say(r, texts.go, x, y, 54, hex(0xb8ff2e));
}

/** Where the map comes from, at the bottom, while one waits for the start and on the podium: on as many lines as the screen asks. */
export function drawCredit(r: Renderer, free: Area, text: string): void {
  const lines = [''];
  const size = readable(r, 12);
  for (const word of tied(text).split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (r.measureText(longer, size) <= free.width - 24) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const [x, bottom] = [free.x + free.width / 2, free.y + free.height - 14];
  r.rect(free.x, bottom - (lines.length - 0.2) * size * 1.33, free.width, lines.length * size * 1.33 + 14, withAlpha(INK, 0.55));
  lines.forEach((line, i) => {
    const y = bottom - (lines.length - 1 - i) * size * 1.33;
    edged(r, line, x, y, size, WHITE, { align: 'center' });
  });
}

/** Rear silhouettes for the flat race picture. */
export function drawFlat(r: Renderer, kart: KartId, pilot: PilotId): void {
  const look = LOOKS[pilot];
  const [body, trim, tail, suit, skin] = [look.body, look.trim, look.tail, look.suit, look.skin].map((color) => hex(color));
  const [white, chrome, rubber, wood] = [hex(0xeef4f8), hex(0xc3c6c3), hex(0x151821), hex(0xaa5925)];
  r.clear(hex(0x5bb8ec));
  r.poly([128, 240, 208, 240, 408, 640, -72, 640], hex(0x54565a));
  for (const side of [-1, 1]) r.line(168 + side * 40, 240, 168 + side * 240, 640, 6, side < 0 ? hex(0xffdb62) : CORAL);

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

export function drawBanner(r: Renderer, free: Area, text: string): void {
  say(r, text, free.x + free.width / 2, free.y + free.height * 0.24, 30, WHITE);
}

export function drawWarning(r: Renderer, free: Area, name: string, counter: string, belowBanner = false): void {
  const x = free.x + free.width / 2;
  const y = free.y + free.height * 0.24 + (belowBanner ? readable(r, 36) : 0);
  say(r, name, x, y, 22, hex(0xffdf62));
  say(r, counter, x, y + readable(r, 25), 17, WHITE);
}
