/** What stays on this device: the cube that is not finished, the best results and the lessons done. One versioned entry, no network. */
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { solutionOf } from './method';
import { type Cube, type Depth, type Move, read, readMoves, written, writtenMoves } from './rules';

export const STORAGE_KEY = profileKey('cube');
const VERSION = 1;
/** Turns that can still be taken back after a pause of some days. */
const KEPT = 200;

export interface Saved { readonly cube: Cube; readonly time: number; readonly turns: number; readonly helps: number; readonly history: readonly Move[] }
export interface Best { readonly time: number; readonly turns: number }
/** `daily-…`: only the last day is kept. */
export type Place = Depth | `daily-${string}`;

type Data = Record<string, unknown>;
const isData = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);
const dataOf = (value: unknown): Data => (isData(value) ? value : {});
const amount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/** A damaged field counts as missing, and a cube that nobody could solve is not given back. */
export function savedFrom(value: unknown): Saved | null {
  const { cube: text, time, turns, helps, history } = dataOf(value);
  const cube = read(text);
  if (!cube) return null;
  const solution = solutionOf(cube);
  if (!solution || solution.ideas.length === 0) return null;
  return { cube, time: amount(time), turns: Math.round(amount(turns)), helps: Math.round(amount(helps)), history: readMoves(history) };
}

export function createStore(storage: () => StorageEntries) {
  const load = (): Data => {
    try {
      return dataOf(JSON.parse(storage().getItem(STORAGE_KEY) ?? 'null'));
    } catch {
      return {};
    }
  };
  /** Without a storage, a round is played all the same, and leaves nothing. */
  const write = (change: Data) => {
    const now = load();
    if (amount(now.version) > VERSION) return; // of a later release: never written over
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify({ ...now, ...change, version: VERSION }));
    } catch {
      // Full, or refused.
    }
  };
  const lessonsOf = (data: Data) => (Array.isArray(data.lessons) ? data.lessons.filter((id): id is string => typeof id === 'string') : []);
  return {
    saved: (place: Place): Saved | null => savedFrom(dataOf(load().saved)[place]),
    save(place: Place, saved: Saved | null) {
      const { [place]: _, ...others } = dataOf(load().saved);
      const kept = place.startsWith('daily-') ? Object.fromEntries(Object.entries(others).filter(([id]) => !id.startsWith('daily-'))) : others;
      write({ saved: saved ? { ...kept, [place]: { ...saved, cube: written(saved.cube), history: writtenMoves(saved.history.slice(-KEPT)) } } : kept });
    },
    best(place: Place): Best | null {
      const { time, turns } = dataOf(dataOf(load().best)[place]);
      return amount(time) && amount(turns) ? { time: amount(time), turns: amount(turns) } : null;
    },
    /** The best time and the fewest turns, each on its own. Returns what was there before. */
    beat(place: Place, result: Best): Best | null {
      const before = this.best(place);
      const best = before ? { time: Math.min(before.time, result.time), turns: Math.min(before.turns, result.turns) } : result;
      const others = Object.entries(dataOf(load().best)).filter(([id]) => !(place.startsWith('daily-') && id.startsWith('daily-')));
      write({ best: { ...Object.fromEntries(others), [place]: best } });
      return before;
    },
    lessons: (): readonly string[] => lessonsOf(load()),
    learn(id: string) {
      const known = lessonsOf(load());
      if (!known.includes(id)) write({ lessons: [...known, id] });
    },
  };
}
export type Store = ReturnType<typeof createStore>;
export const store = createStore(profileStore);
