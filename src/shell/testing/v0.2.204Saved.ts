// Extracted from origin/main (0.2.204, 1748e0343).
// Relative imports are adjusted and its savedProgress.ts is included below.
// The round to resume and the progress of each game, kept on this device.
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { effect, signal, untracked } from '@preact/signals';
import type { Session } from '../../core/session';
import { decode, fields, newer, profileOf, tryStorage, withProfile } from '../storageData';
import { formatProgress, isNewerProgress, mergeBridgeProgress, readProgress } from '../../core/bridgeProgress';
import { legacySandProgress, mergeSandProgress } from '../../core/sandProgress';

export const STORAGE_KEY = profileKey('saved');
export const LEVELS_KEY = profileKey('levels');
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
type Games = Record<string, SavedGame>;

const isText = (value: unknown, longest: number): value is string => typeof value === 'string' && value !== '' && value.length <= longest;

function roundOf(value: unknown): SavedRound | undefined {
  const { position, options, at } = fields(value);
  if (!isText(position, LONGEST.position)) return undefined;
  const strings = Object.entries(fields(options)).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return { position, options: Object.fromEntries(strings), at: typeof at === 'number' && Number.isFinite(at) ? at : 0 };
}

/** Reads each field on its own: a damaged one is left out, the others stay. */
function readGames(root: ReturnType<typeof decode>, levels: boolean): Games {
  const games: Games = Object.create(null);
  if (newer(root.version, VERSION)) return games;
  for (const [id, value] of Object.entries(fields((levels ? profileOf(root) : root).games))) {
    const { round, progress, rungs } = fields(value);
    put(games, id, {
      round: roundOf(round),
      progress: isText(progress, hasLevelProgress(id) ? Infinity : LONGEST.progress) ? progress : undefined,
      rungs: Array.isArray(rungs) ? rungs.filter(rung => isText(rung, 64)) : undefined,
    });
  }
  return games;
}

export const parseSaved = (text: string | null) => readGames(decode(text), false);

function put(games: Games, id: string, { round, progress, rungs }: SavedGame) {
  if (round || progress || rungs?.length) games[id] = { round, progress, rungs: rungs?.length ? rungs : undefined };
  else delete games[id];
}

function joined(id: string, saved: SavedGame = {}, levels: SavedGame = {}): SavedGame {
  return {
    round: saved.round ?? levels.round,
    progress: hasLevelProgress(id) ? mergeProgress(id, saved.progress, levels.progress) : saved.progress,
    rungs: [...new Set([...(saved.rungs ?? []), ...(levels.rungs ?? [])])],
  };
}

function extendedRound(id: string, round?: SavedRound) {
  return round && (id === 'bocaux-de-sable' && round.position.startsWith('v1/')
    || id === 'ponts-et-ilots' && Number(round.options.niveau) > 15);
}

