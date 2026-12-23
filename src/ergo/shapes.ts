/** Geometry and colours of recorded drawing calls, computed the way the fragment shader of the renderer does it. */
import type { DrawCall } from '../core/testing';
import type { Color, TextOptions } from '../gl/types';

export interface Box { left: number; top: number; right: number; bottom: number }

export interface Shape {
  /** Position in the list of calls: a higher one is drawn over a lower one. */
  index: number;
  method: 'rect' | 'circle' | 'line' | 'poly';
  color: Color;
  /** Width of the outline, 0 for a filled shape. */
  stroke: number;
  bounds: Box;
  center: { x: number; y: number };
  /** Shorter and longer side, before rotation. */
  short: number;
  long: number;
  /** Distance to the outer edge, negative inside. */
  distance(x: number, y: number): number;
}

export type Weight = NonNullable<TextOptions['weight']>;

/** Metrics of one line of text for a font size of 1. Ink positions start from the pen and the baseline. */
export interface TextMetrics {
  width: number;
  /** Ink, from the pen position. */
  left: number;
  right: number;
  /** Ink above and below the baseline. */
  top: number;
  bottom: number;
  /** Of the font: height of a capital, ascent and descent. */
  cap: number;
  ascent: number;
  descent: number;
}

export type MeasureText = (value: string, weight: Weight) => TextMetrics;

export interface TextBox {
  index: number;
  value: string;
  size: number;
  weight: Weight;
  color: Color;
  /** Box of the ink, not of the line. */
  box: Box;
}

function roundedBox(cx: number, cy: number, halfWidth: number, halfHeight: number, radius: number, rotation: number) {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const corner = Math.min(radius, halfWidth, halfHeight);
  const reachX = Math.abs(halfWidth * cos) + Math.abs(halfHeight * sin);
  const reachY = Math.abs(halfWidth * sin) + Math.abs(halfHeight * cos);
  return {
    center: { x: cx, y: cy },
    short: 2 * Math.min(halfWidth, halfHeight),
    long: 2 * Math.max(halfWidth, halfHeight),
    bounds: { left: cx - reachX, top: cy - reachY, right: cx + reachX, bottom: cy + reachY },
    distance(x: number, y: number) {
      const dx = x - cx;
      const dy = y - cy;
      const qx = Math.abs(dx * cos + dy * sin) - halfWidth + corner;
      const qy = Math.abs(dy * cos - dx * sin) - halfHeight + corner;
      return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - corner;
    },
  };
}

function polygon(points: readonly number[]) {
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  const bounds = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const center = { x: mean(xs), y: mean(ys) };
  const edges = xs.flatMap((x, i) => {
    const next = (i + 1) % xs.length;
    const length = Math.hypot(xs[next] - x, ys[next] - ys[i]);
    if (length === 0) return [];
    const nx = (ys[next] - ys[i]) / length;
    const ny = (x - xs[next]) / length;
    // The centre is inside a convex polygon, which gives the outer side in either winding order.
    const side = (center.x - x) * nx + (center.y - ys[i]) * ny > 0 ? -1 : 1;
    return [{ x, y: ys[i], nx: nx * side, ny: ny * side }];
  });
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  return {
    center,
    short: Math.min(width, height),
    long: Math.max(width, height),
    bounds,
    distance: (x: number, y: number) => Math.max(...edges.map((edge) => (x - edge.x) * edge.nx + (y - edge.y) * edge.ny)),
  };
}

/** Null for a text, a `clear` or a shape without area. */
export function toShape(call: DrawCall, index: number): Shape | null {
  if (call.method === 'rect') {
    const [x, y, width, height, color, options = {}] = call.args;
    if (width <= 0 || height <= 0) return null;
    const box = roundedBox(x + width / 2, y + height / 2, width / 2, height / 2, options.radius ?? 0, options.rotation ?? 0);
    return { index, method: 'rect', color, stroke: options.stroke ?? 0, ...box };
  }
  if (call.method === 'circle') {
    const [cx, cy, radius, color, options = {}] = call.args;
    if (radius <= 0) return null;
    return { index, method: 'circle', color, stroke: options.stroke ?? 0, ...roundedBox(cx, cy, radius, radius, radius, 0) };
  }
  if (call.method === 'line') {
    const [x1, y1, x2, y2, width, color] = call.args;
    if (width <= 0) return null;
    const half = width / 2;
    const reach = Math.hypot(x2 - x1, y2 - y1) / 2 + half;
    const box = roundedBox((x1 + x2) / 2, (y1 + y2) / 2, reach, half, half, Math.atan2(y2 - y1, x2 - x1));
    return { index, method: 'line', color, stroke: 0, ...box };
  }
  if (call.method === 'poly') {
    const [points, color] = call.args;
    const shape = polygon(points);
    return shape.short > 0 ? { index, method: 'poly', color, stroke: 0, ...shape } : null;
  }
  return null;
}

/** Null for a shape or a blank text. The position follows `GLRenderer.text`. */
export function toTextBox(call: DrawCall, index: number, measure: MeasureText): TextBox | null {
  if (call.method !== 'text') return null;
  const [value, x, y, size, color, options = {}] = call.args;
  if (!value.trim() || size <= 0) return null;
  const weight = options.weight ?? 'normal';
  const metrics = measure(value, weight);
  const { align = 'center', baseline = 'middle' } = options;
  const pen = align === 'left' ? x : x - metrics.width * size * (align === 'right' ? 1 : 0.5);
  const base = y + size * (baseline === 'top' ? metrics.ascent : baseline === 'bottom' ? -metrics.descent : metrics.cap / 2);
  const box = {
    left: pen + metrics.left * size,
    top: base - metrics.top * size,
    right: pen + metrics.right * size,
    bottom: base + metrics.bottom * size,
  };
  return { index, value, size, weight, color, box };
}

export function paints(shape: Shape, x: number, y: number): boolean {
  const { left, top, right, bottom } = shape.bounds;
  if (x < left || x > right || y < top || y > bottom) return false;
  const distance = shape.distance(x, y);
  return distance <= 0 && (shape.stroke === 0 || distance >= -shape.stroke);
}

/** True when the position is in the hole of an outline. */
export const frames = (shape: Shape, x: number, y: number): boolean => shape.stroke > 0 && shape.distance(x, y) < -shape.stroke;

export const grow = (box: Box, by: number): Box =>
  ({ left: box.left - by, top: box.top - by, right: box.right + by, bottom: box.bottom + by });

export const touches = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export const corners = (box: Box) =>
  [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]] as const;

/** Draws `color` over an opaque colour. */
export function over(under: Color, color: Color): Color {
  const alpha = color[3];
  const at = (i: 0 | 1 | 2) => under[i] + (color[i] - under[i]) * alpha;
  return [at(0), at(1), at(2), 1];
}

/** Largest difference between two channels, 0..1. */
export const difference = (a: Color, b: Color): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

function luminance(color: Color): number {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

/** WCAG contrast ratio of two opaque colours, 1..21. */
export function contrast(a: Color, b: Color): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

export const hex = (color: Color): string =>
  `#${color.slice(0, 3).map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
