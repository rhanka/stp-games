// The best results of the games made of parts, by part and by level. They stay on this device: one versioned entry, no network.
import { signal } from '@preact/signals';
import { allowAll, type SessionPolicy } from '../../core/session';

export const STORAGE_KEY = 'stp-games.results';
const VERSION = 2;

export interface Result {
  readonly best: number;
  /** A round was won there, perhaps not the best one. */
  readonly won: boolean;
}
/** By game, then `<part>/<level>`. */
type Results = Readonly<Record<string, Readonly<Record<string, Result>>>>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
function decode(text: string | null): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    return isObject(data) ? data : {};
  } catch {
    return {};
  }
}

const scale = (version: unknown, game: string, place: string) =>
  version === 1 && game === 'flipper' ? (place.endsWith('/moyen') ? 200 : place.endsWith('/difficile') ? 300 : 100) : 1;

/** Reads each result on its own: a damaged one is left out, the others stay. Version 1 flipper scores become version 2 once. */
export function parseResults(text: string | null): Results {
  const { version, results } = decode(text);
  if ((version !== 1 && version !== VERSION) || !isObject(results)) return {};
  return Object.fromEntries(Object.entries(results).map(([game, places]) => [game, Object.fromEntries(Object.entries(isObject(places) ? places : {})
    .flatMap(([place, value]) => {
      const k = scale(version, game, place);
      return isObject(value) && typeof value.best === 'number' && Number.isFinite(value.best * k)
        ? [[place, { best: value.best * k, won: value.won === true }] as const] : [];
    }))]));
}

const better = (a: Result | undefined, b: Result): Result => (a ? { best: Math.max(a.best, b.best), won: a.won || b.won } : b);
/** Both, with the best of each place. */
function merge(a: Results, b: Results): Results {
  const all: Record<string, Record<string, Result>> = {};
  for (const results of [a, b]) for (const [game, places] of Object.entries(results)) for (const [place, result] of Object.entries(places)) {
    const known = (all[game] ??= {});
    known[place] = better(known[place], result);
  }
  return all;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, results last for the visit. */
export function createResults(storage: () => Storage) {
  const read = () => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  };
  const state = signal(parseResults(read()));
  return {
    /** Follows the changes when a component calls it. */
    of: (game: string, part: string, level: string): Result | undefined => state.value[game]?.[`${part}/${level}`],
    put(game: string, part: string, level: string, result: Result) {
      const text = read(); // another tab may have written since
      state.value = merge(merge(state.peek(), parseResults(text)), { [game]: { [`${part}/${level}`]: result } });
      if (Number(decode(text).version) > VERSION) return; // of a later release: never overwritten
      try {
        storage().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, results: state.peek() }));
      } catch {
        // Kept for the visit, and written with the next result: each one writes all that is known.
      }
    },
    /**
     * Adds the text written by another tab. Nothing known here goes away: it may not be written yet, and the text may be null, when that tab
     * cleared the storage, or of a later release.
     */
    receive(text: string | null) {
      state.value = merge(state.peek(), parseResults(text));
    },
  };
}
export type ResultStore = ReturnType<typeof createResults>;

export const results = createResults(() => window.localStorage);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) results.receive(event.newValue);
  });
}

/** Session policy that keeps the result of each round played to its end. `place`: its part and its level, or null for a game without parts. */
export const rememberResults = (place: () => { part: string; level: string } | null, store: ResultStore = results): SessionPolicy => ({
  ...allowAll,
  record(event) {
    if (event.type !== 'round-end' || event.outcome?.score === undefined) return;
    const at = place();
    if (at) store.put(event.gameId, at.part, at.level, { best: event.outcome.score, won: event.outcome.result === 'won' });
  },
});
