/** What is written over the race: the horns with the place, the time, the speed, the line of the five riders, the words of the moment, the board at the finish. */
import { readable } from '../../gl/readable';
import type { Color, Renderer } from '../../gl/types';
import { type Race, speedOf } from './race';
import { clamp } from './ribbon';
import type { RiderId } from './riders';
import { texts } from './texts';

const rgb = (hex: number, a = 1): Color => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a];
/** Every word is white on its own dark edge, or dark on white: the snow and the sky behind never decide. */
export const INK = { white: rgb(0xffffff), edge: rgb(0x1b0f45), paper: rgb(0xffffff), print: rgb(0x2a1766), panel: rgb(0x170f3d, .9), gold: rgb(0xffd23f), horn: rgb(0xffb92e), full: rgb(0xff4f8f), bed: rgb(0x170f3d, .6) } as const;
export const DOTS: Readonly<Record<RiderId, Color>> = { sacha: rgb(0x8f3fb0), tonnerre: rgb(0x12795a), plume: rgb(0x19c6c9), banquise: rgb(0x8fd4ff), tuba: rgb(0xff3d8f) };

/** The left horn in a box of 200 by 92: its outer side and its inner side, from the root to the tip. */
const HORN = (() => {
  const curve = (points: readonly (readonly [number, number])[], count: number) => Array.from({ length: count }, (_, i) => {
    let p = points.map((q) => [...q]);
    const t = i / (count - 1);
    while (p.length > 1) p = p.slice(1).map((q, k) => [p[k][0] + (q[0] - p[k][0]) * t, p[k][1] + (q[1] - p[k][1]) * t]);
    return p[0] as [number, number];
  });
  const outer = [...curve([[84, 88], [46, 88], [14, 66], [12, 24]], 13), ...curve([[12, 24], [11, 14], [17, 4], [27, 2]], 6).slice(1)];
  const inner = [...curve([[86, 57], [50, 56], [50, 53], [39, 44]], 9), ...curve([[39, 44], [29, 36], [25, 23], [31, 9]], 9).slice(1), [29, 3] as [number, number]];
  return { outer, inner };
})();
/** The part of a convex outline that is under a height. */
function under(points: readonly (readonly [number, number])[], top: number): number[] {
  const out: number[] = [];
  points.forEach(([x, y], i) => {
    const [px, py] = points.at(i - 1)!;
    if ((py >= top) !== (y >= top)) { const t = (top - py) / (y - py); out.push(px + (x - px) * t, top); }
    if (y >= top) out.push(x, y);
  });
  return out;
}

export interface Shown {
  readonly seat: number;
  readonly note: { text: string; big: boolean; age: number };
  readonly tip: string;
  readonly best: number | undefined;
  readonly record: boolean;
  /** Seconds since the person has finished, or null. */
  readonly done: number | null;
  /** A lesson has the words of the page: the picture shows the horns only. */
  readonly lesson: boolean;
}

export function word(r: Renderer, text: string, x: number, y: number, size: number, color: Color = INK.white, align: 'left' | 'center' | 'right' = 'center') {
  const d = Math.max(1, size * .055);
  for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d * 2.2], [-d * .7, d * 1.4], [d * .7, d * 1.4]]) r.text(text, x + dx, y + dy, size, INK.edge, { align, weight: 'title' });
  r.text(text, x, y, size, color, { align, weight: 'title' });
}
/** Two lines at most, of about the same length, as large as they fit. */
function wrapped(r: Renderer, text: string, size: number, wide: number): { lines: string[]; size: number } {
  const width = (t: string) => r.measureText(t, size, { weight: 'title' });
  if (width(text) <= wide) return { lines: [text], size };
  const words = text.split(' ');
  let best = [text], least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], long = Math.max(...two.map(width));
    if (long < least) { least = long; best = two; }
  }
  const long = Math.max(...best.map(width));
  return { lines: best, size: size * Math.min(1, wide / long) };
}

