// The best results of the games made of parts, by part and by level. They stay on this device: one versioned entry, no network.
import { effect, signal, untracked } from '@preact/signals';
import type { GameInstance, GameMeta } from '../../core/contract';
import type { Session } from '../../core/session';
import { planStart } from '../startPlan';

export const STORAGE_KEY = 'stp-games.results';
const VERSION = 2;

export interface Result {
  readonly best: number;
  /** A round was won there, perhaps not the best one. */
  readonly won: boolean;
  readonly stars?: number;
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
        ? [[place, { best: value.best * k, won: value.won === true, ...(validStars(value.stars) && { stars: value.stars }) }] as const] : [];
    }))]));
}

const validStars = (value: unknown): value is number => value === 1 || value === 2 || value === 3;

function better(a: Result | undefined, b: Result): Result {
  if (!a) return b;
  const stars = Math.max(a.stars ?? 0, b.stars ?? 0);
  return { best: Math.max(a.best, b.best), won: a.won || b.won, ...(stars > 0 && { stars }) };
}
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
    of(game: string, part: string, level: string): Result | undefined {
      const places = state.value[game];
      let result = places?.[`${part}/${level}`];
      // Fold the old difficulty records into the table record, including the stars awarded for each level.
      if (game === 'flipper' && level === '' && places) {
        ['facile', 'moyen', 'difficile'].forEach((old, index) => {
          const legacy = places[`${part}/${old}`];
          if (legacy) result = better(result, { ...legacy, ...(legacy.won && { stars: index + 1 }) });
        });
      }
      return result;
    },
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

export function resultPlace(meta: GameMeta, options: Readonly<Record<string, string>>) {
  const { part, level } = planStart(meta, options);
  return part && { part: options[part.id], level: level ? options[level.id] : '' };
}

/** Keeps finished rounds, endless rounds stopped by policy, and any stars earned along the way. */
export function followResults(session: Pick<Session, 'state' | 'options'>, meta: GameMeta, store: ResultStore = results) {
  let game: GameInstance | undefined;
  let earned = 0;
  const save = (best: number, won: boolean, stars: number) => {
    const at = resultPlace(meta, session.options());
    if (at) untracked(() => store.put(meta.id, at.part, at.level, { best, won, ...(stars > 0 && { stars }) }));
  };
  return effect(() => {
    const state = session.state.value;
    if (state.phase === 'stopped' && meta.endless && state.score !== null) {
      save(state.score, false, state.stars ?? 0);
      return;
    }
    if (!('game' in state)) return;
    const stars = state.game.stars?.value ?? 0;
    if (game !== state.game) {
      game = state.game;
      earned = 0;
    }
    const outcome = state.phase === 'ended' ? state.outcome : null;
    const best = outcome ? outcome.score : stars > earned ? state.game.score.peek() ?? 0 : undefined;
    if (best === undefined) return;
    earned = stars;
    save(best, outcome?.result === 'won', stars);
  });
}
