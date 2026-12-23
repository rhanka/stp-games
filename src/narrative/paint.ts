/** Layers of a painted scene: skies, water, light and leaves, made of the flat shapes of the 2D renderer. */
import type { Color, Renderer } from '../gl/types';

/** The drawing goes on around the view, for the screens that are wider or higher than it. */
export const WORLD = { left: -150, right: 510, top: -70, bottom: 310 };

export const ink = (hex: string, alpha = 1): Color => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha];
};
export const blend = (a: Color, b: Color, share: number): Color =>
  [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share, a[3] + (b[3] - a[3]) * share];
export const faded = ([red, green, blue, alpha]: Color, share: number): Color => [red, green, blue, alpha * share];

/** Always the same numbers for one place of a drawing, from 0 to 1. */
export const grain = (index: number, seed = 1): number => {
  const wave = Math.sin(index * 127.1 + seed * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
};

type Stops = readonly (readonly [at: number, color: Color])[];
const colourAt = (stops: Stops, at: number): Color => {
  const next = stops.findIndex(([place]) => place >= at);
  if (next <= 0) return stops[next === 0 ? 0 : stops.length - 1][1];
  const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
  return blend(a, b, (at - from) / (to - from || 1));
};

/** From top to bottom. `stops` go from 0 to 1. */
export function shadeDown(r: Renderer, x: number, y: number, width: number, height: number, stops: Stops, bands = Math.ceil(height / 3)) {
  const step = height / bands;
  for (let i = 0; i < bands; i++) r.rect(x, y + i * step, width, step + (i < bands - 1 ? 0.6 : 0), colourAt(stops, (i + 0.5) / bands));
}

/** From left to right. */
export function shadeAcross(r: Renderer, x: number, y: number, width: number, height: number, stops: Stops, bands = Math.ceil(width / 3)) {
  const step = width / bands;
  for (let i = 0; i < bands; i++) r.rect(x + i * step, y, step + (i < bands - 1 ? 0.6 : 0), height, colourAt(stops, (i + 0.5) / bands));
}

/** Light in the air: strong in the middle, nothing at the edge. */
export function glow(r: Renderer, x: number, y: number, radius: number, color: Color, strength = 0.5) {
  const rings = 26;
  for (let i = 0; i < rings; i++) r.circle(x, y, radius * (1 - i / rings), faded(color, (strength / rings) * (0.5 + (1.5 * i) / rings)));
}

export function oval(r: Renderer, x: number, y: number, width: number, height: number, color: Color, tilt = 0) {
  const points: number[] = [];
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const [a, b] = [Math.cos(angle) * width, Math.sin(angle) * height];
    points.push(x + a * Math.cos(tilt) - b * Math.sin(tilt), y + a * Math.sin(tilt) + b * Math.cos(tilt));
  }
  r.poly(points, color);
}

/** A line through points, for a rope, a stem or a branch. `to`: its width at the end. */
export function strand(r: Renderer, points: readonly (readonly [number, number])[], width: number, color: Color, to = width) {
  for (let i = 1; i < points.length; i++) {
    r.line(...points[i - 1], ...points[i], width + ((to - width) * i) / points.length, color);
  }
}
/** A curve from one point to another, pulled towards a third one. */
export const bend = (from: readonly [number, number], pull: readonly [number, number], to: readonly [number, number], parts = 10): [number, number][] =>
  Array.from({ length: parts + 1 }, (_, i) => {
    const t = i / parts;
    const at = (axis: 0 | 1) => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * pull[axis] + t * t * to[axis];
    return [at(0), at(1)];
  });

/** A ridge of hills or of trees, dark at its foot. */
export function ridge(r: Renderer, y: number, height: number, seed: number, color: Color, foot: number, rough = 0) {
  const step = 6;
  const top = (x: number) => y - height * (0.5 + 0.28 * Math.sin(x * 0.011 + seed) + 0.17 * Math.sin(x * 0.029 + seed * 2.3) + rough * (grain(Math.round(x), seed) - 0.5));
  for (let x = WORLD.left; x < WORLD.right; x += step) r.poly([x, top(x), x + step + 0.4, top(x + step), x + step + 0.4, foot, x, foot], color);
}

export interface Lit { readonly x: number; readonly color: Color; readonly width?: number; readonly strength?: number }

/** Still water: the colours of the sky, streaks that move slowly, and the lights that it doubles. */
export function water(r: Renderer, top: number, stops: Stops, streak: Color, time: number, lights: readonly Lit[] = [], bottom = WORLD.bottom) {
  shadeDown(r, WORLD.left, top, WORLD.right - WORLD.left, bottom - top, stops);
  for (const { x, color, width = 9, strength = 0.5 } of lights) {
    for (let y = top + 2, i = 0; y < bottom; y += 4.5, i++) {
      const far = (y - top) / (bottom - top);
      const sway = Math.sin(time * 1.3 + i * 1.7 + x) * (1.5 + far * 7);
      const wide = width * (0.6 + 1.4 * far) * (0.65 + 0.35 * Math.sin(time * 0.9 + i * 2.4 + x));
      r.rect(x + sway - wide / 2, y, wide, 2.1, faded(color, strength * (1 - far * 0.8)), { radius: 1 });
    }
  }
  for (let i = 0; i < 74; i++) {
    const far = grain(i, 3) ** 1.5;
    const y = top + 3 + far * (bottom - top - 6);
    const x = WORLD.left + ((grain(i, 7) * 700 + time * (1.5 + far * 5)) % 660);
    r.rect(x, y, 8 + 34 * far * grain(i, 5) + 6, 0.7 + far * 0.9, faded(streak, 0.10 + 0.22 * grain(i, 9)), { radius: 0.5 });
  }
}

