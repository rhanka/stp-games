/** What is drawn flat over both views: the gauge of the tide, the side of the way out, the thumbs. */
import type { Renderer } from '../../gl/types';
import type { Level, State } from '../../platform';
import { type Dive, seaOf } from './dive';
import type { Framing } from './framing';
import { faint, INK } from './theme';
import { PULL, type Thumbs } from './thumbs';

/** Logical units of what is seen. */
export interface Size { readonly width: number; readonly height: number }
/** Where a place of the room is on the screen. */
export const across = ({ x, tile }: Framing, { width }: Size, at: number): number => width / 2 + (at - x) * tile;
export const down = ({ y, tile }: Framing, { height }: Size, at: number): number => height / 2 - (at - y) * tile;

/** Ten notches, from the floor of the room to its vault, filled up to the sea: the tide is read without any movement, on both views, and when the sea is out all of them are empty. */
export const gaugeOf = (framing: Framing, size: Size, wide: boolean, pixels: number, level: Dive['level']) => {
  const width = 20 / pixels;
  // On a wide screen, on the rock beside the room; else always at the left edge, over the wall where the eye may be.
  const edge = across(framing, size, level.width);
  // In a room that is higher than the view, it stays where it is: it tells the whole room.
  const seen = size.height / framing.tile / 2;
  return { x: wide ? Math.min(size.width - width - 6 / pixels, edge + 34 / pixels) : 4 / pixels, width, top: down(framing, size, Math.min(level.height, framing.y + seen) - 1.2), bottom: down(framing, size, Math.max(0, framing.y - seen) + 1) };
};
/** How dark its plate is over the stone. */
export const PLATE = 0.55;
export function drawGauge(r: Renderer, dive: Dive, state: State, { x, width, top, bottom }: ReturnType<typeof gaugeOf>, asks = false): void {
  const sea = seaOf(dive, state.steps);
  const step = (bottom - top) / 10;
  r.rect(x, top - 4, width, bottom - top + 8, faint(INK.outline, PLATE), { radius: width * 0.3 });
  if (asks) r.rect(x - 2, top - 6, width + 4, bottom - top + 12, INK.lantern, { radius: width * 0.4, stroke: 2.5 });
  for (let i = 0; i < 10; i++) {
    const full = sea >= 1 + ((i + 0.5) * (dive.level.height - 2.2)) / 10;
    const [left, y, w, h] = [x + width * 0.2, bottom - (i + 0.8) * step, width * 0.6, step * 0.6];
    if (full) r.rect(left, y, w, h, INK.waterLine, { radius: 2 });
    else r.rect(left, y + h / 2 - 1, w, 2, INK.foam);
  }
  // How high she is herself, where the view does not show it.
  const { height } = dive.level;
  if (height * step * 10 > (height - 2.2) * (bottom - top) || height <= 12) return;
  const her = bottom - ((state.hero.y - 1) / (height - 2.2)) * (bottom - top);
  r.poly([x + width, her, x + width * 1.4, her - width * 0.3, x + width * 1.4, her + width * 0.3], INK.lantern);
}

/** On which side the way out is, across then down, when the eye is too near to see it; null when it is in view. */
export function awayOf(framing: Framing, size: Size, level: Level): readonly [x: -1 | 0 | 1, y: -1 | 0 | 1] | null {
  const exit = level.marks.find(({ name }) => name === 'exit')!;
  const [x, y] = [across(framing, size, exit.x), down(framing, size, exit.y + 1)];
  return x < 0 || x > size.width || y < 0 || y > size.height ? [x < 0 ? -1 : x > size.width ? 1 : 0, y < 0 ? -1 : y > size.height ? 1 : 0] : null;
}
/** A small arrow at the edge, at the height of the way out. */
export function drawAway(r: Renderer, framing: Framing, size: Size, level: Level, pixels: number): void {
  const away = awayOf(framing, size, level);
  if (!away) return;
  const unit = 1 / pixels;
  const exit = level.marks.find(({ name }) => name === 'exit')!;
  // At the left it leaves room for the gauge.
  const keep = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const [x, y] = [keep(across(framing, size, exit.x), 40 * unit, size.width - 14 * unit), keep(down(framing, size, exit.y + 1), 14 * unit, size.height - 14 * unit)];
  const far = Math.hypot(...away);
  const [dx, dy] = [(away[0] / far) * unit, (away[1] / far) * unit];
  r.circle(x, y, 12 * unit, faint(INK.outline, 0.7));
  for (const side of [-1, 1]) r.line(x + dx * 5, y + dy * 5, x - dx * 3 - dy * 7 * side, y - dy * 3 + dx * 7 * side, 3 * unit, INK.lantern);
}

/** The button in the middle of the view, for a round that waits for what has not come. */
export const againAt = ({ width, height }: Size, pixels: number) => ({ x: width / 2 - 100 / pixels, y: height / 2 - 28 / pixels, w: 200 / pixels, h: 56 / pixels });
export function drawAgain(r: Renderer, size: Size, pixels: number, label: string): void {
  const { x, y, w, h } = againAt(size, pixels);
  r.rect(x, y, w, h, INK.outline, { radius: 14 / pixels });
  r.rect(x, y, w, h, INK.lantern, { radius: 14 / pixels, stroke: 3 / pixels });
  r.text(label, x + w / 2, y + h / 2, 20 / pixels, INK.ink, { weight: 'bold' });
}

/** The pad under the left thumb, with the ring inside which she walks with care; and the second button beside a wheel. */
export function drawThumbs(r: Renderer, { pad, travel, button }: Thumbs, uses: boolean, touch: boolean): void {
  if (pad) {
    r.circle(pad.x, pad.y, travel, faint(INK.ink, 0.14));
    r.circle(pad.x, pad.y, travel, faint(INK.ink, 0.5), { stroke: 2 });
    r.circle(pad.x, pad.y, travel * PULL.run, faint(INK.ink, 0.4), { stroke: 1.5 });
    r.circle(pad.x + pad.pullX * travel, pad.y + pad.pullY * travel, travel * 0.4, faint(INK.ink, 0.65));
  }
  if (!uses || !touch) return;
  const { x, y, radius } = button;
  r.circle(x, y, radius, faint(INK.outline, 0.85));
  r.circle(x, y, radius, INK.bronze, { stroke: 3 });
  r.circle(x, y, radius * 0.5, INK.bronze, { stroke: 3 });
  for (let j = 0; j < 3; j++) { const angle = (j * Math.PI) / 3; r.line(x - radius * 0.5 * Math.cos(angle), y - radius * 0.5 * Math.sin(angle), x + radius * 0.5 * Math.cos(angle), y + radius * 0.5 * Math.sin(angle), 2.5, INK.bronze); }
}
