/**
 * What the device keeps of this game, through the page: `1;races;best;best;best`, how many races were finished, then the best time at each level, in
 * hundredths of a second, empty without one. Accounts keep this text too: a new field asks for a version 2, which still reads version 1.
 */
import type { Level } from './levels';

export interface Memory {
  readonly races: number; readonly best: Readonly<Partial<Record<Level, number>>>;
  /** The text was written by a later version, or is not ours: it is left as it is, and nothing is written over it. */
  readonly sealed?: true;
}
const ORDER: readonly Level[] = ['tranquille', 'vif', 'feroce'];
const MOST = 999_999, NUMBER = /^\d{1,6}$/;
const number = (field = '') => (NUMBER.test(field) ? Number(field) : 0);

/**
 * In a damaged text every field that is certain is kept. A time belongs to a level by its place alone: with a field too many or too few no place is
 * certain, so that no time is believed.
 */
export function recall(text = ''): Memory {
  if (!text) return { races: 0, best: {} };
  const [version, races, ...times] = text.split(';');
  if (version !== '1') return { races: 0, best: {}, sealed: true };
  const best = times.length === ORDER.length ? Object.fromEntries(ORDER.flatMap((level, i) => (number(times[i]) ? [[level, number(times[i])]] : []))) : {};
  // Each best time is a race that was finished.
  return { races: Math.max(number(races), Object.keys(best).length), best };
}
export const written = ({ races, best }: Memory): string => ['1', Math.min(races, 99_999), ...ORDER.map((level) => best[level] ?? '')].join(';');
/** After a finished race. `record`: better than a time that was already there. A time that the text has no room for, of almost three hours, is not kept. */
export function after(memory: Memory, level: Level, seconds: number): { memory: Memory; record: boolean } {
  const time = Math.round(seconds * 100), old = memory.best[level], races = memory.races + 1;
  if (!(time > 0 && time <= MOST)) return { memory: { ...memory, races }, record: false };
  return { memory: { ...memory, races, best: { ...memory.best, [level]: Math.min(old ?? Infinity, time) } }, record: old !== undefined && time < old };
}
