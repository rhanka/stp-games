/** What a title draws: a function by key, with the place of each step in it. */
import type { Rect } from '../core/contract';
import type { Color, Renderer } from '../gl/types';

/** The logical size of every picture. The page shows its middle: nothing to touch outside `SAFE`, and the drawing goes on around it. */
export const VIEW = { width: 360, height: 240 };
export const SAFE: Rect = { x: 14, y: 56, width: 332, height: 126 };
/** The least side of what is touched, in units: 44 CSS px on a phone of 360 px. */
export const LEAST = 44;

/** Where the picture lies in a box of another shape, and how much larger it is there. */
export interface Frame { readonly left: number; readonly top: number; readonly zoom: number }
export const WHOLE: Frame = { left: 0, top: 0, zoom: 1 };

/** Of the height of the picture, what a wide screen may leave out above and below: the bar and the texts are there. */
const SEEN = 0.8;

/** In a wide box: as large as it can be with all that is touched in sight, and the drawing goes on all around. */
export function frameIn({ width, height }: { width: number; height: number }): Frame {
  const zoom = Math.min(Math.max(width / VIEW.width, height / VIEW.height), height / (VIEW.height * SEEN), width / SAFE.width);
  return { zoom, left: (width - VIEW.width * zoom) / 2, top: (height - VIEW.height * zoom) / 2 };
}

/** Of the width of a wide screen, what the sheet of a search takes at the right: narrative.css has the same. The picture is whole beside it. */
export const BESIDE = 0.36;
/** A small phone on its side: the texts of the place are beside the picture too. The same words as in narrative.css. */
export const LITTLE = '(max-height: 27em) and (min-aspect-ratio: 6/5)';

/** The outline of what is touched, in the same box. */
export function fieldIn({ zoom, left, top }: Frame): readonly number[] {
  const [x, y, right, bottom] = [left + SAFE.x * zoom, top + SAFE.y * zoom, left + (SAFE.x + SAFE.width) * zoom, top + (SAFE.y + SAFE.height) * zoom];
  return [x, y, right, y, right, bottom, x, bottom];
}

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
