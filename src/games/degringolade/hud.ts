/** Over the street: the ring around the thumb, the time, and the table of the descents. Nothing in the middle while the car rolls. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { type ChargeStage, stageOf } from './cars3d';
import { VIEW, type Wheel } from './controls';
import { PAINT } from './kit';
import { type Car, CHARGE, THUMB } from './rules';
import type { Texts } from './texts';

const DOTS = 28;
const RING: Readonly<Record<ChargeStage, Color>> = {
  none: withAlpha(PAINT.white, 0.75), low: PAINT.lemon, small: PAINT.lemon, gold: PAINT.gold, tired: PAINT.pale,
};
const SHADE = withAlpha(PAINT.ink, 0.28);

/** The ring says where the pull counts: full steering at the small marks, the slide at its edge. */
export function drawRing(r: Renderer, { x, y, pull }: NonNullable<Wheel['ring']>, car: Car): void {
  const stage = stageOf(car);
  const { px } = THUMB;
  const gold = stage === 'gold';
  const color = RING[stage];
  // Gold and the road are as light as each other: the dark edge is what makes the golden moment jump out.
  if (gold) r.circle(x, y, px + 10, PAINT.ink, { stroke: 24 });
  else r.circle(x, y, px + 1.5, SHADE, { stroke: 7 });
  r.circle(x, y, px, withAlpha(color, stage === 'none' ? 0.6 : 0.5), { stroke: 4 });
  if (stage === 'none') {
    for (const side of [-1, 1]) r.line(x + side * THUMB.notch * px, y - 9, x + side * THUMB.notch * px, y + 9, 3, RING.none);
  } else {
    // The charge goes round from the top. In the golden moment the whole ring is thick.
    const share = Math.min(1, car.charge / CHARGE.gold);
    const count = Math.max(1, Math.round(DOTS * share));
    const width = gold ? 13 : stage === 'tired' ? 5 : 8;
    const at = (i: number) => (i / DOTS) * Math.PI * 2 * car.slide - Math.PI / 2;
    for (let i = 0; i < count; i++) {
      r.line(x + Math.cos(at(i)) * (px - 2), y + Math.sin(at(i)) * (px - 2), x + Math.cos(at(i + 1)) * (px - 2), y + Math.sin(at(i + 1)) * (px - 2), width, color);
    }
    if (gold) r.circle(x, y, px + 8, PAINT.white, { stroke: 3 });
  }
  const knob = Math.max(-px, Math.min(px, pull));
  r.circle(x + knob, y, 26, gold ? PAINT.ink : SHADE);
  r.circle(x + knob, y, 23, gold ? PAINT.gold : withAlpha(PAINT.white, 0.85));
  r.circle(x + knob, y, 23, PAINT.ink, { stroke: 2.5 });
}

export function drawPlace(r: Renderer, texts: Texts, descent: number, count: number, time: number): void {
  const { theme } = r;
  r.rect(8, 8, 126, 34, withAlpha(theme.raised, 0.92), { radius: 17 });
  r.text(texts.place(descent, count), 22, 25.5, 15, theme.textSecondary, { align: 'left', weight: 'bold' });
  r.text(texts.seconds(time), 122, 25.5, 17, theme.text, { align: 'right', weight: 'bold' });
}

const ROW = 30;

/** The times so far, the best one marked, and what to do now when there is something to do. */
export function drawTable(r: Renderer, texts: Texts, times: readonly number[], action: string | null): void {
  const { theme } = r;
  const width = 236;
  const height = 58 + times.length * ROW + (action ? 66 : 14);
  const left = (VIEW.width - width) / 2;
  const top = Math.max(50, VIEW.height * 0.4 - height / 2);
  const best = times.indexOf(Math.min(...times));
  r.rect(left, top, width, height, theme.raised, { radius: 20 });
  r.rect(left, top, width, height, theme.borderStrong, { radius: 20, stroke: 1.5 });
  r.text(texts.times, VIEW.width / 2, top + 28, 20, theme.text, { weight: 'bold' });
  times.forEach((time, i) => {
    const y = top + 48 + (i + 0.5) * ROW;
    const first = i === best && times.length > 1;
    if (first) r.rect(left + 14, y - ROW / 2 + 1, width - 28, ROW - 2, theme.accent, { radius: 10 });
    const ink = first ? theme.accentText : theme.text;
    r.text(texts.descent(i + 1), left + 34, y, 18, ink, { align: 'left' });
    r.text(texts.seconds(time), left + width - 34, y, 21, ink, { align: 'right', weight: 'bold' });
  });
  if (action) drawAction(r, action, top + height - 36);
}

/** A touch anywhere does it: this only says so. */
export function drawAction(r: Renderer, text: string, y: number): void {
  const { theme } = r;
  const width = Math.max(180, r.measureText(text, 17, { weight: 'bold' }) + 36);
  r.rect((VIEW.width - width) / 2, y - 22, width, 44, theme.accent, { radius: 22 });
  r.text(text, VIEW.width / 2, y, 17, theme.accentText, { weight: 'bold' });
}
