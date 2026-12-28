/**
 * Finds ergonomics defects in the drawing calls of one frame. Pure: it needs neither a DOM nor WebGL.
 * Lengths are judged at 360 x 640, the smallest supported screen, whatever the screen of the frame.
 * docs/ERGONOMICS.md describes the rules and their limits.
 */
import type { DrawCall } from '../core/testing';
import type { Color, Theme } from '../gl/types';
import {
  type Box, contrast, corners, difference, frames, grow, hex, type MeasureText, over, paints, type Shape, type TextBox, touches,
  toShape, toTextBox,
} from './shapes';

export type DefectKind = 'covered' | 'crossing' | 'overlap' | 'padding' | 'outside' | 'small' | 'contrast' | 'duplicate' | 'cut' | 'target' | 'shrink'
  | 'offscreen' | 'shape-contrast' | 'canvas-target';

/**
 * A person must look at these: a program cannot tell a meaningful shape from a decoration, nor a lost label from
 * the scenery of a scrolling world, nor what can be touched on the canvas.
 */
export const TO_REVIEW: ReadonlySet<DefectKind> = new Set(['offscreen', 'shape-contrast', 'canvas-target']);

export interface Defect {
  kind: DefectKind;
  /** The text concerned, or the method and the colour of a shape. */
  text: string;
  /** Position in logical units. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** What was measured, and the limit. */
  detail: string;
}

/** Texts that the shell shows around the canvas; null or empty when absent. */
export interface ShellTexts {
  title?: string | null;
  score?: string | null;
  status?: string | null;
  end?: string | null;
}

export interface Frame {
  view: { width: number; height: number };
  theme: Theme;
  calls: readonly DrawCall[];
  measure: MeasureText;
  shell?: ShellTexts;
  /** The box is the usable stage of a screen held upright (`meta.upright`): lengths are judged with its real scale. */
  upright?: boolean;
}

export interface Inspection {
  texts: TextBox[];
  defects: Defect[];
}

/** CSS px kept for the message, out of the canvas, on a stage higher than wide: ROOM in src/shell/placeBoard.ts. check.test.ts compares them. */
export const MESSAGE_ROOM = 52;
/** CSS px left for the canvas by the shell at 360 x 640, during a round. A browser test compares it with the page. */
export const PHONE_STAGE = { width: 336, height: 556 - MESSAGE_ROOM };

export const LIMITS = {
  padding: 4, // CSS px
  textSize: 12, // CSS px
  textContrast: 4.5,
  largeTextContrast: 3,
  shapeContrast: 3,
  target: 44, // CSS px
  /** Share of its surface that the board has to keep at the end of a round: a little over half, so that a board cut by half is always caught. */
  endArea: 0.55,
  /** Smaller contacts, in square CSS px, are smoothing or rounding. */
  contact: 3,
} as const;

/**
 * CSS px per logical unit at 360 x 640. Upright: the shape really given there (`placeUpright` on the phone stage,
 * `src/shell/placeBoard.ts`), whose width in units is the box's, so one unit is the stage width over that width.
 */
export const phoneScale = (view: { width: number; height: number }, upright = false): number =>
  upright ? PHONE_STAGE.width / view.width : Math.min(PHONE_STAGE.width / view.width, PHONE_STAGE.height / view.height);

/** From this opacity a shape hides what is under it; below, it only tints it. */
const SOLID = 0.5;
/** Two colours closer than this look the same side by side. */
const SAME = 0.04;
const solid = (shape: Shape) => shape.color[3] >= SOLID;
const name = (shape: Shape) => `${shape.method} ${hex(shape.color)}`;

