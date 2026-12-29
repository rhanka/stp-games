/** What the school keeps on this device: where each lesson has stopped. One versioned entry, no network. */
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { LESSONS, LESSON_IDS, type LessonId } from './lessons';

export const STORAGE_KEY = profileKey('echecs');
const VERSION = 1;

export interface Kept {
  /** The step to show next; 0 at the beginning, and again once the lesson is done. */
  readonly at: number;
  readonly done: boolean;
}
type Data = Record<string, unknown>;
const dataOf = (value: unknown): Data => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Data) : {});

/** A damaged field counts as missing, and a step that this lesson does not have is its first one. */
const keptFrom = (id: LessonId, value: unknown): Kept => {
  const { at, done } = dataOf(value);
  return { at: Number.isInteger(at) && LESSONS[id][at as number] ? (at as number) : 0, done: done === true };
};

/** `storage` is a function because reading `localStorage` can throw. Without it, all lasts for the visit. */
export function createStore(storage: () => StorageEntries) {
  let memory: Data = {};
  /** Written by a later release: read as nothing, and never written over. */
  let ahead = false;
  const load = (): Data => {
    try {
      const data = dataOf(JSON.parse(storage().getItem(STORAGE_KEY) ?? 'null'));
      ahead = Number(data.version) > VERSION;
      return data.version === VERSION ? data : memory;
    } catch {
      return memory;
    }
  };
  const write = (change: Data) => {
    memory = { ...load(), ...change, version: VERSION };
    if (ahead) return;
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify(memory));
    } catch {
      // Kept for the visit.
    }
  };
  const lesson = (id: LessonId): Kept => keptFrom(id, dataOf(load().lessons)[id]);
  return {
    lesson,
    /** `at`: the step that comes next; the length of the lesson once it is done. */
    keep(id: LessonId, at: number) {
      const over = at >= LESSONS[id].length;
      write({ last: id, lessons: { ...dataOf(load().lessons), [id]: { at: over ? 0 : at, done: over || lesson(id).done } } });
    },
    /** The lesson under way, or the first one after it that is not done; the first of all once every one is. */
    next(): LessonId {
      const from = Math.max(0, LESSON_IDS.indexOf(load().last as LessonId));
      return [...LESSON_IDS.slice(from), ...LESSON_IDS.slice(0, from)].find((id) => lesson(id).at > 0 || !lesson(id).done) ?? LESSON_IDS[0];
    },
  };
}
export type Store = ReturnType<typeof createStore>;
export const store = createStore(profileStore);
