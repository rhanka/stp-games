// The round to resume and the progress of each game, kept on this device.
import { profileKey, profileStore, type StorageEntries } from '../core/storage';
import { language } from '../core/i18n';
import { isRessortR2, ressortR2 } from '../core/ressortProgress';
import { effect, signal, untracked } from '@preact/signals';
import type { Session } from '../core/session';
import { hasLevelProgress, legacyProgress, mergeProgress, newerProgress, ressort } from './savedProgress';
import { decode, fields, newer, profileOf, tryStorage, withProfile } from './storageData';

export const STORAGE_KEY = profileKey('saved');
export const LEVELS_KEY = profileKey('levels');
const VERSION = 1;
/** Character limits for incoming game data. */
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
    || id === 'ponts-et-ilots' && Number(round.options.niveau) > 15
    || id === ressort && round.position.startsWith('2 '));
}

function classicRessortRound(round?: SavedRound): SavedRound | undefined {
  if (!round) return;
  const options = Object.fromEntries(Object.entries(round.options).filter(([key]) =>
    key === 'niveau' || key === 'allure' || key === 'vue'));
  return { ...round, options };
}

function keepRessortProgress(progress?: string) {
  return newerProgress(ressort, progress) || (progress?.length ?? 0) > LONGEST.progress;
}

function progressLimit(id: string) {
  return id !== ressort && hasLevelProgress(id) ? Infinity : LONGEST.progress;
}

function warnRessortSave() {
  globalThis.window?.alert(language === 'fr'
    ? 'La partie et les records du Grand Ressort n’ont pas pu être enregistrés. Ils restent disponibles tant que cette page est ouverte.'
    : 'Le Grand Ressort could not save your round and records. They remain available while this page stays open.');
}

/** `storage` is a function because reading `localStorage` can throw. Without it, a round can be resumed during the visit only. */
export function createSaved(storage: () => StorageEntries) {
  let visit: Games = Object.create(null);
  let resetRessort = false;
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
  function withVisit(id: string, stored?: SavedGame) {
    const pending = visit[id];
    if (!pending || id === ressort && resetRessort) return pending;
    return { ...joined(id, pending, stored), round: pending.round };
  }
  function refresh() {
    const pending = visit[ressort];
    visit = Object.create(null);
    const { games } = readBoth();
    if (pending) {
      visit[ressort] = pending;
      put(games, ressort, withVisit(ressort, games[ressort])!);
    }
    state.value = games;
  }

  function change(id: string, next: (game: SavedGame) => SavedGame, erase = false, retry = true) {
    const { saved, levels, games } = readBoth();
    const before = games[id] ?? {};
    const old = saved.games[id] ?? {};
    const remembered = visit[id];
    const local = withVisit(id, before);
    const game = next(id === ressort && local ? local : before);
    if (id === ressort) {
      if (!remembered && game === before) return;
      const { round, progress, rungs } = game;
      const extended = extendedRound(id, round);
      const priorLevels = levels.games[id];
      const previous = priorLevels?.progress;
      const protectLevels = !erase && keepRessortProgress(previous);
      const protectSaved = !erase && keepRessortProgress(old.progress);
      const full = progress && (extended || isRessortR2(progress) || protectSaved
        || saved.text === undefined || newer(saved.root.version, VERSION)) ? ressortR2(progress) : undefined;
      put(levels.games, id, {
        round: extended ? round : undefined,
        progress: protectLevels ? previous : full,
        rungs,
      });
      const keptLevels = !priorLevels && !levels.games[id] || write(LEVELS_KEY, levels);
      let keptSaved = false;
      if (keptLevels) {
        // A rollback tab may have written while this tab was writing levels.
        if (tryStorage(() => storage().getItem(STORAGE_KEY)) !== saved.text) {
          if (retry) return change(id, next, erase, false);
        } else {
          put(saved.games, id, {
            round: extended ? undefined : classicRessortRound(round),
            progress: protectSaved ? old.progress : legacyProgress(id, full ?? progress),
          });
          keptSaved = write(STORAGE_KEY, saved) === true;
        }
      }
      const visible = { ...game, progress: full ?? progress };
      if (keptLevels && keptSaved && !(protectLevels && full)) {
        delete visit[id];
        resetRessort = false;
      } else {
        visit[id] = visible;
        resetRessort ||= erase;
      }
      put(games, id, visible);
      state.value = Object.assign(games, visit);
      if (visit[id] && !remembered) warnRessortSave();
      return;
    }
    const visible = local ? next(local) : game;
    if (game === before && visible === (local ?? before)) return;
    const { round, progress, rungs } = game;
    const extended = extendedRound(id, round);
    const previous = levels.games[id]?.progress;
    put(levels.games, id, {
      round: extended ? round : undefined,
      progress: !erase && newerProgress(id, previous) ? previous : hasLevelProgress(id) ? progress : undefined,
      rungs,
    });
    const keptLevels = write(LEVELS_KEY, levels);
    const compatible = legacyProgress(id, progress);
    put(saved.games, id, {
      round: extended && keptLevels ? undefined : round,
      progress: !erase && (newerProgress(id, old.progress)
        || !keptLevels && progress && old.progress !== legacyProgress(id, old.progress)) ? old.progress : compatible,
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
      if (isText(progress, progressLimit(id))) {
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
    erase: (id: string) => change(id, () => ({}), true),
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
