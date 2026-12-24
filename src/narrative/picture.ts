/** What a title draws: a function by key, with the place of each step in it. */
import type { Rect } from '../core/contract';
import type { Renderer } from '../gl/types';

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

/** CSS px on such a phone: under the bar of the page, and the foot of two lines, the places then the bag. The same foot as in narrative.css. */
const [BAR, FOOT] = [62, 118];

/** On such a phone, whose box has `unit` units for one CSS px: all that is touched lies between the bar and the foot, beside the texts. */
export function frameAbove({ width, height }: { width: number; height: number }, unit: number): Frame {
  const wide = width * (1 - BESIDE);
  const zoom = Math.min(wide / SAFE.width, (height - (BAR + FOOT) * unit) / SAFE.height);
  // What is touched is in the middle of its room.
  return { zoom, left: (wide - VIEW.width * zoom) / 2, top: (height + (BAR - FOOT) * unit) / 2 - (SAFE.y + SAFE.height / 2) * zoom };
}

/** The outline of what is touched, in the same box. */
export function fieldIn({ zoom, left, top }: Frame): readonly number[] {
  const [x, y, right, bottom] = [left + SAFE.x * zoom, top + SAFE.y * zoom, left + (SAFE.x + SAFE.width) * zoom, top + (SAFE.y + SAFE.height) * zoom];
  return [x, y, right, y, right, bottom, x, bottom];
}

export interface Seen {
  has(id: string): boolean;
  /** The easy level of the story: a picture may have fewer things to count there. */
  readonly easy?: boolean;
  /** Seconds since the scene opened. Reduced motion: a time when all that moves has settled. */
  readonly time: number;
  /** The open weather: src/narrative/format.ts, `airs`. */
  readonly air?: string | null;
  /** The thing that the hand moves or throws: where it is, and the way behind it. */
  readonly move?: { readonly x: number; readonly y: number; readonly trail: readonly (readonly [number, number])[]; readonly there: boolean };
}

export interface Picture {
  draw(r: Renderer, see: Seen): void;
  /** Touch areas by step, in reading order. Two steps with the same area follow each other: the page shows the last one offered. */
  spots?: Readonly<Record<string, Rect>>;
}
