/** What a game of tiles keeps on this device: the stars of each level, the level under way and the level of the day. One versioned entry, no network. */
import { profileKey, type TileEntry, type StorageEntries } from '../core/storage';

const VERSION = 1;
/** Moves that can still be taken back after a pause of some days. */
const KEPT = 200;

export interface Saved {
  /** Of the level under way: its number on the path, then its positions before each move and the present one. */
  readonly level: number;
  readonly history: readonly string[];
  readonly state: string;
  readonly count: number;
  readonly helped: boolean;
}

type Data = Record<string, unknown>;
const dataOf = (value: unknown): Data => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Data) : {});
const whole = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

export function createStore(id: TileEntry, storage: () => StorageEntries) {
  const name = profileKey(id);
  const load = (): Data => {
    try {
      return dataOf(JSON.parse(storage().getItem(name) ?? 'null'));
    } catch {
      return {};
    }
  };
  /** Without a storage, a level is played all the same, and leaves nothing. */
  const write = (change: Data) => {
    const now = load();
    if (whole(now.version) > VERSION) return; // of a later release: never written over
    try {
      storage().setItem(name, JSON.stringify({ ...now, ...change, version: VERSION }));
    } catch {
      // Full, or refused.
    }
  };
  /** One figure for each level, from the first one. */
  const stars = (): number[] => {
    const { stars: text } = load();
    return typeof text === 'string' && /^[0-3]*$/.test(text) ? Array.from(text, Number) : [];
  };
  return {
    stars,
    /** Keeps the best result only. */
    win(level: number, count: number) {
      const all = stars();
      while (all.length <= level) all.push(0);
      all[level] = Math.max(all[level], count);
      write({ stars: all.join('') });
    },
    /** `isState` refuses what does not belong to the board of that level. */
    saved(isState: (level: number, state: string) => boolean): Saved | null {
      const { level, history, state, count, helped } = dataOf(load().saved);
      if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || typeof state !== 'string' || !isState(level, state)) return null;
      const before = Array.isArray(history) && history.every((one) => typeof one === 'string' && isState(level, one)) ? (history as string[]) : [];
      // Longer than the history when the first moves are no longer kept, or when it is damaged; never shorter.
      return { level, state, history: before, count: Math.max(whole(count), before.length), helped: helped === true };
    },
    save(saved: Saved | null) {
      write({ saved: saved && { ...saved, history: saved.history.slice(-KEPT) } });
    },
    day(day: string): number {
      const { day: kept, stars: count } = dataOf(load().day);
      return kept === day ? Math.min(3, whole(count)) : 0;
    },
    winDay(day: string, count: number) {
      write({ day: { day, stars: Math.max(count, this.day(day)) } });
    },
  };
}
export type Store = ReturnType<typeof createStore>;
