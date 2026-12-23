/** Over the race: the place, the lap, the gadget. Nothing else, in the corners, on nothing: the road is what one looks at. */
import { tied } from '../../core/words';
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Area } from '../../gl3d/types';
import { type Button, THUMB, type Wheel } from './controls';
import { LOOKS } from './karts3d';
import { isReady } from './powers';
import { STAGES } from './show';
import { type GadgetId, type Kart, stageOf } from './state';
import { hex } from './solid';
import type { Texts } from './texts';

const WHITE = hex(0xffffff);
const INK = hex(0x0b0a1e);
const SHADE = withAlpha(INK, 0.42);
export const CORAL = hex(0xff4f45);

/** A sentence that reads on anything: white, with its shade under it. */
function say(r: Renderer, text: string, x: number, y: number, size: number, color: Color, align: 'left' | 'center' | 'right' = 'center'): void {
  r.text(text, x + size * 0.045, y + size * 0.06, size, withAlpha(INK, 0.75), { align, weight: 'title' });
  r.text(text, x, y, size, color, { align, weight: 'title' });
}

/** Where the buttons are, on this screen: under the right thumb or under the left one, above what the page keeps. */
export function placeButtons(free: Area, buttons: Wheel['buttons'], left: boolean): void {
  const bottom = free.y + free.height;
  const from = (units: number) => (left ? free.x + units : free.x + free.width - units);
  buttons.use.r = 30;
  buttons.slide.r = 34;
  buttons.slide.x = from(50);
  buttons.slide.y = bottom - 50;
  buttons.use.x = from(46);
  buttons.use.y = bottom - 130;
}

export function drawRace(r: Renderer, texts: Texts, { x: left, y: top }: { readonly x: number; readonly y: number }, kart: Kart, lap: number, laps: number, count: number): void {
  const rank = Math.min(count, kart.rank + 1);
  const size = 46;
  const color = rank === 1 ? hex(0xffe14a) : WHITE;
  say(r, `${rank}`, left, top + size * 0.5, size, color, 'left');
  const wide = r.measureText(`${rank}`, size, { weight: 'title' });
  say(r, texts.ordinal(rank), left + wide + 2, top + 13, 17, color, 'left');
  say(r, texts.lap(lap, laps), left + 1, top + size + 9, 14, withAlpha(WHITE, 0.86), 'left');
}

/** A small mark on the road under the thumb, hardly there, that takes the colour of the slide. Nothing without a thumb. */
export function drawThumb(r: Renderer, { ring }: Wheel, kart: Kart): void {
  if (!ring) return;
  const stage = kart.slide !== 0 ? stageOf(kart.charge) : -1;
  const color = stage < 0 ? WHITE : STAGES[stage];
  const { x, y, pull } = ring;
  r.line(x - THUMB.px, y, x + THUMB.px, y, 3, withAlpha(INK, 0.25));
  r.line(x, y, x + pull * THUMB.px, y, 3, withAlpha(color, 0.6));
  r.circle(x + pull * THUMB.px, y, stage < 0 ? 9 : 11 + stage * 2, withAlpha(color, stage < 0 ? 0.35 : 0.7));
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

export function drawButtons(r: Renderer, texts: Texts, { buttons, touched }: Wheel, kart: Kart): void {
  const { use, slide } = buttons;
  const round = ({ x, y, r: radius }: Button, color: Color) => {
    r.circle(x, y, radius, SHADE);
    r.circle(x, y, radius, color, { stroke: 2 });
  };
  if (kart.gadget) {
    round(use, CORAL);
    drawIcon(r, kart.gadget, use.x, use.y, 1.15);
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
  if (!touched) return; // the button of the slide is for thumbs
  const stage = kart.slide !== 0 ? stageOf(kart.charge) : 0;
  round(slide, withAlpha(stage ? STAGES[stage] : WHITE, stage ? 0.9 : 0.28));
  r.text(texts.slide, slide.x, slide.y, 13, withAlpha(WHITE, 0.72), { weight: 'label' });
}

export function drawCount(r: Renderer, texts: Texts, free: Area, time: number): void {
  const [x, y] = [free.x + free.width / 2, free.y + free.height * 0.3];
  if (time < 0 && time > -3) {
    const left = Math.ceil(-time);
    say(r, `${left}`, x, y, 84 * (0.8 + 0.2 * (-time - left + 1)), left === 1 ? hex(0xb8ff2e) : WHITE);
  } else if (time >= 0 && time < 0.9) say(r, texts.go, x, y, 54, hex(0xb8ff2e));
}

const CREDIT = { size: 12, line: 16 };
/** Where the map comes from, at the bottom, while one waits for the start and on the podium: on as many lines as the screen asks. */
export function drawCredit(r: Renderer, free: Area, text: string): void {
  const lines = [''];
  for (const word of tied(text).split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (r.measureText(longer, CREDIT.size) <= free.width - 24) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const [x, bottom] = [free.x + free.width / 2, free.y + free.height - 14];
  lines.forEach((line, i) => {
    const y = bottom - (lines.length - 1 - i) * CREDIT.line;
    r.text(line, x + 0.6, y + 0.8, CREDIT.size, withAlpha(INK, 0.8), { align: 'center' });
    r.text(line, x, y, CREDIT.size, WHITE, { align: 'center' });
  });
}

/** Over the podium: the place, large, and the time. */
export function drawEnd(r: Renderer, free: Area, rank: string, time: string, best: string, first: boolean): void {
  const [x, y] = [free.x + free.width / 2, free.y + free.height * 0.17];
  say(r, rank, x, y, 74, first ? hex(0xffe14a) : WHITE);
  say(r, time, x, y + 52, 22, WHITE);
  if (best) say(r, best, x, y + 78, 15, hex(0xb8ff2e));
}

export function drawBanner(r: Renderer, free: Area, text: string): void {
  say(r, text, free.x + free.width / 2, free.y + free.height * 0.24, 30, WHITE);
}