/** Boards seen from the side, with their joints and their veins. */
export function planks(r: Renderer, x: number, y: number, width: number, height: number, color: Color, count: number, upright = false) {
  const dark = blend(color, [0, 0, 0, 1], 0.45);
  for (let i = 0; i < count; i++) {
    const tone = blend(color, i % 2 ? dark : [1, 0.86, 0.66, 1], 0.05 + 0.10 * grain(i, x + y));
    const size = (upright ? width : height) / count;
    const [px, py, w, h] = upright ? [x + i * size, y, size, height] : [x, y + i * size, width, size];
    r.rect(px, py, w + 0.3, h + 0.3, tone);
    for (let vein = 0; vein < 3; vein++) {
      const at = 0.2 + 0.6 * grain(i * 3 + vein, 4);
      const [from, long] = [grain(i * 3 + vein, 6) * 0.6, 0.15 + 0.25 * grain(i * 3 + vein, 8)];
      if (upright) r.rect(px + size * at, py + h * from, 0.5, h * long, faded(dark, 0.4));
      else r.rect(px + w * from, py + size * at, w * long, 0.5, faded(dark, 0.4));
    }
    if (upright) r.rect(px + size - 0.7, py, 0.9, h, faded(dark, 0.8));
    else {
      r.rect(px, py + size - 0.7, w, 0.9, faded(dark, 0.85));
      r.rect(px, py, w, 0.6, [1, 0.9, 0.7, 0.10]);
    }
  }
}

/** Long thin leaves that hang and sway: a willow, seen from below or from afar. */
export function hanging(r: Renderer, x: number, y: number, width: number, length: number, count: number, color: Color, light: Color, time: number, seed = 1) {
  for (let i = 0; i < count; i++) {
    const at = x + (i / (count - 1 || 1)) * width;
    const long = length * (0.55 + 0.45 * grain(i, seed));
    const sway = Math.sin(time * 0.7 + i * 0.6) * (1 + long * 0.02);
    const tone = blend(color, light, grain(i, seed + 2) * 0.55);
    const stem = bend([at, y + 4 * grain(i, seed + 3)], [at + 2, y + long * 0.6], [at + sway + 4 * (grain(i, seed + 5) - 0.5), y + long], 5);
    strand(r, stem, 0.9, tone, 0.6);
    for (let leaf = 1; leaf < long / 5; leaf++) {
      const share = (leaf * 5) / long;
      const point = stem[Math.min(stem.length - 1, Math.round(share * (stem.length - 1)))];
      const side = leaf % 2 ? 1 : -1;
      const ly = y + long * share;
      r.poly([point[0], ly, point[0] + side * 2.4, ly + 2.2, point[0] + side * 1.6, ly + 6, point[0], ly + 3], tone);
    }
  }
}

/** A lantern of paper on its cord. `lit` from 0 to 1. */
export function lantern(r: Renderer, x: number, y: number, size: number, color: Color, lit: number) {
  if (lit > 0) glow(r, x, y, size * 5.5, [1, 0.72, 0.34, 1], 0.55 * lit);
  const body = blend(blend(color, [0.09, 0.11, 0.18, 1], 0.72), blend(color, [1, 0.88, 0.6, 1], 0.45), lit);
  oval(r, x, y, size, size * 1.18, body);
  if (lit > 0) oval(r, x, y + size * 0.1, size * 0.55, size * 0.7, [1, 0.95, 0.75, 0.75 * lit]);
  for (const share of [-0.55, 0, 0.55]) r.line(x + share * size, y - size * 0.95, x + share * size, y + size * 0.95, 0.4, [0.1, 0.05, 0, 0.35]);
  r.rect(x - size * 0.4, y - size * 1.3, size * 0.8, size * 0.24, [0.08, 0.06, 0.05, 1]);
  r.rect(x - size * 0.4, y + size * 1.06, size * 0.8, size * 0.24, [0.08, 0.06, 0.05, 1]);
}

/** What darkens the corners, so that the eye goes to the middle. */
export function vignette(r: Renderer, color: Color, strength = 0.55) {
  const { left, right, top, bottom } = WORLD;
  // Thin bands, each one a little lighter than the one before: no edge shows. The sides count from the view, what lies beyond is all dark.
  const steps = 30;
  for (let i = 0; i < steps; i++) {
    const tone = faded(color, strength * (1 - i / steps) ** 2);
    r.rect(left, i ? i * 2.6 : top, right - left, i ? 2.6 : -top + 2.6, faded(tone, 0.8));
    r.rect(left, 240 - i * 2.6, right - left, i ? 2.6 : bottom - 240, tone);
    r.rect(i ? -34 + i * 4 : left, top, i ? 4 : -30 - left, bottom - top, tone);
    r.rect(i ? 390 - i * 4 : 390, top, i ? 4 : right - 390, bottom - top, tone);
  }
}
