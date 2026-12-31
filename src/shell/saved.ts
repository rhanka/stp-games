// The round to resume and the progress of each game, kept on this device.
import { profileKey, profileStore, type StorageEntries } from '../core/storage';
import { effect, signal, untracked } from '@preact/signals';
import type { Session } from '../core/session';
import { hasLevelProgress, mergeProgress, newerProgress, saveFormat } from './savedProgress';
import { decode, fields, newer, profileOf, tryStorage, withProfile } from './storageData';

export const STORAGE_KEY = profileKey('saved');
export const LEVELS_KEY = profileKey('levels');
const VERSION = 1;
// The published levels reader rewrites the classic game entry.
const R2_ID = 'grand-ressort/r2';
const levelIdOf = (id: string) => id === 'grand-ressort' ? R2_ID : id;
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
      progress: isText(progress, hasLevelProgress(id) || levels && id === R2_ID ? Infinity : LONGEST.progress) ? progress : undefined,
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
  const round = saved.round ?? levels.round;
  const progress = hasLevelProgress(id) ? mergeProgress(saveFormat(id), saved.progress, levels.progress) : saved.progress;
  const rungs = [...new Set([...(saved.rungs ?? []), ...(levels.rungs ?? [])])];
  return round || progress || rungs.length ? { round, progress, rungs: rungs.length ? rungs : undefined } : {};
}

/** `storage` is a function because reading `localStorage` can throw. Without it, a round can be resumed during the visit only. */
export function createSaved(storage: () => StorageEntries) {
  const visit: Games = Object.create(null);
  const resets = new Set<string>();
  const notices = new Set<string>();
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
  const readBoth = () => ({
    saved: read(STORAGE_KEY),
    levels: read(LEVELS_KEY),
    changed: undefined as { id: string; game: SavedGame } | undefined,
  });
  const state = signal(readBoth());
  const levelGame = (id: string, games: Games) => games[levelIdOf(id)] ?? games[id];
  const combine = (id: string, disk: ReturnType<typeof readBoth>) => joined(id, disk.saved.games[id], levelGame(id, disk.levels.games));
  function withVisit(id: string, stored: SavedGame) {
    const pending = visit[id];
    return pending && (resets.has(id) ? pending : { ...joined(id, pending, stored), round: pending.round });
  }
  function refresh() {
    for (const id of Object.keys(visit)) {
      if (!saveFormat(id)?.full) delete visit[id];
    }
    state.value = readBoth();
  }

  function change(id: string, next: (game: SavedGame) => SavedGame, erase = false, retry = true) {
    const disk = readBoth();
    const { saved, levels } = disk;
    const format = saveFormat(id);
    // Only the game knows how to combine these copies. Explicit erase can still clear them.
    if (hasLevelProgress(id) && !format && !erase) return;
    const fullProgress = format?.full;
    const strict = !!fullProgress;
    erase ||= resets.has(id);
    const before = combine(id, disk);
    const old = saved.games[id] ?? {};
    const levelId = levelIdOf(id);
    const priorLevels = levelGame(id, levels.games);
    const remembered = visit[id];
    const local = withVisit(id, before);
    const base = strict && local ? local : before;
    const game = next(base);
    const visible = !strict && local ? next(local) : game;
    if (game === base && (strict ? !remembered : visible === (local ?? before))) return;
    const { round, progress, rungs } = game;
    const extended = !!round && format?.extended(round);
    const protect = (text?: string) => !erase && !!format && (newerProgress(text, format)
      || (text?.length ?? 0) > (format.limit ?? Infinity));
    const protectLevels = protect(priorLevels?.progress);
    const protectSaved = protect(old.progress);
    const full = progress && (fullProgress
      ? fullProgress(progress, !!(extended || protectSaved || saved.text === undefined || newer(saved.root.version, VERSION)))
      : format && progress);
    if (levelId !== id) delete levels.games[id];
    put(levels.games, levelId, { round: extended ? round : undefined, progress: protectLevels ? priorLevels?.progress : full, rungs });
    const keptLevels = strict && !priorLevels && !levels.games[levelId] || write(LEVELS_KEY, levels);
    const classic = (text?: string) => text && format ? format.legacy(text) : text;
    let keptSaved = false;
    if (strict && keptLevels && tryStorage(() => storage().getItem(STORAGE_KEY)) !== saved.text) {
      // A rollback tab may have written while this tab was writing levels.
      if (retry) return change(id, next, erase, false);
    } else if (!strict || keptLevels) {
      put(saved.games, id, {
        round: extended && keptLevels ? undefined : round && (format?.classicRound?.(round) ?? round),
        progress: protectSaved || !keptLevels && progress && old.progress !== classic(old.progress)
          ? old.progress : classic(full ?? progress),
        rungs: !keptLevels && rungs?.length ? old.rungs : undefined,
      });
      keptSaved = write(STORAGE_KEY, saved) === true;
    }
    const result = { ...visible, progress: strict ? full ?? progress : visible.progress };
    if (keptSaved && keptLevels && !(strict && protectLevels && full)) {
      delete visit[id];
      resets.delete(id);
      notices.delete(id);
    } else {
      visit[id] = result;
      if (strict && erase) resets.add(id);
      if (format?.notice && !remembered && (round !== before.round || progress !== before.progress || rungs !== before.rungs)) notices.add(id);
    }
    disk.changed = { id, game: result };
    state.value = disk;
  }

  const of = (id: string) => {
    const disk = state.value;
    if (disk.changed?.id === id) return disk.changed.game;
    const stored = combine(id, disk);
    return (saveFormat(id)?.full ? withVisit(id, stored) : visit[id]) ?? stored;
  };
  const keepRound = (id: string, round?: SavedRound) => change(id, game => ({ ...game, round }));
  return {
    of, keepRound, refresh,
    takeNotice: (id: string) => notices.delete(id) ? saveFormat(id)?.notice?.() : undefined,
    keepProgress(id: string, progress: string) {
      const format = saveFormat(id);
      if (isText(progress, format ? format.limit ?? Infinity : LONGEST.progress)) {
        change(id, game => ({ ...game, progress: format ? mergeProgress(format, game.progress, progress) : progress }));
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
export function followSaved(session: Pick<Session, 'state' | 'options'>, id: string, store: SavedStore, now = Date.now, notice?: (text?: string) => void): () => void {
  let previousProgress: string | undefined;
  return effect(() => {
    const state = session.state.value;
    if (!('game' in state)) return;
    const position = state.game.saves?.value;
    const progress = state.game.progress?.value;
    untracked(() => {
      if (progress && progress !== previousProgress && progress !== store.of(id).progress) store.keepProgress(id, progress);
      previousProgress = progress;
      if (state.phase === 'ended') {
        if (position !== undefined && store.of(id).round) store.keepRound(id, undefined);
      } else if (position && position !== store.of(id).round?.position) {
        store.keepRound(id, { position, options: session.options(), at: now() });
      }
      if (notice) {
        if (state.phase === 'playing') notice();
        else {
          const text = store.takeNotice(id);
          if (text) notice(text);
        }
      }
    });
  });
}
