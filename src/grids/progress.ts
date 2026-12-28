/**
 * What a player has done in one game of the family: the grids of the path, those of the days, and the one left in the middle. One versioned entry
 * for each game, on this device only. Without a storage, or for a picture and a tutorial, it lasts as long as the page.
 */
import { type GridEntry, profileKey, type StorageEntries } from '../core/storage';
import { LEVELS, type Level } from './logic';

const VERSION = 1;
/** Open grids ahead of the last one done, so that a hard one never stops the player. */
export const AHEAD = 3;
/** A gift comes in the scene each time as many grids are done, whatever their level. */
export const GIFT = 5;
const DAYS_KEPT = 14;
/** Milliseconds: a grid opened again sooner than this was started again on purpose. */
const AGAIN = 2500;

/** 0: not done. 1: done. 2: done without a hint. */
export type Mark = 0 | 1 | 2;

/** A grid left in the middle. */
export interface Left { readonly grid: string; readonly values: readonly number[]; readonly without: readonly number[]; readonly helped: boolean; readonly at: number }

interface Saved { readonly path: Readonly<Record<Level, readonly Mark[]>>; readonly days: Readonly<Record<string, Mark>>; readonly left: Left | null }

const NOTHING: Saved = { path: { facile: [], moyen: [], difficile: [] }, days: {}, left: null };
const markOf = (value: unknown): Mark => (value === 1 || value === 2 ? value : 0);
const numbers = (value: unknown): number[] | null => (Array.isArray(value) && value.every((one) => Number.isInteger(one)) ? value as number[] : null);

/** Reads each part on its own: a damaged one counts as missing. */
export function parse(text: string | null): Saved {
  try {
    const data = JSON.parse(text ?? 'null') as { version?: unknown; path?: Record<string, unknown>; days?: Record<string, unknown>; left?: Record<string, unknown> | null } | null;
    if (data?.version !== VERSION) return NOTHING;
    const path = Object.fromEntries(LEVELS.map((level) => {
      const marks = data.path?.[level];
      return [level, typeof marks === 'string' ? [...marks].map((mark) => markOf(Number(mark))) : []];
    })) as unknown as Saved['path'];
    const days = Object.fromEntries(Object.entries(data.days ?? {}).map(([day, mark]) => [day, markOf(mark)] as const).filter(([, mark]) => mark > 0));
    const [values, without] = [numbers(data.left?.values), numbers(data.left?.without)];
    const left = data.left && values && without && typeof data.left.grid === 'string' && typeof data.left.at === 'number'
      ? { grid: data.left.grid, values, without, helped: data.left.helped === true, at: data.left.at } : null;
    return { path, days, left };
  } catch {
    return NOTHING;
  }
}

/** Written by a later version of the site: this one must leave it as it is. */
function isNewer(text: string | null): boolean {
  try {
    return Number((JSON.parse(text ?? 'null') as { version?: unknown } | null)?.version) > VERSION;
  } catch {
    return false;
  }
}

export interface Progress {
  mark(level: Level, grid: number): Mark;
  /** How many grids of this level are done, and of all levels. */
  done(level: Level): number;
  readonly total: number;
  readonly onPath: number;
  /** Things that the player has won for the scene. */
  readonly gifts: number;
  isOpen(level: Level, grid: number): boolean;
  /** The first grid that is not done, after `after` when there is one; the one that follows when all are. */
  next(level: Level, count: number, after?: number): number;
  day(name: string): Mark;
  finish(level: Level, grid: number, alone: boolean): void;
  finishDay(name: string, alone: boolean): void;
  /** What was left of this grid, unless the player has just started it again. */
  left(grid: string): Left | null;
  /** The number of the grid left in the middle, if its name begins so. */
  lastGrid(start: string): number | null;
  leave(left: Left | null): void;
}

export function createProgress(id: GridEntry, storage: (() => StorageEntries) | null, now: () => number): Progress {
  const key = profileKey(id);
  const attempt = <T>(use: (storage: StorageEntries) => T): T | null => {
    try {
      return storage ? use(storage()) : null;
    } catch {
      return null;
    }
  };
  const found = attempt((store) => store.getItem(key));
  const locked = isNewer(found);
  let saved = parse(found);
  const write = (next: Saved) => {
    saved = next;
    if (locked) return;
    const path = Object.fromEntries(LEVELS.map((level) => [level, next.path[level].join('')]));
    attempt((store) => store.setItem(key, JSON.stringify({ version: VERSION, path, days: next.days, left: next.left })));
  };
  const done = (level: Level) => saved.path[level].filter(Boolean).length;
  const progress: Progress = {
    mark: (level, grid) => saved.path[level][grid] ?? 0,
    done,
    get total() { return progress.onPath + Object.keys(saved.days).length; },
    get onPath() { return LEVELS.reduce((sum, level) => sum + done(level), 0); },
    get gifts() { return Math.floor(progress.onPath / GIFT); },
    isOpen: (level, grid) => grid < done(level) + AHEAD || progress.mark(level, grid) > 0,
    next(level, count, after = -1) {
      for (let i = 1; i <= count; i++) {
        const grid = (after + i) % count;
        if (!progress.mark(level, grid) && progress.isOpen(level, grid)) return grid;
      }
      return (after + 1) % count;
    },
    day: (name) => saved.days[name] ?? 0,
    finish(level, grid, alone) {
      const marks = [...saved.path[level]];
      while (marks.length <= grid) marks.push(0);
      marks[grid] = Math.max(marks[grid], alone ? 2 : 1) as Mark;
      write({ ...saved, path: { ...saved.path, [level]: marks }, left: null });
    },
    finishDay(name, alone) {
      const days = Object.entries({ ...saved.days, [name]: Math.max(progress.day(name), alone ? 2 : 1) as Mark }).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, DAYS_KEPT * LEVELS.length);
      write({ ...saved, days: Object.fromEntries(days), left: null });
    },
    left(grid) {
      const { left } = saved;
      return left?.grid === grid && now() - left.at > AGAIN ? left : null;
    },
    lastGrid: (start) => (saved.left?.grid.startsWith(start) ? Number(saved.left.grid.slice(start.length)) : null),
    leave: (left) => write({ ...saved, left }),
  };
  return progress;
}

// Days --------------------------------------------------------------------------------------------------------------

/** Days since the first of January 2026, where the player is: the grid changes at midnight. */
export const dayNumber = (date: Date): number => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2026, 0, 1)) / 86_400_000);
export const dateOf = (day: number): Date => new Date(Date.UTC(2026, 0, 1) + day * 86_400_000);
/** Which grid of `count` this day has, and which way it is turned: every grid comes once before any comes back, turned another way. */
export function gridOfDay(day: number, count: number, ways: number): { grid: number; way: number } {
  const turn = Math.floor(day / count);
  // A step that has no factor in common with the count goes through all of them.
  let stride = Math.floor(count * 0.382) || 1;
  const common = (a: number, b: number): number => (b ? common(b, a % b) : a);
  while (common(stride, count) !== 1) stride++;
  return { grid: (((day * stride) % count) + count) % count, way: (((turn + 1) % ways) + ways) % ways };
}
