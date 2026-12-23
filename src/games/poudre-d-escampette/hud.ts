/** Over the picture: the station before the start, then what a skier has time to read. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { GameShape } from '../../core/contract';
import { VIEW } from './controls';
import { paint } from './hero3d';
import type { Play, Run } from './mode';
import type { HeroId, Ride, Trick } from './rules';
import { speedOf } from './rules';
import { texts } from './texts';

const [WHITE, INK, CORAL, GOLD] = [0xffffff, 0x101b3d, 0xf0443a, 0xffcf3a].map(paint);
/** White is read on it: 5:1. */
const BUTTON = paint(0xd32b24);
const PANEL = withAlpha(INK, 0.74);
const SHADES = [0x2ea35a, 0x2f7df0, 0xe8383f, 0x15161f].map(paint);

/** Where all lies in the box: the station keeps its width, in the middle. */
export interface Layout { wide: boolean; width: number; height: number; middle: number; bottom: number; top: number }
export const layoutOf = ({ width, height, wide, over }: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout =>
  ({ wide, width, height, middle: width / 2, bottom: height, top: wide ? 14 : Math.max(over.left, over.right) + 14 });
export const UPRIGHT = layoutOf({ ...VIEW, wide: false, over: { left: 0, right: 0 } });

const GO = { width: 210, height: 54, up: 64 };
const CARD = { width: 316, height: 92, up: 164 };
const HERO = { up: 226, side: 128, reach: 30 };

/** On a screen held flat, the card is at the right, and the skier at the left of it. */
const cardX = ({ wide, width, middle }: Layout) => (wide ? width - CARD.width / 2 - 14 : middle);
const heroX = ({ wide, width, middle }: Layout) => (wide ? (width - CARD.width - 14) / 2 : middle);

export type Touched = 'go' | 'run-' | 'run+' | 'hero-' | 'hero+' | null;
/** Everything can be touched with a wide thumb: 48 units at the least. */
export function touchedAt(layout: Layout, x: number, y: number): Touched {
  const { bottom } = layout;
  const [across, up, beside] = [x - cardX(layout), bottom - y, x - heroX(layout)];
  const own = layout.wide ? 84 : HERO.up;
  if (up <= GO.up + 4 && up >= 0 && Math.abs(across) <= GO.width / 2) return 'go';
  if (up <= CARD.up && up > CARD.up - CARD.height && Math.abs(across) <= CARD.width / 2) return Math.abs(across) < CARD.width / 2 - 62 ? null : across < 0 ? 'run-' : 'run+';
  if (Math.abs(up - own) <= HERO.reach && Math.abs(Math.abs(beside) - HERO.side) <= HERO.reach) return beside < 0 ? 'hero-' : 'hero+';
  return null;
}

export function say(r: Renderer, text: string, x: number, y: number, size: number, color: Color, align: 'left' | 'center' | 'right' = 'center'): void {
  r.text(text, x + size * 0.05, y + size * 0.07, size, withAlpha(INK, 0.7), { align, weight: 'title' });
  r.text(text, x, y, size, color, { align, weight: 'title' });
}
/** As large as it can be in so much room. */
const fit = (r: Renderer, text: string, size: number, room: number) => Math.min(size, (size * room) / Math.max(1, r.measureText(text, size, { weight: 'label' })));

function arrow(r: Renderer, x: number, y: number, side: number, color: Color) {
  r.line(x - side * 4, y - 9, x + side * 5, y, 4, color);
  r.line(x + side * 5, y, x - side * 4, y + 9, 4, color);
}

export function star(r: Renderer, x: number, y: number, size: number, color: Color) {
  for (let i = 0; i < 5; i++) {
    const at = (turn: number, out: number) => [x + Math.sin(turn) * out, y - Math.cos(turn) * out];
    const turn = (i * 2 * Math.PI) / 5;
    r.poly([...at(turn, size), ...at(turn + 0.63, size * 0.48), x, y, ...at(turn - 0.63, size * 0.48)], color);
  }
}

function lock(r: Renderer, x: number, y: number) {
  r.circle(x, y - 6, 7, GOLD, { stroke: 3 });
  r.rect(x - 9, y - 4, 18, 14, GOLD, { radius: 3 });
}

/** `missing`: stars to win before this hero comes. */
export function drawStation(r: Renderer, layout: Layout, run: Run, runs: number, hero: HeroId, missing: number): void {
  const [name, note] = texts.heroes[hero];
  const { bottom } = layout;
  let middle = heroX(layout);
  const y = bottom - (layout.wide ? 84 : HERO.up);
  for (const side of [-1, 1]) {
    r.circle(middle + side * HERO.side, y, 24, PANEL);
    arrow(r, middle + side * HERO.side, y, side, WHITE);
  }
  const line = missing ? texts.locked(missing) : note;
  const size = fit(r, line, 13, 200);
  const wide = r.measureText(line, size, { weight: 'label' }) + 18;
  // One panel for both: white on the snow could not be read.
  const panel = Math.max(wide, r.measureText(name, 24, { weight: 'title' }) + 28);
  r.rect(middle - panel / 2, y - 24, panel, 57, PANEL, { radius: 16 });
  r.text(name, middle, y - 7, 24, WHITE, { weight: 'title' });
  r.text(line, middle, y + 19, size, missing ? GOLD : WHITE, { weight: 'label' });

  middle = cardX(layout);
  const top = bottom - CARD.up;
  r.rect(middle - CARD.width / 2, top, CARD.width, CARD.height, PANEL, { radius: 18 });
  if (runs > 1) for (const side of [-1, 1]) arrow(r, middle + side * (CARD.width / 2 - 22), top + CARD.height / 2, side, WHITE);
  const room = CARD.width - (runs > 1 ? 88 : 28);
  const large = Math.min(22, (22 * (room - (run.shade === null ? 0 : 24))) / Math.max(1, r.measureText(run.name, 22, { weight: 'title' })));
  const half = r.measureText(run.name, large, { weight: 'title' }) / 2;
  if (run.shade !== null) {
    r.circle(middle - half - 4, top + 19, 8, WHITE);
    r.circle(middle - half - 4, top + 19, 6.5, SHADES[run.shade]);
  }
  r.text(run.name, middle + (run.shade === null ? 0 : 9), top + 19, large, WHITE, { weight: 'title' });
  const notes = run.missing ? [texts.locked(run.missing)] : run.notes;
  notes.forEach((text, i) => r.text(text, middle, top + 41 + i * 16, fit(r, text, 12.5, room), i || run.missing ? GOLD : WHITE, { weight: 'label' }));
  if (run.missing) lock(r, middle, top + 68);
  else if (run.stars !== null) for (let i = 0; i < 3; i++) star(r, middle + (i - 1) * 22, top + 77, 9, i < run.stars ? GOLD : withAlpha(WHITE, 0.25));

  const shut = missing + run.missing > 0;
  r.rect(middle - GO.width / 2, bottom - GO.up, GO.width, GO.height, shut ? withAlpha(INK, 0.6) : BUTTON, { radius: 27 });
  if (shut) lock(r, middle, bottom - GO.up + 27);
  else r.text(texts.go, middle, bottom - GO.up + 28, 22, WHITE, { weight: 'title' });
}

export const nameOfTrick = ({ spins, flips, grab }: Trick): string => {
  const [half, flip] = [Math.abs(spins), Math.abs(flips)];
  const parts: string[] = [];
  if (flip) parts.push(flip > 1 ? texts.tricks.flips(flip) : texts.tricks.flip);
  if (half) parts.push(half === 1 ? texts.tricks.half : half < 4 ? texts.tricks.turn : texts.tricks.turns(half >> 1));
  if (grab) parts.push(texts.tricks.grab);
  return parts.join(' + ');
};

/** A sentence that jumps in, then goes away. */
export interface Banner { text: string; more: string; age: number; gold: boolean }

export function drawRun(r: Renderer, { width, middle, bottom, top }: Layout, ride: Ride, play: Play, banner: Banner): void {
  const room = Math.max(116, r.measureText(play.small, 14, { weight: 'label' }) + 26);
  r.rect(middle - room / 2, top - 6, room, 53, PANEL, { radius: 16 });
  r.text(play.large, middle, top + 13, 26, WHITE, { weight: 'title' });
  r.text(play.small, middle, top + 35, 14, WHITE, { weight: 'label' });
  r.rect(middle - 50, bottom - 34, 100, 28, PANEL, { radius: 14 });
  r.text(texts.speed(Math.round(speedOf(ride.rider) * 3.6)), middle, bottom - 20, 17, WHITE, { weight: 'title' });
  // The way that is left, along the side, with the best run of the player.
  const { slope: { length }, rider } = ride;
  if (length !== Infinity) {
    const [x, from, long] = [width - 13, bottom * 0.3, bottom * 0.42];
    r.line(x, from, x, from + long, 5, withAlpha(INK, 0.35));
    const at = Math.min(1, rider.s / length) * long;
    r.line(x, from, x, from + at, 5, WHITE);
    if (play.ghost && !play.ghost.done) r.circle(x, from + Math.min(1, play.ghost.s / length) * long, 5, paint(0x6cc6f0));
    r.circle(x, from + at, 7, WHITE);
    r.circle(x, from + at, 5, CORAL);
  }
  // The ball that comes: the edges of the picture turn white.
  if (play.danger > 0.35) {
    const veil = withAlpha(play.danger > 0.8 ? CORAL : WHITE, (play.danger - 0.35) * 0.5);
    r.rect(0, bottom - 6, width, 6, veil, { radius: 0 });
  }
  if (banner.text === '') return;
  const grown = r.reducedMotion ? 1 : 1 + 0.5 * Math.exp(-banner.age * 9) * Math.cos(banner.age * 22);
  const size = Math.min(30, (30 * (Math.min(width, 520) - 40)) / Math.max(1, r.measureText(banner.text, 30, { weight: 'title' }))) * grown;
  const y = top + bottom * 0.17 - (r.reducedMotion ? 0 : banner.age * 6);
  const more = banner.more ? r.measureText(banner.more, 21, { weight: 'title' }) : 0;
  const wide = Math.max(more, r.measureText(banner.text, size, { weight: 'title' })) + 30;
  r.rect(middle - wide / 2, y - 23, wide, banner.more ? 66 : 46, withAlpha(INK, 0.55), { radius: 20 });
  say(r, banner.text, middle, y, size, banner.gold ? GOLD : WHITE);
  if (banner.more) say(r, banner.more, middle, y + 27, 21, WHITE);
}

/** A soft mark under the thumb. */
export function drawThumb(r: Renderer, ring: { x: number; y: number; dx: number; dy: number } | null): void {
  if (!ring) return;
  r.circle(ring.x, ring.y, 30, withAlpha(INK, 0.16), { stroke: 3 });
  r.circle(ring.x + ring.dx, ring.y + ring.dy, 13, withAlpha(CORAL, 0.55));
}
