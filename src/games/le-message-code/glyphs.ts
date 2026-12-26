import type { Color, Renderer } from '../../gl/types';

export type Stroke =
  | { readonly kind: 'line'; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number }
  | { readonly kind: 'dot'; readonly cx: number; readonly cy: number; readonly r: number }
  | { readonly kind: 'arc'; readonly cx: number; readonly cy: number; readonly r: number; readonly a0: number; readonly a1: number };

export const GLYPH_COUNT = 26;

const L = (x0: number, y0: number, x1: number, y1: number): Stroke => ({ kind: 'line', x0, y0, x1, y1 });
const C = (cx: number, cy: number, r: number): Stroke => ({ kind: 'circle', cx, cy, r });
const D = (cx: number, cy: number, r = 0.095): Stroke => ({ kind: 'dot', cx, cy, r });
const A = (cx: number, cy: number, r: number, a0: number, a1: number): Stroke => ({ kind: 'arc', cx, cy, r, a0, a1 });

/**
 * Twenty-six original geometric cipher signs defined in normalized [0, 1] x [0, 1] space.
 * None represents a letter, digit, religious emblem or trademark; each stays clear at 24 px in grey.
 */
export const GLYPHS: readonly (readonly Stroke[])[] = [
  // 0: double concentric ring
  [C(0.5, 0.5, 0.36), C(0.5, 0.5, 0.16)],
  // 1: twin vertical dots with mid bar
  [D(0.5, 0.2), L(0.24, 0.5, 0.76, 0.5), D(0.5, 0.8)],
  // 2: diagonal saltire with centre dot
  [L(0.2, 0.2, 0.8, 0.8), L(0.8, 0.2, 0.2, 0.8), D(0.5, 0.5, 0.11)],
  // 3: twin stacked waves
  [A(0.32, 0.34, 0.18, Math.PI, 0), A(0.68, 0.34, 0.18, 0, Math.PI), A(0.32, 0.68, 0.18, Math.PI, 0), A(0.68, 0.68, 0.18, 0, Math.PI)],
  // 4: three-prong trident fork
  [L(0.5, 0.86, 0.5, 0.22), L(0.22, 0.52, 0.78, 0.52), L(0.22, 0.52, 0.22, 0.2), L(0.78, 0.52, 0.78, 0.2)],
  // 5: curled hook with base dot
  [L(0.38, 0.82, 0.38, 0.32), A(0.56, 0.32, 0.18, Math.PI, 0.35), D(0.72, 0.8)],
  // 6: divided diamond
  [L(0.5, 0.14, 0.84, 0.5), L(0.84, 0.5, 0.5, 0.86), L(0.5, 0.86, 0.16, 0.5), L(0.16, 0.5, 0.5, 0.14), L(0.16, 0.5, 0.84, 0.5)],
  // 7: three dots triangle
  [D(0.5, 0.2, 0.105), D(0.22, 0.76, 0.105), D(0.78, 0.76, 0.105)],
  // 8: triple horizontal bars
  [L(0.18, 0.24, 0.82, 0.24), L(0.18, 0.5, 0.82, 0.5), L(0.18, 0.76, 0.82, 0.76)],
  // 9: double stacked up-chevron
  [L(0.18, 0.48, 0.5, 0.18), L(0.5, 0.18, 0.82, 0.48), L(0.18, 0.8, 0.5, 0.5), L(0.5, 0.5, 0.82, 0.8)],
  // 10: double stacked down-chevron
  [L(0.18, 0.2, 0.5, 0.5), L(0.5, 0.5, 0.82, 0.2), L(0.18, 0.52, 0.5, 0.82), L(0.5, 0.82, 0.82, 0.52)],
  // 11: capped hourglass
  [L(0.2, 0.18, 0.8, 0.18), L(0.2, 0.82, 0.8, 0.82), L(0.22, 0.18, 0.78, 0.82), L(0.78, 0.18, 0.22, 0.82)],
  // 12: bridge arch with lower dot
  [A(0.5, 0.56, 0.34, Math.PI, 0), L(0.16, 0.56, 0.16, 0.8), L(0.84, 0.56, 0.84, 0.8), D(0.5, 0.74)],
  // 13: open bowl with upper dot
  [A(0.5, 0.46, 0.34, 0, Math.PI), L(0.16, 0.46, 0.16, 0.24), L(0.84, 0.46, 0.84, 0.24), D(0.5, 0.26)],
  // 14: square with centre dot
  [L(0.18, 0.18, 0.82, 0.18), L(0.82, 0.18, 0.82, 0.82), L(0.82, 0.82, 0.18, 0.82), L(0.18, 0.82, 0.18, 0.18), D(0.5, 0.5, 0.11)],
  // 15: ring with centre dot
  [C(0.5, 0.5, 0.36), D(0.5, 0.5, 0.12)],
  // 16: diagonal slash with twin dots
  [L(0.2, 0.8, 0.8, 0.2), D(0.28, 0.28, 0.105), D(0.72, 0.72, 0.105)],
  // 17: hanging plumb pin
  [L(0.22, 0.2, 0.78, 0.2), L(0.5, 0.2, 0.5, 0.52), C(0.5, 0.69, 0.17)],
  // 18: right-facing comb with dot
  [L(0.24, 0.18, 0.24, 0.82), L(0.24, 0.22, 0.62, 0.22), L(0.24, 0.5, 0.72, 0.5), L(0.24, 0.78, 0.62, 0.78), D(0.8, 0.22)],
  // 19: left-facing comb with dot
  [L(0.76, 0.18, 0.76, 0.82), L(0.38, 0.22, 0.76, 0.22), L(0.28, 0.5, 0.76, 0.5), L(0.38, 0.78, 0.76, 0.78), D(0.2, 0.22)],
  // 20: stepped zigzag wave
  [L(0.14, 0.7, 0.32, 0.3), L(0.32, 0.3, 0.5, 0.7), L(0.5, 0.7, 0.68, 0.3), L(0.68, 0.3, 0.86, 0.7)],
  // 21: hollow triangle with inner dot
  [L(0.5, 0.16, 0.84, 0.8), L(0.84, 0.8, 0.16, 0.8), L(0.16, 0.8, 0.5, 0.16), D(0.5, 0.62, 0.1)],
  // 22: open tray box with upper dot
  [L(0.2, 0.28, 0.2, 0.8), L(0.2, 0.8, 0.8, 0.8), L(0.8, 0.8, 0.8, 0.28), D(0.5, 0.44, 0.11)],
  // 23: inverted open box with lower dot
  [L(0.2, 0.72, 0.2, 0.2), L(0.2, 0.2, 0.8, 0.2), L(0.8, 0.2, 0.8, 0.72), D(0.5, 0.56, 0.11)],
  // 24: bowtie with centre dot
  [L(0.18, 0.22, 0.18, 0.78), L(0.82, 0.22, 0.82, 0.78), L(0.18, 0.22, 0.82, 0.78), L(0.18, 0.78, 0.82, 0.22), D(0.5, 0.5, 0.1)],
  // 25: small ring on slanted stem with foot tick
  [C(0.32, 0.3, 0.16), L(0.44, 0.42, 0.78, 0.78), L(0.58, 0.78, 0.86, 0.78)],
];

