// Frozen from the 0.2.195 view store, without the global singleton.
import { deviceKey } from '../../core/storage';
// The view, 2D or 3D, last chosen for each game. It stays on this device: one versioned entry, no network.
export const STORAGE_KEY = deviceKey('view');
const VERSION = 1;

type Views = Readonly<Record<string, string>>;

/** Reads each game on its own: a damaged entry, or one of another version, is ignored. */
export function parseViews(text: string | null): Views {
  let data: unknown;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || !('version' in data) || data.version !== VERSION || !('views' in data)) return {};
  const { views } = data;
  if (typeof views !== 'object' || views === null) return {};
  return Object.fromEntries(Object.entries(views).filter(([, view]) => typeof view === 'string'));
}

export interface ViewStore {
  /** The options that show a game as it was last chosen: none for a game never changed. */
  of(id: string): Readonly<Record<string, string>>;
  choose(id: string, view: string): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, the choice lasts for the visit. */
export function createViewStore(storage: () => Storage): ViewStore {
  /** Chosen on this page. */
  const chosen: Record<string, string> = {};
  /** Read again each time: another tab may have written for other games. */
  const all = (): Views => {
    try {
      return { ...parseViews(storage().getItem(STORAGE_KEY)), ...chosen };
    } catch {
      return chosen;
    }
  };
  return {
    of(id): Readonly<Record<string, string>> {
      const view = all()[id];
      return view === undefined ? {} : { vue: view };
    },
    choose(id, view) {
      chosen[id] = view;
      try {
        storage().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, views: all() }));
      } catch {
        // Kept for the visit only.
      }
    },
  };
}
