/** What both views share: the colours, the size of the keeper, and where a sign stands. */
import type { Color } from '../../gl/types';
import type { Place } from './place';
import { floorUnder } from './reach';
import { STORM } from './storm';

/** The keeper is drawn larger than what can be hit: seen at first glance, and a near miss is a miss. */
export const LARGE = 1.18;
export const paint = (hex: string): Color => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, 1];
type Name = Exclude<keyof typeof STORM, 'name'>;
export const INK = Object.fromEntries(Object.entries(STORM).filter(([key]) => key !== 'name').map(([key, hex]) => [key, paint(hex)])) as Record<Name, Color>;

/** Where the mark of a sign stands: over the head of the ladder, or over the arm. It hides neither. */
export const markOf = (place: Place, first: number, last: number, row: number, ladder?: { x: number; top: number }): [number, number] => {
  const x = (first + last + 1) / 2;
  return ladder ? [ladder.x, ladder.top - 1.3] : [x, floorUnder(place, row, x) - 2.7];
};

export const blinks = (safe: number, time: number): boolean => safe > 0 && Math.sin(time * 22) > 0.3;
export const shade = ([r, g, b, a]: Color): Color => [r * 0.55, g * 0.55, b * 0.55, a];
