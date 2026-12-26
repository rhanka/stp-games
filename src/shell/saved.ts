// The round to resume and the progress of each game. They stay on this device: one versioned entry, no network.
import { effect, signal, untracked } from '@preact/signals';
import type { Session } from '../core/session';

export const STORAGE_KEY = 'stp-games.saved';
const VERSION = 1;
/** Letters. A longer text is a fault of the game: it is not kept. */
const LONGEST = { position: 20_000, progress: 2_000 };

export interface SavedRound {
  readonly position: string;
  readonly options: Readonly<Record<string, string>>;
  /** Milliseconds since the epoch. */
  readonly at: number;
}
export interface SavedGame { readonly round?: SavedRound; readonly progress?: string; readonly rungs?: readonly string[] }
type SavedGames = Readonly<Record<string, SavedGame>>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, longest: number): value is string => typeof value === 'string' && value !== '' && value.length <= longest;

function roundOf(value: unknown): SavedRound | undefined {
  if (!isObject(value) || !isText(value.position, LONGEST.position)) return undefined;
  const options = isObject(value.options) ? Object.entries(value.options).filter((entry): entry is [string, string] => typeof entry[1] === 'string') : [];
  return { position: value.position, options: Object.fromEntries(options), at: typeof value.at === 'number' && Number.isFinite(value.at) ? value.at : 0 };
}

/** Reads each field on its own: a damaged one is left out, the others stay. */
export function parseSaved(text: string | null): SavedGames {
  let data: unknown;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return {};
  }
  if (!isObject(data) || data.version !== VERSION || !isObject(data.games)) return {};
  return Object.fromEntries(Object.entries(data.games).flatMap(([id, value]) => {
    if (!isObject(value)) return [];
    const round = roundOf(value.round);
    const progress = isText(value.progress, LONGEST.progress) ? value.progress : undefined;
    const rungs = Array.isArray(value.rungs) ? value.rungs.filter((entry): entry is string => isText(entry, 64)).slice(-500) : [];
    return round || progress || rungs.length ? [[id, { ...(round && { round }), ...(progress && { progress }), ...(rungs.length && { rungs }) }]] : [];
  }));
}

export interface SavedStore {
  /** Follows the changes when a component calls it. */
  of(id: string): SavedGame;
  /** Undefined removes it. */
  keepRound(id: string, round: SavedRound | undefined): void;
  keepProgress(id: string, progress: string): void;
  /** Records a won ladder rung key for this game. */
  keepRung(id: string, rung: string): void;
  /** The view of the kept round, if there is one: it may change after the last move. */
  keepView(id: string, view: string): void;
  /** The player starts again: nothing of the former round comes back, even if the new one is left at once. */
  forgetRound(id: string): void;
  erase(id: string): void;
  /** Takes the text written by another tab. */
  receive(text: string | null): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, a round can be resumed during the visit only. */
export function createSaved(storage: () => Storage): SavedStore {
  const attempt = <T>(use: (storage: Storage) => T): T | null => {
    try {
      return use(storage());
    } catch {
      return null;
    }
  };
  const read = () => attempt((store) => store.getItem(STORAGE_KEY));
  const state = signal(parseSaved(read()));
  const change = (id: string, next: (game: SavedGame) => SavedGame) => {
    const text = read(); // another tab may have written since
    const games = text === null ? state.peek() : parseSaved(text);
    const { [id]: before = {}, ...others } = games;
    const { round, progress, rungs } = next(before);
    state.value = round || progress || rungs?.length
      ? { ...others, [id]: { ...(round && { round }), ...(progress && { progress }), ...(rungs?.length && { rungs }) } }
      : others;
    attempt((store) => store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, games: state.peek() })));
  };
  const of = (id: string) => (Object.hasOwn(state.value, id) ? state.value[id] : {});
  return {
    of,
    keepRound: (id, round) => change(id, (game) => ({ ...game, round })),
    keepProgress: (id, progress) => change(id, (game) => ({ ...game, progress })),
    keepRung(id, rung) {
      if (!isText(rung, 64)) return;
      change(id, (game) => {
        const current = game.rungs ?? [];
        return current.includes(rung) ? game : { ...game, rungs: [...current, rung].slice(-500) };
      });
    },
    keepView(id, view) {
      const { round } = of(id);
      if (round?.options.vue && round.options.vue !== view) change(id, (game) => ({ ...game, round: game.round && { ...game.round, options: { ...game.round.options, vue: view } } }));
    },
    forgetRound(id) {
      if (of(id).round) change(id, (game) => ({ ...game, round: undefined }));
    },
    erase: (id) => change(id, () => ({})),
    receive(text) {
      state.value = parseSaved(text);
    },
  };
}

export const saved = createSaved(() => window.localStorage);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) saved.receive(event.newValue);
  });
}

/** Keeps what the game says of its round, from its first step on. A round that ends leaves nothing to resume; one that is stopped or left does. */
export function followSaved(session: Pick<Session, 'state' | 'options'>, id: string, store: SavedStore, now = Date.now): () => void {
  return effect(() => {
    const state = session.state.value;
    if (!('game' in state)) return;
    const position = state.game.saves?.value;
    const progress = state.game.progress?.value;
    untracked(() => {
      if (progress && progress !== store.of(id).progress) store.keepProgress(id, progress);
      if (position === undefined) return;
      if (state.phase === 'ended') {
        if (store.of(id).round) store.keepRound(id, undefined);
      } else if (position !== '' && position !== store.of(id).round?.position) {
        store.keepRound(id, { position, options: session.options(), at: now() });
      }
    });
  });
}
