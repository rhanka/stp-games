/**
 * What is printed on a card, as flat shapes: the 3D renderer has no pictures, and shapes stay sharp at any size. The calls are those of the
 * 2D renderer, so that a game draws both views with the same function. What is drawn later lies a hair above what it covers.
 */
import type { Color, Renderer } from '../../gl/types';
import { type Point2, triangulate } from '../faces';
import type { Mesh } from '../shapes';
import { soup } from '../surfaces';
import type { Renderer3D } from '../types';
import { rounded } from './card';

/** The part of the 2D renderer that a face may use. */
export type Pen<Theme = Renderer['theme']> = Pick<Renderer, 'circle' | 'rect' | 'line' | 'poly'> & { readonly theme: Theme };

/** Outlines of the characters that a game prints, by character: made by `docs/design/fonts/outlines.mjs`, which explains them. */
export type Letters = Readonly<Record<string, string>>;

const STEPS = 84;
const FOOT = 19;
/** Of a small letter without a tail, as a share of the size: a word is centred on it. */
const X_HEIGHT = 0.5;
const valueOf = (text: string, at: number) => {
  const code = text.charCodeAt(at);
  return code - (code > 92 ? 41 : 40);
};

interface Glyph { advance: number; contours: { points: Point2[]; hole: boolean }[] }
const areaOf = (points: readonly Point2[]) => points.reduce((sum, [x, y], i) => {
  const [nextX, nextY] = points[(i + 1) % points.length];
  return sum + x * nextY - nextX * y;
}, 0);

/** In ems, y up from the line of writing. The holes come last. */
export function readGlyph(text: string): Glyph {
  const contours = text.slice(1).split(' ').filter(Boolean).map((line) =>
    Array.from({ length: line.length / 2 }, (_, i): Point2 => [(valueOf(line, 2 * i) - 2) / STEPS, (valueOf(line, 2 * i + 1) - FOOT) / STEPS]));
  const areas = contours.map(areaOf);
  const way = Math.sign(areas.reduce((most, area) => (Math.abs(area) > Math.abs(most) ? area : most), 0));
  const all = contours.map((points, i) => ({ points: areas[i] > 0 ? points : [...points].reverse(), hole: Math.sign(areas[i]) !== way }));
  return { advance: valueOf(text, 0) / STEPS, contours: all.sort((a, b) => Number(a.hole) - Number(b.hole)) };
}

export interface Print<Theme> extends Pen<Theme> {
  /** Width of a word, for a size. */
  measure(word: string, size: number): number;
  /** Centred on `x`, `y`. */
  word(word: string, x: number, y: number, size: number, color: Color): void;
}

/** Of the cut that joins a hole to the outline around it, as a share of a side: nobody sees it. */
const CUT = 0.004;
/** An outline and its holes as one outline, cut from each hole to the nearest point of what is around it. */
export function openHoles(outline: readonly Point2[], holes: readonly (readonly Point2[])[]): Point2[] {
  const towards = ([x, y]: Point2, [toX, toY]: Point2): Point2 => [x + (toX - x) * CUT, y + (toY - y) * CUT];
  return holes.reduce<Point2[]>((around, hole) => {
    let [at, from, nearest] = [0, 0, Infinity];
    around.forEach(([x, y], i) => hole.forEach(([holeX, holeY], j) => {
      const away = Math.hypot(x - holeX, y - holeY);
      if (away < nearest) [at, from, nearest] = [i, j, away];
    }));
    // The hole goes the other way round.
    const inside = hole.map((_, i) => hole[(from - i + hole.length) % hole.length]);
    return [
      ...around.slice(0, at + 1), ...inside, towards(inside[0], inside[inside.length - 1]),
      towards(around[at], around[(at + 1) % around.length]), ...around.slice(at + 1),
    ];
  }, [...outline]);
}

/** Sides of a circle, for a radius in the units of the drawing. */
const sidesOf = (radius: number) => Math.max(10, Math.min(28, Math.round(7 + radius * 1.1)));
const around = (cx: number, cy: number, radius: number, sides: number, from = 0, share = 1): Point2[] =>
  Array.from({ length: share < 1 ? sides + 1 : sides }, (_, i) => {
    const angle = from + (i / sides) * 2 * Math.PI * share;
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  });

/** Between a shape and the one that it covers, in metres. */
export const LAYER = 0.0022;

/** All the shapes of one colour. */
export interface Printed { readonly mesh: Mesh; readonly color: Color }

/**
 * Prints `draw` on the plane y = 0 of the group. Its units are those of a card `width` wide, `size` metres on the table, with the origin
 * in its middle, y towards its foot.
 */
export function print<Theme>(r3: Renderer3D, theme: Theme, letters: Letters, width: number, size: number, draw: (pen: Print<Theme>) => void): void {
  for (const { mesh, color } of prints(theme, letters, width, size, draw)) r3.mesh(mesh, 0, 0, 0, color);
}

