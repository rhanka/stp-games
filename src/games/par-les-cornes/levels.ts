/** The three levels, and the first race of all. What these numbers do to a rival is in minds.ts. */
import type { RaceOptions } from './race';

export type Level = 'tranquille' | 'vif' | 'feroce';
export const LEVELS: Readonly<Record<Level, Required<Omit<RaceOptions, 'shut'>>>> = {
  tranquille: { skill: 0.2, near: -20, wait: 0.14 },
  vif: { skill: 0.38, near: 20, wait: 0.12 },
  feroce: { skill: 0.75, near: 90, wait: 0.06 },
};
/** The first race: everybody takes the U, and the others wait even behind. */
export const FIRST: RaceOptions = { skill: 0, near: -20, wait: 0.14, shut: 'tube' };
