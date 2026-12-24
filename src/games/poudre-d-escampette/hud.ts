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
const GHOST = paint(0x6cc6f0);
const SHADES = [0x2ea35a, 0x2f7df0, 0xe8383f, 0x15161f].map(paint);

/** Where all lies in the box: the station keeps its width, in the middle. `unit`: size of a sign, which is one in the upright box. */
export interface Layout { wide: boolean; width: number; height: number; middle: number; bottom: number; top: number; unit: number }
/** CSS pixels of what the page puts at the top left of a wide box: the pause, the capsule, the message. `placeWide` in src/shell/placeBoard.ts. */
export const PAGE = 174;
/** On a tablet held flat, CSS pixels for a sign of one unit; and the width of the station, in signs. */
const [LARGE, STATION] = [1.45, 646];
/** A flat phone has few pixels, and keeps the whole size of the signs. A tablet has many: smaller signs there leave more of the mountain. */
const unitOf = (width: number, over: number) => Math.min(1, width / STATION, over > 0 ? (LARGE * over) / PAGE : 0.72);
export const layoutOf = ({ width, height, wide, over }: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout =>
  ({ wide, width, height, middle: width / 2, bottom: height, top: wide ? 10 : Math.max(over.left, over.right) + 14, unit: wide ? unitOf(width, over.left) : 1 });
export const UPRIGHT = layoutOf({ ...VIEW, wide: false, over: { left: 0, right: 0 } });

const GO = { width: 210, height: 54, up: 64 };
const CARD = { width: 316, height: 92, up: 164 };
const HERO = { up: 226, side: 128, reach: 30 };

/** On a screen held flat, the card is at the right, and the skier at the left of it. */
const cardX = ({ wide, width, middle, unit }: Layout) => (wide ? width - (CARD.width / 2 + 14) * unit : middle);
const heroX = ({ wide, width, middle, unit }: Layout) => (wide ? (width - (CARD.width + 14) * unit) / 2 : middle);
/** Of the name of the skier, from the foot of the box, in signs. */
const heroUp = ({ wide }: Layout) => (wide ? 84 : HERO.up);

export type Touched = 'go' | 'run-' | 'run+' | 'hero-' | 'hero+' | null;
/** Everything can be touched with a wide thumb: 48 units at the least. */
export function touchedAt(layout: Layout, x: number, y: number): Touched {
  const { bottom, unit } = layout;
  const [across, up, beside] = [(x - cardX(layout)) / unit, (bottom - y) / unit, (x - heroX(layout)) / unit];
  if (up <= GO.up + 4 && up >= 0 && Math.abs(across) <= GO.width / 2) return 'go';
  if (up <= CARD.up && up > CARD.up - CARD.height && Math.abs(across) <= CARD.width / 2) return Math.abs(across) < CARD.width / 2 - 62 ? null : across < 0 ? 'run-' : 'run+';
  if (Math.abs(up - heroUp(layout)) <= HERO.reach && Math.abs(Math.abs(beside) - HERO.side) <= HERO.reach) return beside < 0 ? 'hero-' : 'hero+';
  return null;
}

export function say(r: Renderer, text: string, x: number, y: number, size: number, color: Color, align: 'left' | 'center' | 'right' = 'center'): void {
  r.text(text, x + size * 0.05, y + size * 0.07, size, withAlpha(INK, 0.7), { align, weight: 'title' });
  r.text(text, x, y, size, color, { align, weight: 'title' });
}
type Weight = 'label' | 'title';
const write = (r: Renderer, text: string, x: number, y: number, size: number, color: Color, weight: Weight = 'title') => r.text(text, x, y, size, color, { weight });
const widthOf = (r: Renderer, text: string, size: number, weight: Weight = 'title') => r.measureText(text, size, { weight });
/** As large as it can be in so much room. */
const fit = (r: Renderer, text: string, size: number, room: number, weight: Weight = 'label') => Math.min(size, (size * room) / Math.max(1, widthOf(r, text, size, weight)));

function arrow(r: Renderer, x: number, y: number, side: number, z: number) {
  r.line(x - side * 4 * z, y - 9 * z, x + side * 5 * z, y, 4 * z, WHITE);
  r.line(x + side * 5 * z, y, x - side * 4 * z, y + 9 * z, 4 * z, WHITE);
}

/** Won, it is full; not yet, it is only drawn around: two shapes, not only two colours. */
export function star(r: Renderer, x: number, y: number, size: number, won: boolean) {
  for (let i = 0; i < 5; i++) {
    const at = (turn: number, out: number) => [x + Math.sin(turn) * out, y - Math.cos(turn) * out] as const;
    const turn = (i * 2 * Math.PI) / 5;
    const [tip, before, after] = [at(turn, size), at(turn - 0.63, size * 0.48), at(turn + 0.63, size * 0.48)];
    if (won) r.poly([...tip, ...after, x, y, ...before], GOLD);
    else for (const [px, py] of [before, after]) r.line(tip[0], tip[1], px, py, size * 0.13, WHITE);
  }
}

/** As on the posts of a run: a disc, a square, a triangle, a diamond. The shape says as much as the colour. */
function sign(r: Renderer, shade: number, x: number, y: number, z: number) {
  for (const [size, color] of [[8 * z, WHITE], [(shade === 2 ? 5.4 : 6.3) * z, SHADES[shade]]] as const) {
    if (shade === 0) r.circle(x, y, size, color);
    else if (shade === 1) r.rect(x - size, y - size, size * 2, size * 2, color, { radius: 1.5 * z });
    else if (shade === 2) r.poly([x, y - size * 1.2, x + size * 1.15, y + size * 0.85, x - size * 1.15, y + size * 0.85], color);
    else r.poly([x, y - size * 1.25, x + size * 1.25, y, x, y + size * 1.25, x - size * 1.25, y], color);
  }
}

function lock(r: Renderer, x: number, y: number, z: number) {
  r.circle(x, y - 6 * z, 7 * z, GOLD, { stroke: 3 * z });
  r.rect(x - 9 * z, y - 4 * z, 18 * z, 14 * z, GOLD, { radius: 3 * z });
}

/** `missing`: stars to win before this hero comes. */
export function drawStation(r: Renderer, layout: Layout, run: Run, runs: number, hero: HeroId, missing: number): void {
  const [name, note] = texts.heroes[hero];
  const { bottom, unit: z } = layout;
  let middle = heroX(layout);
  const y = bottom - heroUp(layout) * z;
  for (const side of [-1, 1]) {
    r.circle(middle + side * HERO.side * z, y, 24 * z, PANEL);
    arrow(r, middle + side * HERO.side * z, y, side, z);
  }
  const line = missing ? texts.locked(missing) : note;
  const size = fit(r, line, 13 * z, 190 * z);
  // One panel for both: white on the snow could not be read.
  const panel = Math.max(widthOf(r, line, size, 'label') + 18 * z, widthOf(r, name, 24 * z) + 28 * z);
  r.rect(middle - panel / 2, y - 24 * z, panel, 57 * z, PANEL, { radius: 16 * z });
  write(r, name, middle, y - 7 * z, 24 * z, WHITE);
  write(r, line, middle, y + 19 * z, size, missing ? GOLD : WHITE, 'label');

  middle = cardX(layout);
  const top = bottom - CARD.up * z;
  r.rect(middle - (CARD.width / 2) * z, top, CARD.width * z, CARD.height * z, PANEL, { radius: 18 * z });
  if (runs > 1) for (const side of [-1, 1]) arrow(r, middle + side * (CARD.width / 2 - 18) * z, top + (CARD.height / 2) * z, side, z);
  const room = (CARD.width - (runs > 1 ? 68 : 28)) * z;
  const large = fit(r, run.name, 22 * z, room - (run.shade === null ? 0 : 24 * z), 'title');
  if (run.shade !== null) sign(r, run.shade, middle - widthOf(r, run.name, large) / 2 - 5 * z, top + 19 * z, z);
  write(r, run.name, middle + (run.shade === null ? 0 : 9 * z), top + 19 * z, large, WHITE);
  const notes = run.missing ? [texts.locked(run.missing)] : run.notes;
  notes.forEach((text, i) => write(r, text, middle, top + (41 + i * 16) * z, fit(r, text, 12.5 * z, room), i || run.missing ? GOLD : WHITE, 'label'));
  if (run.missing) lock(r, middle, top + 68 * z, z);
  else if (run.stars !== null) for (let i = 0; i < 3; i++) star(r, middle + (i - 1) * 22 * z, top + 77 * z, 9 * z, i < run.stars);

  const shut = missing + run.missing > 0;
  r.rect(middle - (GO.width / 2) * z, bottom - GO.up * z, GO.width * z, GO.height * z, shut ? withAlpha(INK, 0.6) : BUTTON, { radius: 27 * z });
  if (shut) lock(r, middle, bottom - (GO.up - 27) * z, z);
  else write(r, texts.go, middle, bottom - (GO.up - 28) * z, 22 * z, WHITE);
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

/** A banner comes in three sizes, and a long one is smaller by whole steps: a new size at each frame would make the renderer draw every letter again. */
const [GROWTH, STEP] = [0.25, 4];

export function drawRun(r: Renderer, { wide: flat, width, middle, bottom, top, unit: z }: Layout, ride: Ride, play: Play, banner: Banner): void {
  const room = Math.max(116 * z, widthOf(r, play.small, 14 * z, 'label') + 26 * z);
  r.rect(middle - room / 2, top - 6 * z, room, 53 * z, PANEL, { radius: 16 * z });
  write(r, play.large, middle, top + 13 * z, 26 * z, WHITE);
  write(r, play.small, middle, top + 35 * z, 14 * z, WHITE, 'label');
  // On a flat screen the skier is at the foot of the picture: the speed goes beside it.
  const side = flat ? width - 64 * z : middle;
  r.rect(side - 50 * z, bottom - 34 * z, 100 * z, 28 * z, PANEL, { radius: 14 * z });
  write(r, texts.speed(Math.round(speedOf(ride.rider) * 3.6)), side, bottom - 20 * z, 17 * z, WHITE);
  // The way that is left, along the side, with the best run of the player.
  const { slope: { length }, rider } = ride;
  if (length !== Infinity) {
    const [x, from, long] = [width - 13 * z, bottom * 0.3, bottom * 0.42];
    r.line(x, from, x, from + long, 5 * z, withAlpha(INK, 0.35));
    const at = Math.min(1, rider.s / length) * long;
    r.line(x, from, x, from + at, 5 * z, WHITE);
    if (play.ghost && !play.ghost.done) r.circle(x, from + Math.min(1, play.ghost.s / length) * long, 5 * z, GHOST);
    r.circle(x, from + at, 7 * z, WHITE);
    r.circle(x, from + at, 5 * z, CORAL);
  }
  // The ball that comes: the foot of the picture turns white, then red.
  if (play.danger > 0.35) r.rect(0, bottom - 6 * z, width, 6 * z, withAlpha(play.danger > 0.8 ? CORAL : WHITE, (play.danger - 0.35) * 0.5), { radius: 0 });
  if (banner.text === '') return;
  const grown = r.reducedMotion ? 1 : 1 + GROWTH * Math.round((0.5 * Math.exp(-banner.age * 9)) / GROWTH);
  const most = fit(r, banner.text, 30, Math.min(width / z, 520) - 40, 'title');
  const size = (most === 30 ? 30 : Math.max(STEP, Math.floor(most / STEP) * STEP)) * grown * z;
  const y = top + bottom * 0.17 - (r.reducedMotion ? 0 : banner.age * 6 * z);
  const more = banner.more ? widthOf(r, banner.more, 21 * z) : 0;
  const wide = Math.max(more, widthOf(r, banner.text, size)) + 30 * z;
  r.rect(middle - wide / 2, y - 23 * z, wide, (banner.more ? 66 : 46) * z, withAlpha(INK, 0.55), { radius: 20 * z });
  say(r, banner.text, middle, y, size, banner.gold ? GOLD : WHITE);
  if (banner.more) say(r, banner.more, middle, y + 27 * z, 21 * z, WHITE);
}

/** A soft mark under the thumb, which is where the hand says, in signs. */
export function drawThumb(r: Renderer, { unit: z }: Layout, ring: { x: number; y: number; dx: number; dy: number } | null): void {
  if (!ring) return;
  r.circle(ring.x * z, ring.y * z, 30 * z, withAlpha(INK, 0.16), { stroke: 3 * z });
  r.circle((ring.x + ring.dx) * z, (ring.y + ring.dy) * z, 13 * z, withAlpha(CORAL, 0.55));
}