export function inspect({ view, theme, calls, measure, shell = {}, upright = false }: Frame): Inspection {
  const px = 1 / phoneScale(view, upright); // logical units per CSS px
  // A `clear` hides everything drawn before it.
  const start = calls.findLastIndex((call) => call.method === 'clear');
  const cleared = calls[start];
  const background: Color = (cleared?.method === 'clear' ? cleared.args[0] : undefined) ?? theme.background;
  const shapes: Shape[] = [];
  const texts: TextBox[] = [];
  for (let i = start + 1; i < calls.length; i++) {
    const shape = toShape(calls[i], i);
    if (shape && shape.color[3] > 0) shapes.push(shape);
    const text = toTextBox(calls[i], i, measure);
    if (text && text.color[3] >= 0.1) texts.push(text);
  }

  const paint = (list: readonly Shape[], x: number, y: number, under: Color = background) =>
    list.reduce((color, shape) => (paints(shape, x, y) ? over(color, shape.color) : color), under);
  const defects: Defect[] = [];
  const report = (kind: DefectKind, text: string, box: Box, detail: string) => {
    const round = (value: number) => Math.round(value * 10) / 10;
    defects.push({
      kind, text, detail,
      x: round(box.left), y: round(box.top), width: round(box.right - box.left), height: round(box.bottom - box.top),
    });
  };
  const area = (value: number) => `${Math.round(value)} px²`;

  const contexts = texts.map((text) => {
    const { box, index } = text;
    const near = shapes.filter((shape) => touches(shape.bounds, grow(box, (LIMITS.padding + 1) * px)));
    const earlier = near.filter((shape) => shape.index < index);
    const later = near.filter((shape) => shape.index > index);
    const center = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    // The topmost filled shape under the centre that is large enough to hold the text. A smaller one is decoration.
    const holder = earlier.findLast((shape) =>
      shape.stroke === 0 && solid(shape) && paints(shape, center.x, center.y)
      && shape.short >= height * 0.8 && shape.long >= width * 0.6);
    // A panel drawn over the text and its surroundings puts both in the background, on purpose.
    const tight = holder && holder.short * holder.long <= 4 * (width + 8 * px) * (height + 8 * px);
    const behind = later.some((shape) =>
      shape.stroke === 0 && solid(shape)
      && [...corners(grow(box, LIMITS.padding * px)), ...(tight ? corners(holder.bounds) : [])].every(([x, y]) => shape.distance(x, y) <= 0));
    return { text, earlier, later, center, holder, behind };
  });

  for (const { text, earlier, later, center, holder, behind } of contexts) {
    const { box, value } = text;
    if (behind) continue;

    if (!touches(box, { left: 0, top: 0, right: view.width, bottom: view.height })) {
      report('offscreen', value, box, '100 %');
      continue;
    }
    const out = Math.max(-box.left, -box.top, box.right - view.width, box.bottom - view.height) / px;
    if (out > 0.5) report('outside', value, box, `${out.toFixed(1)} px`);

    const size = text.size / px;
    if (size < LIMITS.textSize - 0.01) report('small', value, box, `${size.toFixed(1)} px, minimum ${LIMITS.textSize} px`);

    const duplicate = shownByShell(value, shell);
    if (duplicate) report('duplicate', value, box, duplicate);

    // One sample per square CSS px, half a pixel inside the box of the ink.
    const columns = Math.max(1, Math.round((box.right - box.left) / px - 1));
    const rows = Math.max(1, Math.round((box.bottom - box.top) / px - 1));
    const stepX = (box.right - box.left) / (columns + 1);
    const stepY = (box.bottom - box.top) / (rows + 1);
    const cell = (stepX * stepY) / (px * px);
    const ground = holder ? paint(earlier.filter((shape) => shape.index <= holder.index), center.x, center.y) : background;
    const contacts = { covered: new Map<Shape, number>(), crossing: new Map<Shape, number>(), overlap: new Map<Shape, number>() };
    const touch = (kind: keyof typeof contacts, shape: Shape) => contacts[kind].set(shape, (contacts[kind].get(shape) ?? 0) + cell);
    const solids = earlier.filter(solid);
    const covers = later.filter(solid);
    const tints = later.filter((shape) => !solid(shape));
    const backdrops = new Map<string, { count: number; ratio: number }>();
    let visible = 0;
    for (let row = 1; row <= rows; row++) {
      for (let column = 1; column <= columns; column++) {
        const x = box.left + column * stepX;
        const y = box.top + row * stepY;
        const cover = covers.findLast((shape) => paints(shape, x, y));
        if (cover) {
          touch('covered', cover);
          continue;
        }
        const under = paint(earlier, x, y);
        visible++;
        const key = hex(under);
        const backdrop = backdrops.get(key);
        if (backdrop) backdrop.count++;
        else {
          const ratio = contrast(paint(tints, x, y, under), paint(tints, x, y, over(under, text.color)));
          backdrops.set(key, { count: 1, ratio });
        }

        if (difference(under, ground) < SAME) continue;
        const top = solids.findLast((shape) => paints(shape, x, y));
        if (holder && holder.distance(x, y) > 0) touch('crossing', holder);
        else if (top && top !== holder) touch(frames(top, center.x, center.y) ? 'crossing' : 'overlap', top);
      }
    }

    for (const [kind, found] of Object.entries(contacts) as [keyof typeof contacts, Map<Shape, number>][]) {
      const total = [...found.values()].reduce((sum, value) => sum + value, 0);
      if (total < LIMITS.contact) continue;
      const [main] = [...found].sort((a, b) => b[1] - a[1])[0];
      report(kind, value, box, `${name(main)}, ${area(total)}`);
    }

    const crossed = [...contacts.crossing.values()].reduce((sum, value) => sum + value, 0) >= LIMITS.contact;
    if (!crossed) {
      const gap = padding(box, px, (x, y) => {
        if (holder && holder.distance(x, y) > 0) return difference(paint(earlier, x, y), ground) >= SAME ? holder : null;
        const frame = solids.findLast((shape) => paints(shape, x, y));
        return frame && frames(frame, center.x, center.y) && difference(paint(earlier, x, y), ground) >= SAME ? frame : null;
      });
      if (gap) report('padding', value, box, `${gap.distance.toFixed(1)} px, minimum ${LIMITS.padding} px, ${name(gap.shape)}`);
    }

    // A backdrop met by a few pixels of the text is a contact, not the ground it is read on.
    const ratio = Math.min(...[...backdrops.values()].filter(({ count }) => count >= visible * 0.1).map((backdrop) => backdrop.ratio));
    const large = size >= 24 || ((text.weight === 'bold' || text.weight === 'label') && size >= 18.66);
    const minimum = large ? LIMITS.largeTextContrast : LIMITS.textContrast;
    if (ratio < minimum - 0.005) report('contrast', value, box, `${ratio.toFixed(2)}:1, minimum ${minimum}:1`);
  }

  for (const [i, { text, behind }] of contexts.entries()) {
    if (behind) continue;
    for (const other of contexts.slice(i + 1)) {
      // The same text drawn twice is a shadow or an outline.
      if (other.behind || other.text.value === text.value) continue;
      const a = text.box;
      const b = other.text.box;
      const width = (Math.min(a.right, b.right) - Math.max(a.left, b.left)) / px;
      const height = (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) / px;
      if (width < 1 || height < 1 || width * height < LIMITS.contact) continue;
      report('covered', text.value, a, `« ${other.text.value} », ${area(width * height)}`);
    }
  }

  for (const low of paleShapes(shapes, texts, theme, background, view, px)) {
    report('shape-contrast', name(low.shape), low.shape.bounds,
      `${low.ratio.toFixed(2)}:1, minimum ${LIMITS.shapeContrast}:1${low.count > 1 ? `, × ${low.count}` : ''}`);
  }
  for (const { name: what, box, side } of smallTargets(shapes, contexts)) {
    const size = side / px;
    if (size < LIMITS.target - 0.5) report('canvas-target', what, box, `${size.toFixed(1)} px, minimum ${LIMITS.target} px`);
  }
  return { texts, defects };
}