export function drawHud(r: Renderer, race: Race, { seat, note, tip, best, record, done, lesson }: Shown, box: { width: number; height: number; over?: { left: number; right: number } }, top: number, clockNow: number) {
  const me = race.riders[seat], middle = box.width / 2, flat = box.width > box.height, calm = r.reducedMotion;
  // A blast lights the sides of the picture.
  if (me.boost > 0 && !calm) {
    const k = Math.min(1, me.boost * 3) * (me.flame > 0 ? .3 : .2), tint = me.flame > 0 ? 0xff5f9a : 0xffc04a;
    for (const side of [0, 1]) r.circle(side * box.width, box.height * .55, box.height * .42, rgb(tint, k), { halo: true });
  }
  // The horns: three rings, filled from the root; whole, they beat.
  const wide = flat ? 150 : 158, k = wide / 200, x0 = middle - wide / 2, y0 = top + 4, full = me.gauge >= .99;
  const beat = full && !calm ? .5 + .5 * Math.sin(clockNow * 12) : 1, lit: Color = full ? [INK.full[0], INK.full[1] + .35 * beat * (1 - INK.full[1]), INK.full[2] * (1 - .25 * beat), 1] : INK.horn;
  const level = 90 - 88 * clamp(me.gauge, 0, 1);
  const count = HORN.inner.length - 1, at = (points: readonly (readonly [number, number])[], i: number) => points[Math.round(i / count * (points.length - 1))];
  for (const mirror of [false, true]) {
    const X = (x: number) => x0 + (mirror ? 200 - x : x) * k, Y = (y: number) => y0 + y * k;
    const fit = (flatList: readonly number[]) => flatList.map((v, i) => (i % 2 ? Y(v) : X(v)));
    for (let i = 0; i < count; i++) {
      const quad = [at(HORN.outer, i), at(HORN.outer, i + 1), at(HORN.inner, i + 1), at(HORN.inner, i)];
      r.poly(fit(quad.flat()), INK.bed);
      const wet = under(quad, level);
      if (wet.length >= 6) r.poly(fit(wet), lit);
    }
    for (const t of [1, 2]) { const y = 90 - 88 * t / 3, row = (side: readonly (readonly [number, number])[]) => side.reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a)); const [a, b] = [row(HORN.outer), row(HORN.inner)]; r.line(X(a[0]), Y(y), X(b[0]), Y(y), 1.6, [1, 1, 1, .8]); }
    const line = [...HORN.outer, ...[...HORN.inner].reverse(), HORN.outer[0]];
    for (let i = 1; i < line.length; i++) r.line(X(line[i - 1][0]), Y(line[i - 1][1]), X(line[i][0]), Y(line[i][1]), 2.4, INK.white);
  }
  if (lesson) return;
  word(r, texts.places[me.rank], middle, y0 + 25, 29);
  // On a flat screen the buttons of the page are in both corners: the numbers go under them.
  const left = top + (box.over?.left ?? 0), right = top + (box.over?.right ?? 0);
  // The moon may be behind them: they have a dark bed.
  const unit = readable(r, 12, 12), fast = readable(r, 25, 17);
  r.rect(box.width - 20 - fast * 2.05, right, fast * 2.05 + 14, 48, INK.bed, { radius: 12 });
  word(r, texts.clock(me.finish ?? race.time), 14, left + 16, readable(r, 20, 15), INK.white, 'left');
  word(r, String(Math.round(speedOf(me) * 3.6)), box.width - 14, right + 16, fast, INK.white, 'right');
  word(r, texts.unit, box.width - 14, right + 37, unit, INK.white, 'right');
  // The five on the run.
  const from = left + 48 + (flat ? 0 : 18), long = Math.min(box.height * .36, 210, box.height - from - 24);
  r.line(20, from, 20, from + long, 4, [1, 1, 1, .6]);
  const spot = (s: number) => from + long * clamp(s / race.track.length, 0, 1);
  race.riders.forEach((o, i) => { if (i !== seat) { r.circle(20, spot(o.s), 7, INK.edge); r.circle(20, spot(o.s), 5.5, DOTS[o.id]); } });
  r.circle(20, spot(me.s), 11, INK.edge); r.circle(20, spot(me.s), 9.5, INK.white); r.circle(20, spot(me.s), 6.5, DOTS[me.id]);

  if (done !== null) { board(r, race, seat, box, top, best, record); return; }
  if (note.text && note.age < 1.7) {
    const pop = calm ? 1 : 1 + .35 * Math.max(0, 1 - note.age / .14), fade = clamp((1.7 - note.age) / .3, 0, 1), { lines, size } = wrapped(r, note.text, note.big ? 31 : 22, box.width - 84);
    r.opacity(fade);
    lines.forEach((line, i) => word(r, line, middle, y0 + 92 * k + (flat ? 24 : 34) + i * size * 1.1, size * pop));
    r.opacity(1);
  }
  if (tip) {
    const size = readable(r, 17, 15), w = r.measureText(tip, size, { weight: 'label' }) + 30, y = flat ? top + 148 : Math.max(top + 178, box.height * .3);
    r.rect(middle - w / 2, y - 18, w, 36, INK.paper, { radius: 14 });
    r.text(tip, middle, y, size, INK.print, { weight: 'label' });
  }
}

/** The five, the person's line in gold. Who has arrived has a place and a time for good; the others have neither: they are still riding, in the order of the start. */
function board(r: Renderer, race: Race, seat: number, box: { width: number; height: number }, top: number, best: number | undefined, record: boolean) {
  const flat = box.width > box.height, w = Math.min(330, box.width - 40), x = (box.width - w) / 2, row = flat ? 30 : 36, y = top + (flat ? 84 : 116), h = row * 5 + 74;
  r.rect(x, y, w, h, INK.panel, { radius: 20 });
  r.text(race.riders[seat].rank ? texts.atFinish(texts.places[race.riders[seat].rank]) : texts.first, box.width / 2, y + 25, 23, INK.white, { weight: 'title' });
  const home = race.riders.filter((o) => o.finish !== null).sort((a, b) => a.rank - b.rank);
  for (const [i, o] of [...home, ...race.riders.filter((o) => o.finish === null)].entries()) {
    const mine = o === race.riders[seat], at = y + 46 + row * (i + .5), color = mine ? INK.print : INK.white;
    if (mine) r.rect(x + 10, at - row / 2 + 1, w - 20, row - 2, INK.gold, { radius: 10 });
    if (o.finish !== null) r.text(texts.places[i], x + 22, at, 17, color, { align: 'left', weight: 'title' });
    r.circle(x + 72, at, 8, INK.white); r.circle(x + 72, at, 6.5, DOTS[o.id]);
    r.text(texts.riders[o.id], x + 90, at, 17, color, { align: 'left', weight: 'label' });
    r.text(o.finish === null ? texts.riding : texts.clock(o.finish), x + w - 22, at, 17, color, { align: 'right', weight: 'label' });
  }
  if (record || best) r.text(record ? texts.record : texts.best(texts.clock(best! / 100)), box.width / 2, y + h - 15, 15, record ? INK.gold : INK.white, { weight: 'label' });
}
