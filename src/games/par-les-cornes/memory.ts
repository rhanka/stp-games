/** What the device keeps of this game, through the page: how many races were finished, and the best time at each level, in hundredths of a second. */
import type { Level } from './levels';

export interface Memory { readonly races: number; readonly best: Readonly<Partial<Record<Level, number>>> }
const ORDER: readonly Level[] = ['tranquille', 'vif', 'feroce'];
const whole = (text: string | undefined) => (text && /^\d{1,6}$/.test(text) ? Number(text) : 0);

export function recall(text = ''): Memory {
  const [version, races, ...times] = text.split(';');
  if (version !== '1') return { races: 0, best: {} };
  return { races: whole(races), best: Object.fromEntries(ORDER.flatMap((level, i) => (whole(times[i]) ? [[level, whole(times[i])]] : []))) };
}
export const written = ({ races, best }: Memory): string => ['1', Math.min(races, 99_999), ...ORDER.map((level) => best[level] ?? '')].join(';');
/** After a finished race. `record`: better than a time that was already there. */
export function after(memory: Memory, level: Level, seconds: number): { memory: Memory; record: boolean } {
  const time = Math.round(seconds * 100), old = memory.best[level];
  return { memory: { races: memory.races + 1, best: { ...memory.best, [level]: Math.min(old ?? Infinity, time) } }, record: old !== undefined && time < old };
}
