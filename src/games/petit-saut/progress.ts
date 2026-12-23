/**
 * What the player has opened: one versioned entry on this device, no network. Losing the storage breaks nothing: the three
 * first heroes are always there, and the rest opens again by playing.
 */
import { HERO_IDS, type HeroId, UNLOCKS } from './heroes';
import { WORLD_IDS, type WorldId } from './worlds/ids';

export const STORAGE_KEY = 'stp-games.petit-saut';
const VERSION = 1;
/** A visit shorter than this many seconds leaves no trace: the picture of the catalogue is a short round too. */
export const TRACE_TIME = 3;

export interface Progress {
  hero: HeroId;
  /** Heroes opened by playing. They stay open if a goal changes one day. */
  opened: readonly HeroId[];
  lanterns: number;
  /** Furthest row in each world. */
  best: Readonly<Record<WorldId, number>>;
}

const NOTHING: Progress = { hero: 'herisson', opened: [], lanterns: 0, best: { jardin: 0, village: 0, port: 0, vallee: 0 } };

const count = (value: unknown): number => (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0);

/** Reads each field on its own: a damaged one counts as missing, another version is ignored. */
export function parseProgress(text: string | null): Progress {
  let data: unknown;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return NOTHING;
  }
  if (typeof data !== 'object' || data === null || !('version' in data) || data.version !== VERSION) return NOTHING;
  const { hero, opened, lanterns, best } = data as Record<string, unknown>;
  const rows = typeof best === 'object' && best !== null ? (best as Record<string, unknown>) : {};
  const progress: Progress = {
    hero: 'herisson',
    opened: Array.isArray(opened) ? HERO_IDS.filter((id) => opened.includes(id)) : [],
    lanterns: count(lanterns),
    best: Object.fromEntries(WORLD_IDS.map((id) => [id, count(rows[id])])) as Record<WorldId, number>,
  };
  const chosen = HERO_IDS.find((id) => id === hero);
  return chosen && isOpen(progress, chosen) ? { ...progress, hero: chosen } : progress;
}

/** How far the player is from opening a hero. */
export function advanceOf({ lanterns, best }: Progress, id: HeroId): { done: number; goal: number } {
  const unlock = UNLOCKS[id];
  if (unlock.by === 'given') return { done: 1, goal: 1 };
  const done = unlock.by === 'lanterns' ? lanterns : unlock.world ? best[unlock.world] : Math.max(...Object.values(best));
  return { done: Math.min(done, unlock.goal), goal: unlock.goal };
}

export function isOpen(progress: Progress, id: HeroId): boolean {
  const { done, goal } = advanceOf(progress, id);
  return done >= goal || progress.opened.includes(id);
}

export interface ProgressStore {
  readonly current: Progress;
  /** False until the player has seen the heroes, once per visit. */
  introduced: boolean;
  choose(hero: HeroId): void;
  /** Adds what a round has brought since the last call. Returns the heroes that have just opened. */
  add(world: WorldId, row: number, lanterns: number): HeroId[];
  /** Reads the device again. */
  reload(): void;
  /** Removes everything from the device. */
  erase(): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, what is opened lasts for the visit. */
export function createProgress(storage: () => Storage): ProgressStore {
  const attempt = <T>(use: (storage: Storage) => T): T | null => {
    try {
      return use(storage());
    } catch {
      return null;
    }
  };
  const read = () => parseProgress(attempt((store) => store.getItem(STORAGE_KEY)));
  let current = read();
  const save = (next: Progress) => {
    current = next;
    attempt((store) => store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...next })));
  };
  /** Another tab may have written since: nothing it gathered is lost. */
  const latest = (): Progress => {
    const stored = read();
    return {
      hero: current.hero,
      opened: HERO_IDS.filter((id) => current.opened.includes(id) || stored.opened.includes(id)),
      lanterns: Math.max(current.lanterns, stored.lanterns),
      best: Object.fromEntries(WORLD_IDS.map((id) => [id, Math.max(current.best[id], stored.best[id])])) as Record<WorldId, number>,
    };
  };

  return {
    get current() {
      return current;
    },
    introduced: false,
    choose(hero) {
      if (hero !== current.hero && isOpen(current, hero)) save({ ...latest(), hero });
    },
    add(world, row, lanterns) {
      if (lanterns <= 0 && row <= current.best[world]) return [];
      const before = latest();
      const after = {
        ...before, lanterns: before.lanterns + lanterns, best: { ...before.best, [world]: Math.max(before.best[world], row) },
      };
      const fresh = HERO_IDS.filter((id) => !isOpen(before, id) && isOpen(after, id));
      save({ ...after, opened: HERO_IDS.filter((id) => UNLOCKS[id].by !== 'given' && isOpen(after, id)) });
      return fresh;
    },
    reload() {
      current = read();
    },
    erase() {
      current = NOTHING;
      this.introduced = false;
      attempt((store) => store.removeItem(STORAGE_KEY));
    },
  };
}

export const progress = createProgress(() => window.localStorage);
