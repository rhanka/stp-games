// Extracted with git show v0.2.173:<path>. The win wrappers supply the values
// already in scope at the end of the old round, without running its game loop.
import { signal } from '@preact/signals';
import { piecesOf } from '../../games/grand-ressort/kept';
import { LEVELS } from '../../games/grand-ressort/levels';
import { LAST } from '../../games/grand-ressort/part';
import { PACES } from '../../games/grand-ressort/toy';
import { readLevel } from '../../platform';
import { PER_CHAPTER } from '../../tiles/layout';

// v0.2.173:src/shell/saved.ts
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
export interface SavedGame { readonly round?: SavedRound; readonly progress?: string }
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
    return round || progress ? [[id, { ...(round && { round }), ...(progress && { progress }) }]] : [];
  }));
}

export interface SavedStore {
  /** Follows the changes when a component calls it. */
  of(id: string): SavedGame;
  /** Undefined removes it. */
  keepRound(id: string, round: SavedRound | undefined): void;
  keepProgress(id: string, progress: string): void;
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
    const { round, progress } = next(before);
    state.value = round || progress ? { ...others, [id]: { ...(round && { round }), ...(progress && { progress }) } } : others;
    attempt((store) => store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, games: state.peek() })));
  };
  const of = (id: string) => (Object.hasOwn(state.value, id) ? state.value[id] : {});
  return {
    of,
    keepRound: (id, round) => change(id, (game) => ({ ...game, round })),
    keepProgress: (id, progress) => change(id, (game) => ({ ...game, progress })),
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

// v0.2.173:src/games/ponts-et-ilots/round.ts
export const regions = ['start', 'doubles', 'straits', 'bay'];
const progressPrefix = 'v1:';

/** Returns true when a stored progress string comes from a newer version. */
export const isNewerProgress = (raw: string) => Number(/^v(\d+):/.exec(raw)?.[1] ?? 0) > 1;

/** Returns the 60 completion marks for the current version, or an empty string. */
export const readProgress = (raw: string) =>
  raw.startsWith(progressPrefix) && /^[01]{60}$/.test(raw.slice(progressPrefix.length)) ? raw.slice(progressPrefix.length) : '';


export function winBridge(raw: string, chapter: string, level: number): string {
  const ctx = { options: { region: chapter } };
  const progress = signal(raw);
  const region = regions.indexOf(ctx.options.region);
  if (!isNewerProgress(progress.value) && region >= 0 && level >= 0 && level < 15) {
    const marks = [...(readProgress(progress.value) || '0'.repeat(60))];
    marks[region * 15 + level] = '1';
    progress.value = progressPrefix + marks.join('');
  }
  return progress.value;
}

// v0.2.173:src/games/bocaux-de-sable/index.ts
const parts = ['plage', 'hauts', 'cols', 'secrets', 'dunes'];
const total = PER_CHAPTER * parts.length;
// A damaged flag must never shift later puzzles into another slot.
export const flags = (value: string) => value.replace(/[^01]/gu, '0').slice(0, total).padEnd(total, '0');

export function winSand(raw: string, chapter: string, level: number): string {
  const part = Math.max(0, parts.indexOf(chapter));
  const offset = part * PER_CHAPTER;
  const progress = signal(raw);
  const i = offset + level;
  const done = flags(progress.value);
  progress.value = done.slice(0, i) + '1' + done.slice(i + 1);
  return progress.value;
}

// v0.2.173:src/games/grand-ressort/kept.ts
const longestRessort = 60 * 60 * 60 * 10;
type Best = Record<string, readonly [steps: number, gears: number]>;
export function readRessortBest(text: string | undefined): Best {
  const best: Best = {};
  try {
    const data = JSON.parse(text || '{}') as { version?: unknown; best?: unknown };
    if (data?.version !== 1 || typeof data.best !== 'object' || data.best === null) return best;
    for (const [key, value] of Object.entries(data.best).slice(0, 60)) {
      const [id, pace] = key.split('/');
      const level = LEVELS.find((one) => one.id === id);
      const gears = level ? piecesOf(readLevel(level)) : id === LAST.id ? LAST.gears : -1;
      if (gears >= 0 && key === `${id}/${pace}` && Object.hasOwn(PACES, pace) && Array.isArray(value) && value.length === 2 && value.every((one) => Number.isInteger(one) && one >= 0 && one <= longestRessort) && value[0] > 0 && value[1] <= gears) best[key] = [value[0], value[1]];
    }
  } catch {
    // Unreadable: the next level that is finished writes it again.
  }
  return best;
}