/** What looks like something to touch: the squares of a board, and the boxes that hold a label. */
function smallTargets(shapes: readonly Shape[], contexts: readonly { text: TextBox; holder?: Shape; behind: boolean }[]) {
  const found: { name: string; box: Box; side: number }[] = [];
  const labels = new Map<Shape, string>();
  for (const { text, holder, behind } of contexts) {
    if (behind || holder?.method !== 'rect' || holder.short > 3 * text.size) continue;
    labels.set(holder, labels.has(holder) ? `${labels.get(holder)} ${text.value}` : text.value);
  }
  for (const [shape, name] of labels) found.push({ name, box: shape.bounds, side: shape.short });

  // At least three rows and three columns of shapes of one size, at an even distance: a finger has the whole square, gap included.
  const sizes = new Map<string, Shape[]>();
  for (const shape of shapes) {
    if (shape.method !== 'rect' && shape.method !== 'circle') continue;
    const key = `${shape.method} ${Math.round(shape.short)} ${Math.round(shape.long)}`;
    sizes.set(key, [...(sizes.get(key) ?? []), shape]);
  }
  let least: { name: string; box: Box; side: number } | null = null;
  for (const same of sizes.values()) {
    if (same.length < 9) continue;
    const columns = steps(same.map(({ center }) => center.x));
    const rows = steps(same.map(({ center }) => center.y));
    if (!columns || !rows || same[0].long > 1.1 * Math.max(columns.step, rows.step)) continue;
    const side = Math.min(columns.step, rows.step);
    // Small marks on a board are not its squares: they fill less than half of the step.
    if (same[0].short < side / 2 || (least && least.side <= side)) continue;
    least = { name: `board of ${columns.count} x ${rows.count}`, box: same[0].bounds, side };
  }
  return least ? [...found, least] : found;
}

