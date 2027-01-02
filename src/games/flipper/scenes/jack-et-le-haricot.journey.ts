import { PULL } from '../physics';
import { arch, since, smooth } from '../motion';
import table from '../tables/jack-et-le-haricot';
import type { TableView } from './types';

type Moment = Pick<TableView, 'step' | 'since' | 'told'>;
export const growth = (view: Moment) => view.step === 0 ? 0.15
  : (view.step - 1 + smooth(since(view, view.step - 1) / 0.55)) / 3 * 0.85 + 0.15;
export const fold = (view: Moment) => smooth(view.told / 0.65);
export const peck = (age: number) => 0.26 * arch(age / 0.58);

/** Let three engraved arcs show the acceleration on a common free-ball shot from the right. */
export const ARCS = table.story.slice(1).map(({ feel }) => Array.from({ length: 10 }, (_, i) => {
  const t = i * 0.047;
  return [2.79 - 4.8 * t, 14.05 - 8 * t + 0.5 * PULL * feel!.pull * t * t] as const;
}));
