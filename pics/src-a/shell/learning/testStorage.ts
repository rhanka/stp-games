/** A device storage for tests. Several stores on the same one stand for several tabs. */
import { STORAGE_KEY } from './store';

export function createStorage(initial?: string) {
  const entries = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  return { entries, storage };
}