/** The even distance between positions, or null for fewer than three of them or an uneven one. */
function steps(values: number[]): { step: number; count: number } | null {
  const sorted = [...values].sort((a, b) => a - b).filter((value, i, all) => i === 0 || value - all[i - 1] > 0.5);
  if (sorted.length < 3) return null;
  const gaps = sorted.slice(1).map((value, i) => value - sorted[i]);
  const step = Math.min(...gaps);
  const even = gaps.every((gap) => Math.abs(gap / step - Math.round(gap / step)) < 0.08);
  return even ? { step, count: Math.round((sorted.at(-1)! - sorted[0]) / step) + 1 } : null;
}

/** Shortest way, under the limit, from the middle half of each side to an edge that `edgeAt` recognises. */
function padding(box: Box, px: number, edgeAt: (x: number, y: number) => Shape | null) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  for (let tenth = 1; tenth < LIMITS.padding * 10; tenth++) {
    const by = (tenth / 10) * px;
    // The corners are left out: a digit in a round badge has no ink there.
    for (const part of [0.25, 0.5, 0.75]) {
      const x = box.left + part * width;
      const y = box.top + part * height;
      const shape = edgeAt(x, box.top - by) ?? edgeAt(x, box.bottom + by) ?? edgeAt(box.left - by, y) ?? edgeAt(box.right + by, y);
      if (shape) return { distance: tenth / 10, shape };
    }
  }
  return null;
}

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').replace(/ ([:;,])/g, '$1').trim();
const sentences = (text: string) => plain(text).split(/[.!?…]+(?:\s|$)/).map((part) => part.trim()).filter(Boolean);

/** Which text of the shell already gives the information, or null. */
function shownByShell(value: string, { title, score, status, end }: ShellTexts): string | null {
  // One word is not enough: a status can name the picture that the player turned over.
  const own = sentences(value).filter((part) => part.includes(' '));
  const repeats = (text?: string | null) => Boolean(text) && sentences(text!).some((part) => own.includes(part));
  if (title && plain(title) === plain(value)) return `title: ${title}`;
  const points = score?.match(/\d+/)?.[0];
  if (points && /\bscore\b/.test(plain(value)) && value.match(/\d+/g)?.includes(points)) return `score: ${score}`;
  if (repeats(status)) return `status: ${status}`;
  if (repeats(end)) return `end: ${end}`;
  return null;
}

