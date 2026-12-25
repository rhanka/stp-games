/**
 * Original piece set, built from circles, segments and convex polygons.
 * Coordinates are in hundredths of a square, centred on the square, y down.
 *
 * The two sides differ by more than their colour: White stands on a rounded foot marked with a ring,
 * Black on a wide angular foot marked with a diamond.
 */
import type { Color, Renderer, Theme } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, kindOf, type Kind } from './rules';

type Shape =
  | { circle: readonly [cx: number, cy: number, radius: number] }
  | { poly: readonly number[] }
  | { line: readonly [x1: number, y1: number, x2: number, y2: number, width: number] };

interface Drawing {
  /** Filled convex shapes. Their union, slightly grown, gives the outline. They overlap, so that no seam shows. */
  body: readonly Shape[];
  /** Drawn on top, in the outline colour. */
  details: readonly Shape[];
}

const DRAWINGS: Record<Kind, Drawing> = {
  [PAWN]: {
    body: [
      { poly: [-6, -8, 6, -8, 13, 29, -13, 29] },
      { circle: [0, -13, 12] },
    ],
    details: [],
  },
  [KNIGHT]: {
    body: [
      { poly: [-1, -29, 10, -25, 18, -12, 20, 4, 17, 29, 1, -3] },
      { poly: [1, -3, 18, -8, 17, 29, -15, 29, -9, 10] },
      { poly: [-1, -29, 3, -4, -14, 4, -23, 2, -26, -6, -14, -22] },
      { poly: [0, -26, 4, -41, 12, -23] },
    ],
    details: [
      { circle: [-6, -16, 3] },
      { line: [8, -14, 11, 2, 3] },
      { line: [11, 2, 10, 14, 3] },
      { line: [-20, -3, -15, -4, 2.5] },
    ],
  },
  [BISHOP]: {
    body: [
      { poly: [-6, 2, 6, 2, 13, 29, -13, 29] },
      { circle: [0, -11, 14] },
      { poly: [-12, -18, 0, -35, 12, -18] },
      { circle: [0, -36, 4.5] },
      { line: [-11, 6, 11, 6, 6] },
    ],
    details: [
      { line: [1, -9, 8, -20, 4] },
    ],
  },
  [ROOK]: {
    body: [
      { poly: [-12, -14, 12, -14, 15, 29, -15, 29] },
      { poly: [-20, -25, 20, -25, 17, -12, -17, -12] },
      { poly: [-20, -36, -10, -36, -10, -24, -20, -24] },
      { poly: [-5, -36, 5, -36, 5, -24, -5, -24] },
      { poly: [10, -36, 20, -36, 20, -24, 10, -24] },
    ],
    details: [
      { line: [-12, -10, 12, -10, 3] },
      { line: [0, 3, 0, 12, 5] },
    ],
  },
  [QUEEN]: {
    body: [
      { poly: [-17, 4, 17, 4, 14, 29, -14, 29] },
      { poly: [-16, 10, -29, -21, -4, 6] },
      { poly: [-14, 10, -14, -30, 4, 10] },
      { poly: [-10, 10, 0, -34, 10, 10] },
      { poly: [-4, 10, 14, -30, 14, 10] },
      { poly: [4, 6, 29, -21, 16, 10] },
      { circle: [-29, -22, 4.5] },
      { circle: [-14, -31, 4.5] },
      { circle: [0, -36, 4.5] },
      { circle: [14, -31, 4.5] },
      { circle: [29, -22, 4.5] },
    ],
    details: [
      { line: [-15, 11, 15, 11, 3] },
    ],
  },
  [KING]: {
    body: [
      { poly: [-12, 6, 12, 6, 15, 29, -15, 29] },
      { circle: [-12, -7, 12] },
      { circle: [12, -7, 12] },
      { poly: [-20, 1, 0, -20, 20, 1, 12, 10, -12, 10] },
      { line: [0, -39, 0, -14, 6] },
      { line: [-8, -31, 8, -31, 6] },
    ],
    details: [
      { line: [-13, 13, 13, 13, 3] },
      { line: [0, -11, 0, 6, 3] },
    ],
  },
};

const WHITE_FOOT: readonly Shape[] = [{ line: [-16, 32, 16, 32, 12] }];
const BLACK_FOOT: readonly Shape[] = [{ poly: [-20, 25, 20, 25, 26, 39, -26, 39] }];
const OUTLINE = 4.5;

const luminance = (color: Color): number => color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11;

/** The lightest and darkest colours of the theme, whichever mode is active. */
export function tones(theme: Theme): { light: Color; dark: Color } {
  const { text, background } = theme;
  return luminance(text) > luminance(background) ? { light: text, dark: background } : { light: background, dark: text };
}

function drawShape(r: Renderer, shape: Shape, cx: number, cy: number, scale: number, grow: number, color: Color): void {
  if ('circle' in shape) {
    const [x, y, radius] = shape.circle;
    r.circle(cx + x * scale, cy + y * scale, (radius + grow) * scale, color);
  } else if ('line' in shape) {
    const [x1, y1, x2, y2, width] = shape.line;
    r.line(cx + x1 * scale, cy + y1 * scale, cx + x2 * scale, cy + y2 * scale, (width + grow * 2) * scale, color);
  } else {
    const points = shape.poly.map((value, i) => (i % 2 ? cy : cx) + value * scale);
    r.poly(points, color);
    if (!grow) return;
    // Thick edges with round ends grow the polygon evenly.
    for (let i = 0; i < points.length; i += 2) {
      const next = (i + 2) % points.length;
      r.line(points[i], points[i + 1], points[next], points[next + 1], grow * 2 * scale, color);
    }
  }
}

/** Draws a signed piece centred on `cx`, `cy`, in a square of side `size`. */
export function drawPiece(r: Renderer, piece: number, cx: number, cy: number, size: number): void {
  const { light, dark } = tones(r.theme);
  const isWhite = piece > 0;
  const fill = isWhite ? light : dark;
  const outline = isWhite ? dark : light;
  const scale = size / 100;
  const { body, details } = DRAWINGS[kindOf(piece)];
  const foot = isWhite ? WHITE_FOOT : BLACK_FOOT;
  r.rect(cx - 30 * scale, cy + 30 * scale, 62 * scale, 16 * scale, woodsOf(r.theme).shades[1], { radius: 8 * scale });
  for (const shapes of [body, foot]) for (const shape of shapes) drawShape(r, shape, cx, cy, scale, OUTLINE, outline);
  for (const shapes of [body, foot]) for (const shape of shapes) drawShape(r, shape, cx, cy, scale, 0, fill);
  for (const shape of details) drawShape(r, shape, cx, cy, scale, 0, outline);
  if (isWhite) {
    r.circle(cx, cy + 32 * scale, 3.5 * scale, outline);
  } else {
    const y = cy + 32 * scale;
    r.poly([cx, y - 5 * scale, cx + 8 * scale, y, cx, y + 5 * scale, cx - 8 * scale, y], outline);
  }
}