const ARC_SEGS = 8;
/** One option for each width of stroke: a few of them, made once. */
const rings = new Map<number, { stroke: number }>();
const ringOf = (stroke: number) => {
  let ring = rings.get(stroke);
  if (!ring) rings.set(stroke, (ring = { stroke }));
  return ring;
};

export function glyphSignature(index: number): string {
  const strokes = GLYPHS[index];
  return strokes
    .map((s) => {
      if (s.kind === 'line') return `L${s.x0.toFixed(2)},${s.y0.toFixed(2)}-${s.x1.toFixed(2)},${s.y1.toFixed(2)}`;
      if (s.kind === 'circle') return `C${s.cx.toFixed(2)},${s.cy.toFixed(2)},${s.r.toFixed(2)}`;
      if (s.kind === 'dot') return `D${s.cx.toFixed(2)},${s.cy.toFixed(2)},${s.r.toFixed(2)}`;
      return `A${s.cx.toFixed(2)},${s.cy.toFixed(2)},${s.r.toFixed(2)},${s.a0.toFixed(2)}-${s.a1.toFixed(2)}`;
    })
    .join('|');
}

/**
 * Draws cipher sign `index` inside the square centred at (cx, cy) of side `size`.
 * When `pressColor` is given, a tiny offset stroke adds a stamped-in ink impression.
 */
export function drawGlyph2D(
  r: Renderer,
  index: number,
  cx: number,
  cy: number,
  size: number,
  color: Color,
  pressColor?: Color,
): void {
  const strokes = GLYPHS[index];
  if (!strokes) return;
  const x0 = cx - size / 2;
  const y0 = cy - size / 2;
  const sw = Math.max(1.6, size * 0.108);
  const drawPass = (ox: number, oy: number, col: Color, width: number) => {
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      if (s.kind === 'line') {
        r.line(x0 + s.x0 * size + ox, y0 + s.y0 * size + oy, x0 + s.x1 * size + ox, y0 + s.y1 * size + oy, width, col);
      } else if (s.kind === 'circle') {
        r.circle(x0 + s.cx * size + ox, y0 + s.cy * size + oy, s.r * size, col, ringOf(width));
      } else if (s.kind === 'dot') {
        r.circle(x0 + s.cx * size + ox, y0 + s.cy * size + oy, Math.max(1.5, s.r * size), col);
      } else {
        for (let k = 0; k < ARC_SEGS; k++) {
          const t0 = s.a0 + ((s.a1 - s.a0) * k) / ARC_SEGS;
          const t1 = s.a0 + ((s.a1 - s.a0) * (k + 1)) / ARC_SEGS;
          r.line(
            x0 + (s.cx + Math.cos(t0) * s.r) * size + ox,
            y0 + (s.cy + Math.sin(t0) * s.r) * size + oy,
            x0 + (s.cx + Math.cos(t1) * s.r) * size + ox,
            y0 + (s.cy + Math.sin(t1) * s.r) * size + oy,
            width,
            col,
          );
        }
      }
    }
  };
  if (pressColor) drawPass(0, Math.max(0.6, size * 0.035), pressColor, sw);
  drawPass(0, 0, color, sw);
}