/** Shapes the size of a piece, an icon or a cursor that do not stand out from the ground, one entry per colour. */
function paleShapes(
  shapes: readonly Shape[], texts: readonly TextBox[], theme: Theme, background: Color, view: Frame['view'], px: number,
) {
  const quietColours = [background, theme.background, theme.surface, theme.raised, theme.border];
  const quiet = (shape: Shape) => quietColours.some((color) => difference(color, shape.color) < 0.01);
  const found = new Map<string, { shape: Shape; ratio: number; count: number }>();
  for (const shape of shapes) {
    if (!solid(shape) || quiet(shape) || shape.long < 8 * px || shape.long > 120 * px || shape.short < 1.5 * px) continue;
    const near = shapes.filter((other) => touches(other.bounds, grow(shape.bounds, 2 * px)));
    const look = (x: number, y: number) => ({
      color: near.reduce((color, other) => (paints(other, x, y) ? over(color, other.color) : color), background),
      top: near.findLast((other) => solid(other) && paints(other, x, y)),
    });
    const depth = Math.min(px, shape.short / 4, shape.stroke > 0 ? shape.stroke / 2 : Infinity);
    const ratios: number[] = [];
    for (let i = 0; i < 16; i++) {
      const dx = Math.cos((i * Math.PI) / 8);
      const dy = Math.sin((i * Math.PI) / 8);
      const reach = edge(shape, dx, dy);
      const inner = look(shape.center.x + dx * (reach - depth), shape.center.y + dy * (reach - depth));
      const x = shape.center.x + dx * (reach + 1.5 * px);
      const y = shape.center.y + dy * (reach + 1.5 * px);
      if (x < 0 || y < 0 || x > view.width || y > view.height) continue;
      const outer = look(x, y);
      // Only the visible part of the contour counts, and only against a ground: not a detail on a piece, nor the
      // next part of the same drawing.
      if (!inner.top || inner.top.index < shape.index || inner.top.long > shape.long * 1.1) continue;
      if (difference(inner.color, outer.color) < SAME) continue;
      const ground = !outer.top || quiet(outer.top) || outer.top.long > 120 * px
        || (outer.top.short >= shape.long && outer.top.short <= 2.5 * shape.long);
      if (ground) ratios.push(contrast(inner.color, outer.color));
    }
    const median = ratios.sort((a, b) => a - b)[ratios.length >> 1];
    if (ratios.length < 6 || median >= LIMITS.shapeContrast) continue;
    // A pale tile with a readable sign on it is recognised by the sign.
    const own = over(background, shape.color);
    const signed = (index: number, color: Color, x: number, y: number) =>
      index > shape.index && shape.distance(x, y) < 0 && contrast(own, over(own, color)) >= LIMITS.shapeContrast;
    if (texts.some(({ index, color, box }) => signed(index, color, (box.left + box.right) / 2, (box.top + box.bottom) / 2))) continue;
    if (near.some((other) => solid(other) && other.long <= shape.long && signed(other.index, other.color, other.center.x, other.center.y))) continue;
    const key = name(shape);
    const known = found.get(key);
    if (known) {
      known.count++;
      known.ratio = Math.min(known.ratio, median);
    } else {
      found.set(key, { shape, ratio: median, count: 1 });
    }
  }
  return found.values();
}

/** Distance from the centre to the outer edge in one direction. */
function edge(shape: Shape, dx: number, dy: number): number {
  let inside = 0;
  let outside = shape.long + shape.short;
  for (let i = 0; i < 16; i++) {
    const middle = (inside + outside) / 2;
    if (shape.distance(shape.center.x + dx * middle, shape.center.y + dy * middle) <= 0) inside = middle;
    else outside = middle;
  }
  return inside;
}
