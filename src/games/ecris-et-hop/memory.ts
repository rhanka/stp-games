import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
/** Which stories the player has seen: one small entry of this device, `{ "seen": ["mur", …] }`, the last one at the end. Without it, all are new. */
export const KEY = profileKey('ecris-et-hop');
/** Stories of a round. */
export const ROUND = 6;

export function parseSeen(text: string | null): readonly string[] {
  try {
    const seen: unknown = JSON.parse(text ?? '')?.seen;
    return Array.isArray(seen) ? [...new Set(seen.filter((id) => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}
/** One more story is seen. Once all of them are, only the last round is still known: the others are new again. */
export function withSeen(seen: readonly string[], id: string, all: readonly string[]): readonly string[] {
  const next = [...seen.filter((one) => one !== id), id];
  return all.every((one) => next.includes(one)) ? next.slice(-ROUND) : next;
}
/** Six different stories, in any order: those that were never seen first, and none of the last round while there are others. */
export function drawStories(shuffle: (list: readonly string[]) => readonly string[], all: readonly string[], seen: readonly string[]): readonly string[] {
  const rank = (id: string) => (!seen.includes(id) ? 0 : !seen.slice(-ROUND).includes(id) ? 1 : 2);
  return [...shuffle(all)].sort((a, b) => rank(a) - rank(b)).slice(0, ROUND);
}

export interface Memory {
  /** As it was when this round was first asked for: a change of view asks for the same round again, and must get the same stories. */
  of(key: number): readonly string[];
  add(id: string, all: readonly string[]): void;
}
/** `storage` is a function because reading `localStorage` can throw. Without it, every story is new each time. */
export function createMemory(storage: () => StorageEntries): Memory {
  let asked: { readonly key: number; readonly seen: readonly string[] } | null = null;
  const read = () => {
    try {
      return parseSeen(storage().getItem(KEY));
    } catch {
      return [];
    }
  };
  return {
    of(key) {
      if (asked?.key !== key) asked = { key, seen: read() };
      return asked.seen;
    },
    add(id, all) {
      try {
        storage().setItem(KEY, JSON.stringify({ seen: withSeen(read(), id, all) }));
      } catch { /* full, or refused */ }
    },
  };
}
export const memory = createMemory(profileStore);
