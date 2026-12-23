/** What a title draws: a function by key, with the place of each step in it. */
import type { Rect } from '../core/contract';
import type { Color, Renderer } from '../gl/types';

/** The logical size of every picture. The page shows its middle: nothing to touch outside `SAFE`, and the drawing goes on around it. */
export const VIEW = { width: 360, height: 240 };
export const SAFE: Rect = { x: 14, y: 56, width: 332, height: 126 };
/** The least side of what is touched, in units: 44 CSS px on a phone of 360 px. */
export const LEAST = 44;

export interface Seen {
  has(id: string): boolean;
  /** Seconds since the scene opened. Reduced motion: a time when all that moves has settled. */
  readonly time: number;
  /** The thing that the hand moves or throws: where it is, and the way behind it. */
  readonly move?: { readonly x: number; readonly y: number; readonly trail: readonly (readonly [number, number])[]; readonly there: boolean };
}

export interface Picture {
  draw(r: Renderer, see: Seen): void;
  /** Touch areas by step, in reading order. Two steps with the same area follow each other: the page shows the last one offered. */
  spots?: Readonly<Record<string, Rect>>;
}

const RAYS = 40;
const OUT = 420;
/** The dark around a light: soft at its edge, the same everywhere else. */
export function drawDark(r: Renderer, x: number, y: number, radius: number, [red, green, blue]: Color, strength = 0.94) {
  const steps = 7;
  const ring = (from: number, to: number, alpha: number) => {
    for (let i = 0; i < RAYS; i++) {
      const [a, b] = [(i / RAYS) * Math.PI * 2, ((i + 1) / RAYS) * Math.PI * 2];
      const at = (angle: number, far: number) => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
      r.poly([...at(a, from), ...at(a, to), ...at(b, to), ...at(b, from)], [red, green, blue, alpha]);
    }
  };
  for (let i = 0; i < steps; i++) ring(radius * (0.72 + 0.07 * i), radius * (0.79 + 0.07 * i), strength * ((i + 0.5) / steps));
  ring(radius * (0.72 + 0.07 * steps), OUT, strength);
}
