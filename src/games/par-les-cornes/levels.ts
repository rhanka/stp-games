/** The three levels, and the first race of all. What these numbers do to a rival is in minds.ts. */
import type { RaceOptions } from './race';

export type Level = 'tranquille' | 'vif' | 'feroce';
/** Seconds before the snow when the board of a beginner comes round by itself, even under a thumb that still slides: measured, no fall left. */
export const CATCHES = 0.4;

export const LEVELS: Readonly<Record<Level, Required<Omit<RaceOptions, 'shut'>>>> = {
  tranquille: { skill: 0.2, near: -20, wait: 0.14, catches: CATCHES },
  vif: { skill: 0.38, near: 20, wait: 0.12, catches: 0 },
  feroce: { skill: 0.75, near: 90, wait: 0.06, catches: 0 },
};
/** The first race of all, whatever the level: everybody takes the U, the others are at their slowest and wait, the board of a beginner comes round by itself. */
export const FIRST: RaceOptions = { skill: 0, near: -20, wait: 0.14, catches: CATCHES, shut: 'tube' };
