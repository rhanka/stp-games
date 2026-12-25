/** Five small boards for "Comment jouer". Each one is played again and again until the player goes on. */
import type { TutorialStep } from '../../core/contract';
import { BASKET } from './layout';
import type { LevelPlan } from './levels';
import { texts } from './texts';

/** `prepared` is the index of one of these. */
export const LESSONS: readonly LevelPlan[] = [
  { rows: ['e . . c c . t', ' . . . . . .'], first: 'cce', par: 3 },
  { rows: ['p . . e e . .', ' p . . . t .', '. . . . . t c'], first: 'eep', par: 3 },
  { rows: ['e e . c . t t', ' e . . . . t'], first: 'cet', par: 3 },
  { rows: ['. . . . . m m', ' . . . . m .'], first: 'mmm', par: 3 },
  { rows: ['t t . c c . p', ' t . . . . p'], first: 'cpt', tide: { low: 1, high: 2 }, par: 3 },
];

/** Around the two creatures in the middle of the first row, in both views. */
const PAIR = { x: 168, y: 52, width: 62, height: 50 };
const LEFT_SIDE = { x: 34, y: 236, width: 44, height: 60 };

const step = (index: number, action: string, target: TutorialStep['target']): TutorialStep => ({
  ...texts.tutorial[index], start: { prepared: String(index) }, target, action,
});

export const tutorial: TutorialStep[] = [
  step(0, 'pop', PAIR),
  step(1, 'drop', PAIR),
  step(2, 'swap', BASKET),
  step(3, 'bounce', LEFT_SIDE),
  step(4, 'tide', PAIR),
];
