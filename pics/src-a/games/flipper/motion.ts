/**
 * The motions of section 7.4 of docs/PINBALL.md, one pure function for each kind: from the seconds since the event to a pose. They start with the
 * event, in the same frame, and are over by themselves. A view with reduced motion never calls them with less than `ENDED`.
 */
import type { TableView } from './scenes/types';

export const ENDED = 1e9;
/** Seconds since the step `n` of a story was done, or -1. */
export const since = (view: Pick<TableView, 'told' | 'step' | 'since'>, n: number) =>
  (view.told >= 0 ? (n === 3 ? view.told : ENDED) : view.step > n ? (view.step === n + 1 ? view.since : ENDED) : -1);
const RAD = Math.PI / 180;

/** Seconds. */
export const TIME = { bumper: 0.16, sling: 0.09, target: 0.14, lie: 0.12, stand: 0.24, door: 0.2, open: 0.5, lamp: 0.25, sink: 0.12, reached: 0.4, spark: 0.45, push: 0.18, lost: 0.6, camera: 0.42 } as const;

/** Share of a motion that is still to come: 1 at the event, 0 once it is over. */
export const left = (age: number, time: number) => Math.max(0, 1 - age / time);
/** Slow at both ends. */
export const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
/** From 0 up to 1 and back to 0, once. */
export const arch = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t));
/** One swing, that begins at its largest and comes back to 0. */
const swing = (age: number, time: number) => left(age, time) * Math.cos(1.5 * Math.PI * Math.min(1, age / time));

/** Height of a bumper: 0.86, then 1.06, then 1. Its width does half of the opposite. */
export const squash = (age: number) => 1 - 0.14 * swing(age, TIME.bumper);
/** Angle of a target that was hit, backwards. */
export const tilt = (age: number) => 8 * RAD * swing(age, TIME.target);
/** Angle of a door that was hit. */
export const tremble = (age: number) => 4 * RAD * left(age, TIME.door) * Math.sin((4 * Math.PI * age) / TIME.door);
/** How far the ropes of a sling are bent. */
export const bend = (age: number) => 0.18 * left(age, TIME.sling);
/** How much of a target stands, from the seconds since it fell or came back: a small overshoot when it comes back. */
export const standing = (on: boolean, age: number) => {
  if (!on) return left(age, TIME.lie);
  const t = Math.min(1, age / TIME.stand) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
};
/** Light of a lamp that asks for a shot, from 0.7 to 1 in 1.2 s. */
export const breath = (time: number) => 0.85 + 0.15 * Math.cos((2 * Math.PI * time) / 1.2);
/** Place of the table that is pushed, in logical units. */
export const pushed = (age: number) => 4 * arch(age / TIME.push);

/** Seconds: from one step to the next, then to the end. */
const PASSES = 2.4;
/** What the end of the story waits for, before the end comes: a step that has just begun is over by then, five times faster. */
const REST = 0.5;

/** Where a story is, from 0 to 4: a whole number for each step, then 4 once it is told and the last one has been seen. A scenery changes with it. */
export function hour({ step, since, told }: Pick<TableView, 'step' | 'since' | 'told'>): number {
  const gone = step === 0 ? 0 : step - 1 + smooth((since + 4 * Math.max(0, told)) / PASSES);
  return told < 0 ? gone : gone + smooth((told - REST) / PASSES);
}
/** How much of the scenery of a step stands over the sea: one goes down before the next one comes up. The last one stays. */
export const stands = (now: number, step: number) => smooth(1.15 - 2.3 * Math.abs(Math.min(3, now) - step));
