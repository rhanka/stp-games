// The best results of the games made of parts, by part and by level. They stay on this device.
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { effect, signal, untracked } from '@preact/signals';
import type { GameInstance, GameMeta } from '../../core/contract';
import type { Session } from '../../core/session';
import { planStart } from '../startPlan';
import { decode, fields, newer, profileOf, tryStorage, withProfile } from '../storageData';

export const STORAGE_KEY = profileKey('results');
export const STARS_KEY = profileKey('result-stars');
const VERSION = 2;
const STARS_VERSION = 1;

export interface Result {
  readonly best: number;
  /** A round was won there, perhaps not the best one. */
  readonly won: boolean;
  readonly stars?: number;
}
/** By game, then `<part>/<level>`. */
type Results = Readonly<Record<string, Readonly<Record<string, Result>>>>;

const scale = (version: unknown, game: string, place: string) =>
  version === 1 && game === 'flipper' ? (place.endsWith('/moyen') ? 200 : place.endsWith('/difficile') ? 300 : 100) : 1;

type Data = { version?: unknown; results?: unknown };
const scoresOf = (root: Data) => root.version === 1 || root.version === VERSION ? root : {};
const starsOf = (root: ReturnType<typeof decode>): Data => newer(root.version, STARS_VERSION) ? {} : { results: profileOf(root).results };

const validStars = (value: unknown): value is number => value === 1 || value === 2 || value === 3;
const hasStars = (results: Results) => Object.values(results).some(places => Object.values(places).some(result => result.stars));

function better(a: Result | undefined, b: Result): Result {
  if (!a) return b;
  const stars = Math.max(a.stars ?? 0, b.stars ?? 0);
  return { best: Math.max(a.best, b.best), won: a.won || b.won, ...(stars > 0 && { stars }) };
}
/** Reads each result on its own, keeping the best at each place. Version 1 flipper scores become version 2 once. */
function merge(...copies: Data[]): Results {
  const all: Record<string, Record<string, Result>> = Object.create(null);
  for (const { version, results } of copies) for (const [game, places] of Object.entries(fields(results))) {
    const known = (all[game] ??= Object.create(null));
    for (const [place, raw] of Object.entries(fields(places))) {
      const { best, won, stars } = fields(raw);
      if (typeof best !== 'number') continue;
      const score = best * scale(version, game, place);
      if (Number.isFinite(score)) known[place] = better(known[place],
        { best: score, won: won === true, ...(validStars(stars) && { stars }) });
    }
  }
  return all;
}

export const parseResults = (text: string | null): Results => merge(scoresOf(decode(text)));

/** `storage` is a function because reading `localStorage` can throw. Without it, results last for the visit. */
export function createResults(storage: () => StorageEntries) {
  const read = (key: string) => tryStorage(() => storage().getItem(key));
  const initial = decode(read(STORAGE_KEY));
  const original = merge(scoresOf(initial));
  const starData = () => decode(read(STARS_KEY));
  const state = signal(merge({ results: original }, starsOf(starData())));
  function write(key: string, data: object, filter?: (key: string, value: unknown) => unknown) {
    return tryStorage(() => {
      storage().setItem(key, JSON.stringify(data, filter));
      return true;
    });
  }
  function save(root: Data, side: ReturnType<typeof decode>, migrate = false) {
    const all = state.peek();
    // Keep inline stars until the side entry accepts them.
    const stars: Record<string, Record<string, Result>> = Object.create(null);
    for (const [game, places] of Object.entries(all)) for (const [place, result] of Object.entries(places)) {
      if (result.stars) (stars[game] ??= Object.create(null))[place] = result;
    }
    const kept = !Object.keys(stars).length || !newer(side.version, STARS_VERSION) &&
      write(STARS_KEY, withProfile({ ...side, version: STARS_VERSION }, { results: stars }));
    if ((migrate && !kept) || newer(root.version, VERSION)) return;
    write(STORAGE_KEY, { version: VERSION, results: all },
      kept ? (key, value) => key === 'stars' && typeof value === 'number' ? undefined : value : undefined);
  }
  if (hasStars(original)) save(initial, starData(), true);
  return {
    /** Follows the changes when a component calls it. */
    of(game: string, part: string, level: string): Result | undefined {
      const places = state.value[game];
      let result = places?.[`${part}/${level}`];
      // Fold the old difficulty records into the table record, including the stars awarded for each level.
      if (game !== 'flipper' || level !== '' || !places) return result;
      for (const [index, old] of ['facile', 'moyen', 'difficile'].entries()) {
        const legacy = places[`${part}/${old}`];
        if (legacy) result = better(result, { ...legacy, ...(legacy.won && { stars: index + 1 }) });
      }
      return result;
    },
    put(game: string, part: string, level: string, result: Result) {
      const root = decode(read(STORAGE_KEY)); // another tab may have written since
      const side = starData();
      state.value = merge({ results: state.peek() }, scoresOf(root), starsOf(side), { results: { [game]: { [`${part}/${level}`]: result } } });
      save(root, side);
    },
    /**
     * Adds the text written by another tab. Nothing known here goes away: it may not be written yet, and the text may be null, when that tab
     * cleared the storage, or of a later release.
     */
    receive(text: string | null, key = STORAGE_KEY) {
      const root = decode(text);
      state.value = merge({ results: state.peek() }, key === STARS_KEY ? starsOf(root) : scoresOf(root));
    },
  };
}
export type ResultStore = ReturnType<typeof createResults>;

export const results = createResults(profileStore);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === STARS_KEY || event.key === null) results.receive(event.newValue, event.key ?? undefined);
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
