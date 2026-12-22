// What the player chose in the catalogue. It stays on this device: one versioned entry, no score, no network.
import { signal, type ReadonlySignal } from '@preact/signals';
import { allowAll, type SessionPolicy } from '../../core/session';

export const STORAGE_KEY = 'stp-games.catalogue';
const VERSION = 1;

export const SORTS = ['name', 'recent', 'category', 'rating'] as const;
export type Sort = (typeof SORTS)[number];

export interface Preferences {
  /** Game ids, in the order of the player. An id without a game is kept and ignored. */
  readonly pinned: readonly string[];
  readonly sort: Sort;
  /** Start of the last round of each game, in milliseconds since the epoch. */
  readonly played: Readonly<Record<string, number>>;
}

export const DEFAULTS: Preferences = { pinned: [], sort: 'name', played: {} };

/** Reads each field on its own: a damaged one falls back to its default, another version is ignored. */
export function parsePreferences(text: string | null): Preferences {
  let data: unknown;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return DEFAULTS;
  }
  if (typeof data !== 'object' || data === null || !('version' in data) || data.version !== VERSION) return DEFAULTS;
  const { pinned, sort, played } = data as Record<string, unknown>;
  return {
    pinned: Array.isArray(pinned) ? [...new Set(pinned.filter((id) => typeof id === 'string'))] : DEFAULTS.pinned,
    sort: SORTS.find((known) => known === sort) ?? DEFAULTS.sort,
    played: typeof played === 'object' && played !== null
      ? Object.fromEntries(Object.entries(played).filter(([, time]) => Number.isFinite(time)))
      : DEFAULTS.played,
  };
}

export interface PreferenceStore {
  readonly state: ReadonlySignal<Preferences>;
  /** Pins a game after the others, or removes its pin. */
  togglePin(id: string): void;
  /** Exchanges the places of two pinned games. */
  swapPins(a: string, b: string): void;
  setSort(sort: Sort): void;
  markPlayed(id: string, time: number): void;
  /** Takes the text written by another tab. */
  receive(text: string | null): void;
  /** Removes the entry from the device. */
  erase(): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, choices last for the visit. */
export function createPreferences(storage: () => Storage): PreferenceStore {
  const attempt = <T>(use: (storage: Storage) => T): T | null => {
    try {
      return use(storage());
    } catch {
      return null;
    }
  };
  const state = signal(parsePreferences(attempt((store) => store.getItem(STORAGE_KEY))));
  const change = (part: Partial<Preferences>) => {
    state.value = { ...state.peek(), ...part };
    attempt((store) => store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...state.peek() })));
  };

  return {
    state,
    togglePin(id) {
      const { pinned } = state.peek();
      change({ pinned: pinned.includes(id) ? pinned.filter((other) => other !== id) : [...pinned, id] });
    },
    swapPins(a, b) {
      const { pinned } = state.peek();
      if (!pinned.includes(a) || !pinned.includes(b)) return;
      change({ pinned: pinned.map((id) => (id === a ? b : id === b ? a : id)) });
    },
    setSort: (sort) => change({ sort }),
    markPlayed: (id, time) => change({ played: { ...state.peek().played, [id]: time } }),
    receive(text) {
      state.value = parsePreferences(text);
    },
    erase() {
      state.value = DEFAULTS;
      attempt((store) => store.removeItem(STORAGE_KEY));
    },
  };
}

export const preferences = createPreferences(() => window.localStorage);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) preferences.receive(event.newValue);
  });
}

/** Session policy that notes when a game was last played, and nothing else about the round. */
export const rememberRounds: SessionPolicy = {
  ...allowAll,
  record(event) {
    if (event.type === 'round-start') preferences.markPlayed(event.gameId, event.startedAt);
  },
};
