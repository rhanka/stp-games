/**
 * What the game gives to its part, parts/histoires.ts, to make the stories with. The part imports nothing but types: a part that reached the
 * toys would have the build cut the shared 3D renderer in two, and every game in 3D would weigh more.
 */
import { ball, block, cone, createToy, eye, rod, smile, wheel } from '../../../gl3d/toys/toy';
import { bar, HALF, PLATE, range, TOYS, tyres } from '../art';
import { add, arc, bounce, done, ended, fret, give, joy, light, part, rider, scene, sway, turns } from '../stage';
import { things, tray } from '../words';
import { DOT } from './shared';
import { bird, start } from './start';
import type { Book } from '../book';

/** In a list, for its names would weigh more than all else here: every file reads it in this order. */
const kit = [add, arc, ball, bar, bird, block, bounce, cone, createToy, done, DOT, ended, eye, fret, give, HALF, joy, light, part, PLATE, range, rider, rod, scene, smile, sway, things, TOYS, tray, turns, tyres, wheel] as const;
export type Kit = typeof kit;
/** The default export of the part. */
export type MakeBook = (kit: Kit) => Book;

const made = new Map<MakeBook, Book>();
/** Every story: the three of the game, then those of the part, made once. */
export const whole = (make: MakeBook | undefined): readonly Book[] => {
  if (!make) return [];
  if (!made.has(make)) made.set(make, make(kit));
  return [start, made.get(make)!];
};