/** `storage` is a function because reading `localStorage` can throw. Without it, a round can be resumed during the visit only. */
export function createSaved(storage: () => StorageEntries) {
  let visit: Games = Object.create(null);
  const read = (key: string) => {
    const text = tryStorage(() => storage().getItem(key));
    const root = decode(text);
    return { text, root, games: readGames(root, key === LEVELS_KEY) };
  };
  const write = (key: string, { text, root, games }: ReturnType<typeof read>) => {
    if (text === undefined || newer(root.version, VERSION)) return false;
    if (key === LEVELS_KEY && text === null && !Object.keys(games).length) return true;
    const data = key === LEVELS_KEY ? withProfile({ ...root, version: VERSION }, { games }) : { version: VERSION, games };
    return tryStorage(() => {
      const target = storage();
      const value = JSON.stringify(data);
      target.setItem(key, value);
      return target.getItem(key) === value;
    });
  };
  const readBoth = () => {
    const saved = read(STORAGE_KEY), levels = read(LEVELS_KEY);
    const games: Games = Object.create(null);
    for (const id of Object.keys({ ...saved.games, ...levels.games })) put(games, id, joined(id, saved.games[id], levels.games[id]));
    return { saved, levels, games };
  };
  const state = signal(readBoth().games);
  function refresh() {
    visit = Object.create(null);
    state.value = readBoth().games;
  }

  function change(id: string, next: (game: SavedGame) => SavedGame) {
    const { saved, levels, games } = readBoth();
    const before = games[id] ?? {};
    const old = saved.games[id] ?? {};
    const game = next(before);
    const remembered = visit[id];
    const local = remembered && { ...joined(id, remembered, before), round: remembered.round };
    const visible = local ? next(local) : game;
    if (game === before && visible === (local ?? before)) return;
    const { round, progress, rungs } = game;
    const extended = extendedRound(id, round);
    put(levels.games, id, { round: extended ? round : undefined, progress: hasLevelProgress(id) ? progress : undefined, rungs });
    const keptLevels = write(LEVELS_KEY, levels);
    const compatible = legacyProgress(id, progress);
    put(saved.games, id, {
      round: extended && keptLevels ? undefined : round,
      progress: !keptLevels && progress && old.progress !== legacyProgress(id, old.progress) ? old.progress : compatible,
      rungs: !keptLevels && rungs?.length ? old.rungs : undefined,
    });
    const keptSaved = write(STORAGE_KEY, saved);
    // A refused change is visible locally. Future writes still start from storage.
    if (keptSaved && keptLevels) delete visit[id];
    else visit[id] = visible;
    put(games, id, game);
    state.value = Object.assign(games, visit);
  }
  const of = (id: string) => state.value[id] ?? {};
  const keepRound = (id: string, round?: SavedRound) => change(id, game => ({ ...game, round }));
  return {
    of, keepRound, refresh,
    keepProgress(id: string, progress: string) {
      if (isText(progress, hasLevelProgress(id) ? Infinity : LONGEST.progress)) {
        change(id, game => ({ ...game, progress: mergeProgress(id, game.progress, progress) }));
      }
    },
    keepRung(id: string, rung: string) {
      if (isText(rung, 64)) change(id, game => ({ ...game, rungs: [...new Set([...(game.rungs ?? []), rung])] }));
    },
    keepView(id: string, view: string) {
      change(id, game => {
        const { round } = game;
        return round?.options.vue && round.options.vue !== view
          ? { ...game, round: { ...round, options: { ...round.options, vue: view } } }
          : game;
      });
    },
    forgetRound(id: string) {
      change(id, game => game.round ? { ...game, round: undefined } : game);
    },
    erase: (id: string) => change(id, () => ({})),
  };
}
export type SavedStore = ReturnType<typeof createSaved>;

export const saved = createSaved(profileStore);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === LEVELS_KEY || event.key === null) saved.refresh();
  });
}

/** Keeps what the game says of its round, from its first step on. A round that ends leaves nothing to resume; one that is stopped or left does. */
export function followSaved(session: Pick<Session, 'state' | 'options'>, id: string, store: SavedStore, now = Date.now): () => void {
  let previousProgress: string | undefined;
  return effect(() => {
    const state = session.state.value;
    if (!('game' in state)) return;
    const position = state.game.saves?.value;
    const progress = state.game.progress?.value;
    untracked(() => {
      if (progress && progress !== previousProgress && progress !== store.of(id).progress) store.keepProgress(id, progress);
      previousProgress = progress;
      if (position === undefined) return;
      if (state.phase === 'ended') {
        if (store.of(id).round) store.keepRound(id, undefined);
      } else if (position !== '' && position !== store.of(id).round?.position) {
        store.keepRound(id, { position, options: session.options(), at: now() });
      }
    });
  });
}

// src/shell/savedProgress.ts
const bridges = 'ponts-et-ilots';
const sand = 'bocaux-de-sable';

/** Only these games changed their progress format after v0.2.173. */
const hasLevelProgress = (id: string) => id === bridges || id === sand;

function legacyProgress(id: string, progress?: string): string | undefined {
  if (!progress) return;
  if (id === sand) return isNewerProgress(progress) ? undefined : legacySandProgress(progress);
  if (id !== bridges) return progress;
  const bits = readProgress(progress);
  return bits ? formatProgress(bits, 0) : undefined;
}

/** Keeps the union of wins. Where both copies specify a mode, the second one is the latest. */
function mergeProgress(id: string, first?: string, second?: string): string | undefined {
  if (!first || !second) return first || second;
  if (!hasLevelProgress(id)) return second;
  if (isNewerProgress(second)) return first;
  if (isNewerProgress(first)) return second;
  return (id === bridges ? mergeBridgeProgress(first, second) : mergeSandProgress(first, second)) || undefined;
}
