// The ratings given by the player. They stay on this device: one versioned entry, no network.
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';

export const STORAGE_KEY = profileKey('ratings');
const VERSION = 1;

/** Counted as the `maxlength` of a text field does: a line break is one, most emoji are two. */
export const MAX_COMMENT = 500;

export const STARS = [1, 2, 3, 4, 5] as const;
export type Stars = (typeof STARS)[number];

export interface Rating {
  readonly stars: Stars;
  /** Empty when the player wrote nothing. Plain text, with its line breaks. */
  readonly comment: string;
}

export interface GameRating extends Rating {
  readonly gameId: string;
}

/** All that is needed to read and change ratings. `list` and `get` follow the changes when a component calls them. */
export interface RatingStore {
  list(): GameRating[];
  get(gameId: string): Rating | undefined;
  /** Replaces the rating of the game, if there is one. */
  put(gameId: string, rating: Rating): void;
  remove(gameId: string): void;
}

/** What only this device knows. */
export interface DeviceRatings extends RatingStore {
  /** False when a change could not be written: it then lasts for the visit. */
  readonly kept: ReadonlySignal<boolean>;
  /** True when the player must not be invited to rate this game again: refused once, or rated then deleted. */
  dismissed(gameId: string): boolean;
  dismiss(gameId: string): void;
  /** Takes the text written by another tab, or null when it cleared the storage. */
  receive(text: string | null): void;
}

interface State {
  readonly ratings: ReadonlyMap<string, Rating>;
  readonly dismissed: ReadonlySet<string>;
}

/** Two absent ratings are the same. */
export const sameRating = (a: Rating | undefined, b: Rating | undefined) => a?.stars === b?.stars && a?.comment === b?.comment;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function cleanComment(text: string): string {
  const cut = text.replace(/\r\n?/g, '\n').trim().slice(0, MAX_COMMENT);
  return cut.replace(/[\uD800-\uDBFF\u200D]+$/, '').trimEnd(); // not half of an emoji, nor the joiner of its missing part
}

function readRating(value: unknown): Rating | undefined {
  if (!isObject(value)) return undefined;
  const stars = STARS.find((known) => known === value.stars);
  return stars && { stars, comment: typeof value.comment === 'string' ? cleanComment(value.comment) : '' };
}

function decode(text: string | null): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    return isObject(data) ? data : {};
  } catch {
    return {};
  }
}

/** Reads each rating on its own: a damaged one is left out, the others stay. */
function parse(text: string | null): State {
  const data = decode(text);
  const sound = data.version === VERSION ? data : {};
  return {
    ratings: new Map(Object.entries(isObject(sound.ratings) ? sound.ratings : {}).flatMap(([gameId, value]) => {
      const rating = readRating(value);
      return rating ? [[gameId, rating] as const] : [];
    })),
    dismissed: new Set(Array.isArray(sound.dismissed) ? sound.dismissed.filter((id) => typeof id === 'string') : []),
  };
}

const serialize = ({ ratings, dismissed }: State) =>
  JSON.stringify({ version: VERSION, ratings: Object.fromEntries(ratings), dismissed: [...dismissed] });

/** Written by a later release, in a tab opened after an update. It holds texts of the player: never overwrite it. */
const isNewer = (text: string | null) => Number(decode(text).version) > VERSION;

/** `storage` is a function because reading `localStorage` can throw. Without it, ratings last for the visit. */
export function createRatings(storage: () => StorageEntries): DeviceRatings {
  const read = (): string | null | undefined => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return undefined; // no storage: the memory is all there is
    }
  };
  const write = (text: string): boolean => {
    try {
      const store = storage();
      if (isNewer(store.getItem(STORAGE_KEY))) return false;
      store.setItem(STORAGE_KEY, text);
      // Some private modes accept a write and forget it.
      return store.getItem(STORAGE_KEY) === text;
    } catch {
      return false;
    }
  };

  /** What the device held when it was last read. */
  let device = parse(read() ?? null);
  const state = signal(device);
  const kept = signal(true);
  /** Games whose last change could not be written: only the memory has it. */
  const unsaved = new Set<string>();

  /** What the device holds, with the changes that only the memory has. */
  const merge = () => {
    const mine = state.peek();
    const next = { ratings: new Map(device.ratings), dismissed: new Set(device.dismissed) };
    for (const gameId of unsaved) {
      const rating = mine.ratings.get(gameId);
      if (rating) next.ratings.set(gameId, rating);
      else next.ratings.delete(gameId);
      if (mine.dismissed.has(gameId)) next.dismissed.add(gameId);
    }
    return next;
  };

  /**
   * Applies a change to what the device holds now: another tab may have rated another game. For the same game, the last
   * write wins.
   */
  const change = (gameId: string, apply: (ratings: Map<string, Rating>, dismissed: Set<string>) => void) => {
    const stored = read();
    if (stored !== undefined) device = parse(stored);
    const next = merge();
    apply(next.ratings, next.dismissed);
    state.value = next;
    kept.value = write(serialize(next));
    if (kept.value) {
      device = next;
      unsaved.clear();
    } else {
      unsaved.add(gameId);
    }
  };

  return {
    kept,
    list: () => [...state.value.ratings].map(([gameId, rating]) => ({ gameId, ...rating })),
    get: (gameId) => state.value.ratings.get(gameId),
    put(gameId, rating) {
      const clean = readRating(rating);
      if (clean) change(gameId, (ratings) => ratings.set(gameId, clean));
    },
    remove: (gameId) => change(gameId, (ratings, dismissed) => {
      ratings.delete(gameId);
      dismissed.add(gameId);
    }),
    dismissed: (gameId) => state.value.dismissed.has(gameId),
    dismiss: (gameId) => change(gameId, (_, dismissed) => dismissed.add(gameId)),
    receive(text) {
      const before = device;
      device = parse(text);
      for (const gameId of [...unsaved]) {
        // Cleared by the player, or rated again in the other tab: that is the last word.
        if (text === null || !sameRating(before.ratings.get(gameId), device.ratings.get(gameId))) unsaved.delete(gameId);
      }
      state.value = merge();
      kept.value = unsaved.size === 0;
    },
  };
}

export const ratings = createRatings(profileStore);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) ratings.receive(event.newValue);
  });
}
