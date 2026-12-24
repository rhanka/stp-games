/**
 * Where the journey of the fourth table is at each moment: the hour, the great cup that turns over, the wind, the ship, the ram, the cloth. Both views
 * read it here, so that one can take the place of the other in the middle of a crossing.
 */
import { lerp, trackOf } from '../kit';
import { left, smooth } from '../motion';
import table from '../tables/odyssey';
import type { Point } from '../tables/types';
import { LOOM } from './odyssey.paint';
import type { TableView } from './types';

export type Trip = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'left' | 'riding' | 'on' | 'ball'>;

/** Seconds: from one step to the next, the ship and the ram that come back, the dawn. */
const [TURN, BACK, HOME, DAWN] = [2.4, 2.6, 1.8, 2.4];
/** What the end of the story waits for, before the dawn comes: a step that has just begun is over by then, five times faster. */
const REST = 0.5;

/** From 0 to 4: the day, the cave, the strait, the evening of Ithaca, then the dawn once the story is told. */
export function hour({ step, since, told }: Trip): number {
  const gone = step === 0 ? 0 : step - 1 + smooth((since + 4 * Math.max(0, told)) / TURN);
  return told < 0 ? gone : gone + smooth((told - REST) / DAWN);
}
/** The great cup turns over as a coin, half a turn for each step: which face is seen, and its angle, 0 when it looks at the player. */
export const faceOf = (now: number) => Math.min(4, Math.round(now));
export const flip = (now: number) => (now - Math.round(now)) * Math.PI;
/** How much of the scenery of a step stands over the sea: one goes down before the next one comes up. That of Ithaca stays. */
export const stands = (now: number, step: number) => smooth(1.15 - 2.3 * Math.abs(Math.min(3, now) - step));

const GUST = table.story[1].gust!.every;
/** From -1, to the left, to 1. It lies down 0.4 s before it turns, and what it pushes stands straight: a player learns to wait for it. */
export function wind(view: Trip): number {
  const way = view.on('west') ? 1 : view.on('east') ? -1 : 0;
  if (way === 0 || view.time === 0) return way;
  const all = Math.ceil((GUST * 60) / view.pace) / 60;
  const phase = view.since % all;
  return way * smooth(phase / 0.35) * smooth((all - 0.4 - phase) / 0.3);
}

/** Where the bag and the dog are, x and z: behind the targets at both sides, which are the same on every table. */
export const [BAG, DOG] = [[-4.61, 11.96], [3.9, 11.62]];
export const CROSSING = trackOf(table.parts.ship.path as readonly Point[]);
export const WALK = trackOf(table.parts.ram.path as readonly Point[]);
/** How far the ship is on its way: under its ball to the end, then back to the plank. */
export function sailed(view: Trip): number {
  const ball = view.riding('ship');
  return CROSSING.long * (ball ? ball.s / ball.rail!.len : 1 - smooth(view.age('ship') / BACK));
}
/** The ram waits in the cave. It is there before the ball that has just come in can leave. */
export function walked(view: Trip): number {
  const ball = view.riding('ram');
  if (ball) return (WALK.long * ball.s) / ball.rail!.len;
  const called = view.age('cave');
  return WALK.long * (1 - smooth(view.age('ram') / HOME)) * (called < 3 ? 1 - smooth(called / 0.8) : 1);
}
/** The rock before the cave, from 0 to 1 once it has rolled up the hill. */
export const rolled = (view: Trip) => (view.on('rock') ? 0 : smooth(view.age('rock') / 0.7));
/** Rows of the cloth that are woven: a band of seven for each step. */
export const woven = (now: number) => Math.floor(lerp(0, LOOM.rows, Math.min(1, now / 4)) + 1e-6);
/** How wide the mouth of a rock is open while it sings. */
export const sings = (age: number) => left(age, 0.7) * (0.75 + 0.25 * Math.cos(age * 40));
/** What the eye looks at: a place on the cup, of radius 1. It looks away while the ram goes out, then for the ball again. */
export function looks(view: Trip, into: [number, number]) {
  const out = view.riding('ram');
  const ball = view.time ? view.ball() : undefined;
  into[0] = out ? 0.3 * Math.sin(view.time * 1.6) : ball ? Math.max(-1, Math.min(1, (ball.x + 0.4) / 4)) * 0.42 : 0;
  into[1] = out ? -0.1 : ball ? Math.min(1, Math.max(0, ball.z / 18)) * 0.13 : 0;
  return into;
}
/** The sky of each hour, from its top to its foot. */
export const SKIES = [['e9cf9f', 'f4e2bd', 'fdf3da'], ['1a1110', '3b1712', '8f3318'], ['14424c', '3c8288', 'bcdcc4'], ['a63d26', 'e8893a', 'ffd98a'], ['e58f9c', 'f9c3b4', 'fff0d6']] as const;
