/** What is kept: a round that was left, at its last lamp, and the best of each level. Read with care: what is damaged counts for nothing. */
import { type Level, type LevelData, readLevel, type State } from '../../platform';
import { LAST } from './part';
import { LEVELS } from './levels';
import { type Pace, PACES } from './toy';

export interface Round {
  /** Place of the level in the course. */
  readonly place: number;
  /** It is taken up at its own pace: its time counts among those of that pace. */
  readonly pace: Pace;
  /** Its last lamp among the marks of the level, -1 for the start, and all that is taken or lit. */
  readonly lamp: number;
  readonly taken: readonly boolean[];
  /** From 0 to 1. */
  readonly wound: number;
  /** Steps of the level, then of the round before it. */
  readonly steps: number;
  readonly before: number;
  /** Gears taken in the levels before it. */
  readonly got: number;
}

/** `1 horloge vif 4 87 1204 2310 21 0110`: its form, the level, the pace, its lamp, hundredths of the spring, steps, steps before, gears before, and one sign for each mark. */
export const writeRound = (id: string, { pace, lamp, wound, steps, before, got, taken }: Omit<Round, 'place'>): string =>
  ['1', id, pace, lamp, Math.round(wound * 100), steps, before, got, taken.map(Number).join('')].join(' ');

const LONGEST = 60 * 60 * 60 * 10;
export function readRound(text: string, road: readonly LevelData[], levelOf: (data: LevelData) => Level): Round | null {
  const found = /^1 ([a-z]+) ([a-z]+) (-1|\d{1,3}) (\d{1,3}) (\d{1,8}) (\d{1,8}) (\d{1,4}) ([01]+)$/.exec(text);
  if (!found) return null;
  const place = road.findIndex(({ id }) => id === found[1]);
  if (place < 0 || !Object.hasOwn(PACES, found[2])) return null;
  const [lamp, wound, steps, before, got] = found.slice(3, 8).map(Number);
  const taken = [...found[8]].map((sign) => sign === '1');
  const { marks } = levelOf(road[place]);
  const whole = taken.length === marks.length && (lamp === -1 || (marks[lamp]?.name === 'lamp' && taken[lamp])) && !marks.some(({ name }, i) => taken[i] && name !== 'lamp' && name !== 'piece');
  return whole && wound <= 100 && steps <= LONGEST && before <= LONGEST ? { place, pace: found[2] as Pace, lamp, taken, wound: wound / 100, steps, before, got } : null;
}

export const piecesOf = (level: Level): number => level.marks.filter(({ name }) => name === 'piece').length;

/** What is taken for good: a key that is touched now is not. */
export const keptOf = (level: Level, state: State): boolean[] => level.marks.map(({ name }, i) => state.taken[i] && (name === 'piece' || name === 'lamp'));

/** By level and pace, `etabli/normal`: the shortest time in steps, and the most gears; not always in the same round. */
export type Best = Record<string, readonly [steps: number, gears: number]>;
export function readBest(text: string | undefined): Best {
  const best: Best = {};
  try {
    const data = JSON.parse(text || '{}') as { version?: unknown; best?: unknown };
    if (data?.version !== 1 || typeof data.best !== 'object' || data.best === null) return best;
    for (const [key, value] of Object.entries(data.best).slice(0, 60)) {
      const [id, pace] = key.split('/');
      const level = LEVELS.find((one) => one.id === id);
      const gears = level ? piecesOf(readLevel(level)) : id === LAST.id ? LAST.gears : -1;
      if (gears >= 0 && key === `${id}/${pace}` && Object.hasOwn(PACES, pace) && Array.isArray(value) && value.length === 2 && value.every((one) => Number.isInteger(one) && one >= 0 && one <= LONGEST) && value[0] > 0 && value[1] <= gears) best[key] = [value[0], value[1]];
    }
  } catch {
    // Unreadable: the next level that is finished writes it again.
  }
  return best;
}
export const writeBest = (best: Best): string => JSON.stringify({ version: 1, best });
