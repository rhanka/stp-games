/**
 * Where the journey of the third table is at each moment: the planet that turns, the light of its hour, the days that have passed, the train and the
 * steamer. Both views read it here, so that one can take the place of the other in the middle of a crossing.
 */
import { lerp, trackOf } from '../kit';
import { left, smooth } from '../motion';
import table from '../tables/eighty-days';
import type { Point } from '../tables/types';
import type { TableView } from './types';

export type Trip = Pick<TableView, 'time' | 'step' | 'since' | 'told' | 'on' | 'age' | 'left' | 'riding'>;

/** Seconds: from one country to the next, and the train and the steamer that come back empty. */
const [TURN, BACK] = [3, 2.4];

/** Quarters of the way round, from 0 to 4: London, India, the ocean, the snow, and London again. The last crossing of the ocean brings the snow. */
export function way(view: Trip): number {
  const { step, since, told, time } = view;
  if (told >= 0) return 4;
  if (step === 0) return 0;
  const gone = smooth(since / TURN);
  if (step !== 2) return step - 1 + gone + (step > 2 ? 1 : 0);
  const count = view.left('steamer');
  const ball = count === 1 ? view.riding('steamer') : undefined;
  return 1 + gone + (count === 0 ? 1 : ball ? (time === 0 ? 1 : smooth(ball.wait / table.parts.steamer.ride)) : 0);
}
/** Degrees to the east of London, for each quarter. */
const EAST = [0, 106, 170, 256, 360] as const;
export const east = (quarters: number) => {
  const i = Math.min(3, Math.floor(quarters));
  return lerp(EAST[i], EAST[i + 1], quarters - i);
};
/** The leaves of the calendar: 1, 24, 57, 80. Then they count again: they went towards the sun, and one day is given back. */
export const day = (view: Trip) => (view.told >= 0 ? 79 : 1 + Math.floor((79 * east(way(view))) / 360 + 0.01));

export const CROSSING = trackOf(table.parts.steamer.path as readonly Point[]);
/** The rails go straight on where the wagon tips the ball out on its side. */
export const TRACK = trackOf([...table.parts.train.path.slice(0, 8), [3.1, 0.95, 6.6], [3.1, 0.95, 8.6]] as Point[]);
/** Where the wagon waits, high enough for a ball to pass under it, and where it stops. */
const [WAITS, STOPS] = [1.75, TRACK.at[TRACK.points.findIndex(([x, , z]) => x > 2.9 && z > 4.9)]];
/** How far the wagon of the train is on its way: it takes the ball along, then comes back. */
export function train(view: Trip): number {
  const ball = view.riding('train');
  return ball ? Math.min(STOPS, Math.max(WAITS, ball.s)) : lerp(STOPS, WAITS, smooth(view.age('train') / BACK));
}
/** How much the wagon leans, from 0 to 1. */
export function tips(view: Trip): number {
  const ball = view.riding('train');
  return ball ? smooth((ball.s - STOPS + 0.5) / 0.9) : left(view.age('train'), 0.5);
}
export function steamer(view: Trip): number {
  const ball = view.riding('steamer');
  return CROSSING.long * (ball ? ball.s / ball.rail!.len : 1 - smooth(view.age('steamer') / BACK));
}
export const stamped = (view: Trip, id: string) => view.step > 0 || view.told >= 0 || view.left(id) === 0;
/** The sky of each quarter, from its top to its foot. */
export const SKIES = [['5a86b8', 'f0b48a', 'ffe2b0'], ['2f93c8', '8fd0dc', 'fdeec4'], ['463a7c', 'e0703c', 'ffc45e'], ['86a4c0', 'c9d9e6', 'f6f8fa'], ['0d1636', '26356a', '5a5a90']] as const;
