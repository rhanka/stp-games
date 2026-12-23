/**
 * The thirty reefs, drawn by hand, five for each stage. Each one teaches one thing, told by `texts.ts` at the same index.
 *
 * c crab, e starfish, m jellyfish, p fish, t turtle, o urchin, # clam, . free place. Odd rows have six places. A clam never hangs on the
 * reef itself: it falls with what holds it, so a reef without creatures is always empty.
 */
import type { Current } from './rules';

export interface LevelPlan {
  rows: readonly string[];
  /** About the shots that the careful robot of the tests needs when luck is against it: the baskets come from it. */
  par: number;
  /** First creatures given, when the lesson needs them. The others are drawn. */
  first?: string;
  /** Shots at low tide, then at high tide. */
  tide?: { low: number; high: number };
  currents?: readonly Current[];
}

const RIGHT: Current = { top: 7.2, bottom: 9.6, push: 0.32 };
const LEFT: Current = { ...RIGHT, push: -0.32 };
const HIGH_RIGHT: Current = { top: 6.4, bottom: 7.9, push: 0.4 };
const LOW_LEFT: Current = { top: 8.3, bottom: 9.8, push: -0.4 };

export const LEVELS: readonly LevelPlan[] = [
  // 1. The cove: aim, pop, make things fall, exchange.
  { rows: ['. c c . e e .'], first: 'ce', par: 2 },
  { rows: ['p p . m . t t', ' p . m m . t'], first: 'ptm', par: 3 },
  { rows: ['. e e . t t .', ' . c . . p .', '. c p . p c .'], first: 'et', par: 3 },
  { rows: ['. m c c m . .', ' . m m m . .'], first: 'cmc', par: 2 },
  { rows: ['c c t t t p p', ' c m e e m p', '. . m p m . .', ' . . e c . .', '. . . t . . .'], first: 'tcpcp', par: 4 },
  // 2. The rebounds: the sides are friends.
  { rows: ['c c . t t . e', ' c . . t . e', '. . # t . . .', ' . # # . . .', '. # . # . . .'], first: 'ce', par: 5 },
  { rows: ['e . t t . m m', ' e . t . m m', '. . . t # . .', ' . . . # # .', '. . . # . # .'], first: 'me', par: 5 },
  { rows: ['p p . e e . t', ' p . e e . t', '. . # . # . t', ' . . # # . .'], first: 'ptpe', par: 4 },
  { rows: ['t t . c . m m', ' t . c c . m', '. . # . # . .', ' . # . . # .', '. . # . # . .'], first: 'ctm', par: 3 },
  { rows: ['o o t t t o o', ' o # t t # o', '. # p . p # .', ' . # . . # .'], first: 'to', par: 5 },
  // 3. The tide: it rises and falls every few shots.
  { rows: ['. e e t c c .', ' p e t t c p', '. p p . p p .'], tide: { low: 3, high: 2 }, par: 5 },
  { rows: ['t t c c c m m', ' t m c c t m', '. m p . p t .', ' . p . . p .', '. e . . . e .', ' e e . . e e'], first: 'ep', tide: { low: 3, high: 2 }, par: 6 },
  { rows: ['m m t o t p p', ' m t o o t p', '. e # . # e .', ' e # . . # e'], tide: { low: 3, high: 2 }, par: 15 },
  { rows: ['c e c e c e c', ' c e . . e c', '. c . . . e .', ' p p . . t t', '. p . . . t .'], tide: { low: 2, high: 1 }, par: 8 },
  { rows: ['t t m m m t t', ' # t p p t #', '. # e e e # .', ' . . e e . .', '. . # c # . .', ' . . c c . .'], tide: { low: 4, high: 2 }, par: 17 },
  // 4. The currents: they push every bubble sideways by the same amount.
  { rows: ['e e . t . c c', ' e . t t . c', '. m . . . m .', ' m . . . . m'], currents: [RIGHT], par: 6 },
  { rows: ['o m m t p p o', ' m . t t . p', '. # o . o # .', ' # o . . o #'], currents: [LEFT], par: 17 },
  { rows: ['t t e o o e t', ' t c c c c t', '. e o . t e .', ' . o . . t .'], currents: [HIGH_RIGHT, LOW_LEFT], par: 11 },
  { rows: ['e e c c c p p', ' e # m m # p', '. . m . m . .', ' . t . . t .', '. t . . . t .'], currents: [RIGHT], par: 9 },
  { rows: ['p m p o p m p', ' m m o o m m', '. c c . c c .', ' . t t t t .', '. . e e e . .'], currents: [LEFT], par: 12 },
  // 5. The open sea: think two shots ahead.
  { rows: ['c c p p p e e', ' t t t e e e', '. o o o c c .', ' . m m m m .'], par: 9 },
  { rows: ['e t e t e t e', ' e t . . t e', '. m m . o o .', ' . m . . o .'], par: 8 },
  { rows: ['o c c m c c o', ' o p m m p o', '. p p . p p .', ' # . . . . #'], par: 8 },
  { rows: ['p p t c t p p', ' e e c c e e', '. m m . m m .', ' . o m m o .'], tide: { low: 3, high: 3 }, currents: [RIGHT], par: 18 },
  { rows: ['m m c . t e e', ' m c o o t e', '. c c . t t .', ' . o m e o .', '. . # # # . .'], par: 11 },
  // 6. The great reef: everything together.
  { rows: ['o e o m o e o', ' e e m m e e', '. c c t p p .', ' . c t t p .', '. . # t # . .', ' . . # # . .'], tide: { low: 4, high: 2 }, par: 11 },
  { rows: ['c c m m t t p', ' c m # t # p', '# e . o . e #', ' e e o o e e'], currents: [HIGH_RIGHT, LOW_LEFT], par: 12 },
  { rows: ['t t p p p t t', ' p o o o o p', '. c c e c c .', ' . m e e m .', '. . m . m . .'], tide: { low: 3, high: 2 }, par: 13 },
  { rows: ['m m c e t p p', ' m c c t t p', '. o c e t o .', ' . o e e o .', '. . m # m . .', ' . . m m . .'], currents: [LEFT], par: 20 },
  { rows: ['e e c c c p p', ' e t c c t p', '. t t o t t .', ' . o m m o .', '. . m m m . .', ' . . # # . .'], tide: { low: 4, high: 2 }, currents: [RIGHT], par: 10 },
];
