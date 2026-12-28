/** What is kept on this device, in one versioned entry. Without storage, all still plays: only what is opened is forgotten. */
import { profileKey, profileStore } from '../../core/storage';
import type { HeroId, Level } from './rules';

export const STORAGE_KEY = profileKey('poudre-d-escampette');
const VERSION = 1;

export interface Saved {
  hero: HeroId;
  /** Last run chosen. */
  run: string;
  /** Stars and best seconds, by run then level: `moufles/facile`. */
  stars: Record<string, number>;
  times: Record<string, number>;
  /** The best run, as written by ghost.ts. */
  ghosts: Record<string, string>;
  /** Goals of the free ride that are done, and its furthest metre at each level. */
  goals: number;
  far: Record<string, number>;
  /** Of the slope of the day: its date, the first time, and the days in a row. */
  day: { date: number; time: number; row: number };
}

export const nothing = (): Saved => ({ hero: 'noisette', run: 'moufles', stars: {}, times: {}, ghosts: {}, goals: 0, far: {}, day: { date: 0, time: 0, row: 0 } });

const whole = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);
const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});
const numbers = (value: unknown, most = Infinity) => Object.fromEntries(Object.entries(record(value)).map(([key, one]) => [key, Math.min(most, whole(one))]));

export function read(text: string | null): Saved {
  const saved = nothing();
  try {
    const data = record(JSON.parse(text ?? 'null'));
    if (data.version !== VERSION) return saved;
    saved.hero = HEROES.find(({ id }) => id === data.hero)?.id ?? saved.hero;
    if (typeof data.run === 'string') saved.run = data.run;
    saved.stars = numbers(data.stars, 3);
    saved.times = numbers(data.times);
    saved.far = numbers(data.far);
    saved.goals = Math.floor(whole(data.goals));
    saved.ghosts = Object.fromEntries(Object.entries(record(data.ghosts)).filter((one): one is [string, string] => typeof one[1] === 'string'));
    const day = record(data.day);
    saved.day = { date: whole(day.date), time: whole(day.time), row: whole(day.row) };
  } catch {
    return nothing();
  }
  return saved;
}

export function load(): Saved {
  try {
    return read(profileStore().getItem(STORAGE_KEY));
  } catch {
    return nothing();
  }
}
export function save(saved: Saved): void {
  try {
    profileStore().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...saved }));
  } catch {
    // Full or refused: the round was played, that is what matters.
  }
}

/** The best of the three levels counts, once. */
export const starsOf = ({ stars }: Saved, run: string): number => Math.max(0, ...(['facile', 'moyen', 'difficile'] as Level[]).map((level) => stars[`${run}/${level}`] ?? 0));
/** Stars of the runs and goals of the free ride: what opens the runs and the heroes. */
export const allStars = (saved: Saved): number =>
  saved.goals + [...new Set(Object.keys(saved.stars).map((key) => key.split('/')[0]))].reduce((sum, run) => sum + starsOf(saved, run), 0);

export const HEROES: readonly { id: HeroId; needs: number }[] = [{ id: 'noisette', needs: 0 }, { id: 'nox', needs: 0 }, { id: 'louis', needs: 5 }, { id: 'fondue', needs: 12 }];
