/** The five riders of the first race: how they go, then how each one thinks when the computer rides. Their clothes are in descent/crew.ts. */
export type RiderId = 'sacha' | 'tonnerre' | 'plume' | 'banquise' | 'tuba';

/** Shares around 1: top speed, turning, lightness in the air, speed of the figures, never more than a tenth from the middle; then kg, for the shoulder. */
export interface RiderSpec {
  readonly craft: 'board' | 'skis';
  readonly top: number;
  readonly turn: number;
  readonly air: number;
  readonly trick: number;
  readonly mass: number;
}
export const RIDERS: Readonly<Record<RiderId, RiderSpec>> = {
  sacha: { craft: 'board', top: 1, turn: 1.04, air: 1.02, trick: 1.02, mass: 66 },
  tonnerre: { craft: 'skis', top: 1.01, turn: 0.94, air: 0.98, trick: 0.95, mass: 92 },
  plume: { craft: 'board', top: 0.99, turn: 1.08, air: 1.09, trick: 1.04, mass: 54 },
  banquise: { craft: 'board', top: 1, turn: 0.92, air: 0.96, trick: 0.93, mass: 124 },
  tuba: { craft: 'skis', top: 1.005, turn: 1, air: 1, trick: 1.07, mass: 72 },
};
export const RIDER_IDS = Object.keys(RIDERS) as RiderId[];
export const isRider = (id: unknown): id is RiderId => typeof id === 'string' && Object.hasOwn(RIDERS, id);

/**
 * What a shoulder weighs: a third of the difference with the middle counts, so the heaviest moves the lightest 1.4 times as hard as the reverse,
 * not 2.3 times.
 */
export const weightOf = (id: RiderId): number => 70 + (RIDERS[id].mass - 70) * 0.33;

/**
 * A rival's own head, the same in every race: one recognises a rider by the way they ride. All from 0 to 1 but for `nerve`, which adds to the
 * skill of the level.
 */
export interface Temper {
  readonly nerve: number;
  /** How often they take the tunnel at the fork. */
  readonly tunnel: number;
  /** Of their figures: shares of flips and of grabs; the rest turns. */
  readonly flips: number;
  readonly grabs: number;
  /** How long they keep a figure going: who waits too long falls. */
  readonly bold: number;
  /** How late they let go at a lip. */
  readonly late: number;
  /** The gauge at which they blast, and how often they keep full horns for their signature. */
  readonly save: number;
  readonly show: number;
  /** How gladly they lean on a neighbour, and how much they wander across the run. */
  readonly shove: number;
  readonly wander: number;
}
export const TEMPERS: Readonly<Record<RiderId, Temper>> = {
  /** Steady, a bit of everything, and never the same way down twice. */
  sacha: { nerve: 0, tunnel: 0.45, flips: 0.35, grabs: 0.3, bold: 0.5, late: 0.35, save: 0.5, show: 0.4, shove: 0.35, wander: 0.5 },
  /** On time: early at every lip, one clean turn, a blast as soon as there is one. */
  tonnerre: { nerve: 0.01, tunnel: 0.65, flips: 0.1, grabs: 0.5, bold: 0.25, late: 0.05, save: 0.46, show: 0.15, shove: 0.5, wander: 0.15 },
  /** Lives in the U and in the air, keeps away from shoulders. */
  plume: { nerve: 0, tunnel: 0.15, flips: 0.4, grabs: 0.25, bold: 0.6, late: 0.3, save: 0.42, show: 0.3, shove: 0.05, wander: 0.55 },
  /** Straight on, rolls like a snowball, moves who stands in the way and is sorry. */
  banquise: { nerve: -0.02, tunnel: 0.4, flips: 0.5, grabs: 0.1, bold: 0.4, late: 0.6, save: 0.68, show: 0.3, shove: 0.75, wander: 0.2 },
  /** The show first: full horns wait for the signature more often than not. */
  tuba: { nerve: 0, tunnel: 0.35, flips: 0.3, grabs: 0.15, bold: 0.75, late: 0.5, save: 0.5, show: 0.6, shove: 0.25, wander: 0.65 },
};
