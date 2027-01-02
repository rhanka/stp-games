/**
 * Where the journey of the third table is at each moment: the planet that turns, the light of its hour, the days that have passed, the train and the
 * steamer. Both views read it here, so that one can take the place of the other in the middle of a crossing.
 */
import { along, lerp, trackOf } from '../kit';
import { smooth } from '../motion';
import table from '../tables/eighty-days';
import type { Point } from '../tables/types';
import type { TableView } from './types';

export type Trip = Pick<TableView, 'time' | 'step' | 'since' | 'told' | 'age' | 'left' | 'riding'>;

/** Seconds: from one country to the next, and the train and the steamer that come back empty. */
const [TURN, BACK] = [3, 2.4];

/**
 * Quarters of the way round, from 0 to 4: London, India, the ocean, the snow, and London again. The last crossing of the ocean brings the snow. A story
 * that ends inside the last turn makes it five times faster from where it is: it is over in 0.6 s at most.
 */
export function way(view: Trip): number {
  const { step, since, told, time } = view;
  if (step === 0) return 0;
  const gone = smooth((since + 4 * Math.max(0, told)) / TURN);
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
export const day = (view: Trip) => Math.min(view.told >= 0 ? 79 : 80, 1 + Math.floor((79 * east(way(view))) / 360 + 0.01));

export const CROSSING = trackOf(table.parts.steamer.path as readonly Point[]);
/**
 * The way of the ball, so that of the wagon under it. The rails, with the engine, go straight on where it leaves them: they stay over a ball on the floor as
 * far as the wall, come down with the wagon, which passes over them, and go up again before the mouth of the quay.
 */
const RIDE = trackOf(table.parts.train.path as readonly Point[]);
export const TRACK = trackOf([...table.parts.train.path.slice(0, 7), [2.98, 0.9, 4.7], [2.83, 0.86, 5.6], [2.8, 0.68, 6.5], [2.76, 0.64, 7.3], [2.72, 0.93, 8.8]] as Point[]);
export const LINE = TRACK.points.filter((_, i) => TRACK.at[i] > 1.1);
/** Where the wagon waits, high enough for a ball to pass under it, where it stands for the ball that the station throws up, and where the engine stops. */
const [WAITS, STANDS, STOPS] = [2.6, 1.05, TRACK.at[TRACK.points.findIndex(([, , z]) => z > 6.7)]];
/** How far the wagon is on its way: it comes down beside the station, leaves as the ball falls in it, stays under it to the end, then comes back. */
export function train(view: Trip): number {
  const ball = view.riding('train');
  const called = view.age('station');
  return ball ? ball.s + STANDS * (1 - smooth(ball.wait / 0.9)) : lerp(lerp(RIDE.long, WAITS, smooth(view.age('train') / BACK)), STANDS, called < 3 ? smooth(called) : 0);
}
/** Writes the place and the angle of the wagon, or of the engine before it. */
export const car = (gone: number, engine: number, into: [number, number, number, number]) => (engine ? along(TRACK, Math.min(gone, STOPS) + 1.14, into) : along(RIDE, gone, into));
/** How much the wagon leans on its open end, from 0 to 1: under the ball that rolls out. */
export const tips = (view: Trip) => smooth(view.age('train') / 0.12) * smooth(1.3 - view.age('train') / 0.5);
export function steamer(view: Trip): number {
  const ball = view.riding('steamer');
  return CROSSING.long * (ball ? ball.s / ball.rail!.len : 1 - smooth(view.age('steamer') / BACK));
}
export const stamped = (view: Trip, id: string) => view.step > 0 || view.told >= 0 || view.left(id) === 0;
/** The sky of each quarter, from its top to its foot. */
export const SKIES = [['5a86b8', 'f0b48a', 'ffe2b0'], ['2f93c8', '8fd0dc', 'fdeec4'], ['463a7c', 'e0703c', 'ffc45e'], ['86a4c0', 'c9d9e6', 'f6f8fa'], ['0d1636', '26356a', '5a5a90']] as const;
