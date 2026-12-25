/** Where all is, in units of the view: the notes in the sky, the friends and the rope on the ground, and what is said under them. The whole view answers to a finger. */
import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 336, height: 494 };
/** Of the box on a screen held flat. */
export const WIDE = { height: 400 };

export interface Places {
  readonly width: number;
  readonly height: number;
  /** Units for a metre, then where the middle of the mat is. */
  readonly unit: number;
  readonly x: number;
  readonly ground: number;
  readonly score: Rect;
  readonly paper: Rect;
  /** Height of the letters. */
  readonly letters: number;
}
export const UPRIGHT: Places = {
  ...VIEW, unit: 69, x: 168, ground: 346, score: { x: 12, y: 34, width: 312, height: 104 }, paper: { x: 12, y: 412, width: 312, height: 66 }, letters: 17,
};
/** Metres between the outer sides of the two friends who turn the rope. */
export const SPAN = 4.8;
export function placesOf(shape?: GameShape): Places {
  if (!shape?.wide) return UPRIGHT;
  const { width, height, over } = shape;
  // On a phone on its side a letter takes more units, and the pieces of the page go further down at the left.
  const low = over.left > 0.35 * height;
  const wide = Math.min(440, low ? Math.max(290, width - 2 * (over.left + 8)) : width - 200);
  const said = Math.min(500, width - 24);
  const ground = height - 86;
  return {
    width, height, unit: Math.min((ground - 96) / 1.98, (width - 12) / SPAN), x: width / 2, ground,
    score: { x: (width - wide) / 2, y: 8, width: wide, height: 88 }, paper: { x: (width - said) / 2, y: height - 50, width: said, height: 44 }, letters: low ? 17 : 16,
  };
}
/** Around all that is played, x and y in turn. */
export function outlineOf({ x, unit, width, height }: Places): number[] {
  const half = Math.min(width, SPAN * unit) / 2;
  return [x - half, 0, x + half, 0, x + half, height, x - half, height];
}
