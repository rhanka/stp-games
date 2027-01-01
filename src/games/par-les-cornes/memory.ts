/**
 * What the device keeps of this game, through the page: `1;races;best;best;best`, how many races were finished, then the best time at each level, in
 * hundredths of a second, empty without one. Accounts keep this text too: a new field asks for a version 2, which still reads version 1.
 */
import type { Level } from './levels';

export interface Memory { readonly races: number; readonly best: Readonly<Partial<Record<Level, number>>> }
const ORDER: readonly Level[] = ['tranquille', 'vif', 'feroce'];
const WHOLE = /^1;\d{1,6}(;\d{0,6}){3}$/;

/** A text with one broken field is broken as a whole: no time of a level is taken for that of another. */
export function recall(text = ''): Memory {
  if (!WHOLE.test(text)) return { races: 0, best: {} };
  const [, races, ...times] = text.split(';').map(Number);
  return { races, best: Object.fromEntries(ORDER.flatMap((level, i) => (times[i] ? [[level, times[i]]] : []))) };
}
export const written = ({ races, best }: Memory): string => ['1', Math.min(races, 99_999), ...ORDER.map((level) => best[level] ?? '')].join(';');
/** After a finished race. `record`: better than a time that was already there. */
export function after(memory: Memory, level: Level, seconds: number): { memory: Memory; record: boolean } {
  const time = Math.round(seconds * 100), old = memory.best[level];
  return { memory: { races: memory.races + 1, best: { ...memory.best, [level]: Math.min(old ?? Infinity, time) } }, record: old !== undefined && time < old };
}