/** The same shapes, to keep and to show many times: one mesh for each colour. */
export function prints<Theme>(theme: Theme, letters: Letters, width: number, size: number, draw: (pen: Print<Theme>) => void): Printed[] {
  const unit = size / width;
  const inks = new Map<string, { color: Color; points: number[]; indices: number[] }>();
  const covered: { left: number; top: number; right: number; bottom: number; layer: number }[] = [];
  /** A shape without a hole, cut in triangles, on the first layer above all that it may cover. */
  const put = (points: readonly Point2[], triangles: readonly (readonly [number, number, number])[], color: Color) => {
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys), layer: 1 };
    for (const other of covered) {
      if (other.right > box.left && other.left < box.right && other.bottom > box.top && other.top < box.bottom) box.layer = Math.max(box.layer, other.layer + 1);
    }
    covered.push(box);
    const key = color.join();
    let ink = inks.get(key);
    if (!ink) inks.set(key, (ink = { color, points: [], indices: [] }));
    const first = ink.points.length / 3;
    for (const [x, y] of points) ink.points.push(x * unit, box.layer * LAYER, y * unit);
    for (const [a, b, c] of triangles) {
      // Seen from above, whatever the way of the outline.
      const [[ax, ay], [bx, by], [cx, cy]] = [points[a], points[b], points[c]];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) > 1e-9) ink.indices.push(first + a, first + (area < 0 ? b : c), first + (area < 0 ? c : b));
    }
  };
  const fan = (points: readonly Point2[], color: Color) =>
    put(points, points.slice(2).map((_, i) => [0, i + 1, i + 2] as const), color);
  /** Between two outlines with the same number of points. */
  const ring = (outer: readonly Point2[], inner: readonly Point2[], color: Color) => {
    const count = outer.length;
    put([...outer, ...inner], outer.flatMap((_, i) => {
      const next = (i + 1) % count;
      return [[i, next, count + next], [i, count + next, count + i]] as const;
    }), color);
  };
  const glyphs = new Map<string, Glyph>();
  const glyphOf = (letter: string): Glyph => {
    let glyph = glyphs.get(letter);
    if (!glyph) {
      if (!letters[letter]) throw new Error(`print: no outline for ${letter}`);
      glyphs.set(letter, (glyph = readGlyph(letters[letter])));
    }
    return glyph;
  };
  const measure = (word: string, height: number) => [...word].reduce((sum, letter) => sum + glyphOf(letter).advance, 0) * height;

  draw({
    theme,
    circle(cx, cy, radius, color, { stroke } = {}) {
      const sides = sidesOf(radius);
      if (stroke) ring(around(cx, cy, radius, sides), around(cx, cy, Math.max(0, radius - stroke), sides), color);
      else fan(around(cx, cy, radius, sides), color);
    },
    rect(x, y, w, h, color, { radius = 0, rotation = 0, stroke } = {}) {
      const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
      const place = (points: Point2[]) => points.map(([px, py]): Point2 => [x + w / 2 + px * cos - py * sin, y + h / 2 + px * sin + py * cos]);
      const corner = Math.min(radius, w / 2, h / 2);
      const outer = place(rounded(w, h, corner));
      // The same number of points inside, down to a corner of nearly nothing.
      if (stroke) ring(outer, place(rounded(w - 2 * stroke, h - 2 * stroke, corner > 0 ? Math.max(1e-3, corner - stroke) : 0)), color);
      else fan(outer, color);
    },
    line(x1, y1, x2, y2, thick, color) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const sides = Math.max(3, Math.round(sidesOf(thick / 2) / 3));
      fan([...around(x2, y2, thick / 2, sides, angle - Math.PI / 2, 0.5), ...around(x1, y1, thick / 2, sides, angle + Math.PI / 2, 0.5)], color);
    },
    poly(points, color) {
      fan(Array.from({ length: points.length / 2 }, (_, i): Point2 => [points[2 * i], points[2 * i + 1]]), color);
    },
    measure,
    word(word, x, y, height, color) {
      let left = x - measure(word, height) / 2;
      const foot = y + (X_HEIGHT * height) / 2;
      for (const letter of word) {
        const { advance, contours } = glyphOf(letter);
        const holes = contours.filter(({ hole }) => hole).map(({ points }) => points);
        const outlines = contours.filter(({ hole }) => !hole).map(({ points }) => points);
        const largest = outlines.reduce((most, outline) => (Math.abs(areaOf(outline)) > Math.abs(areaOf(most)) ? outline : most));
        // An accent has no hole.
        outlines.forEach((outline) => {
          const points = outline === largest ? openHoles(outline, holes) : outline;
          put(points.map(([px, py]): Point2 => [left + px * height, foot - py * height]), triangulate(points), color);
        });
        left += advance * height;
      }
    },
  });
  return [...inks.values()].map(({ color, points, indices }) => ({ color, mesh: soup(points, points.map((_, i) => (i % 3 === 1 ? 1 : 0)), indices) }));
}
