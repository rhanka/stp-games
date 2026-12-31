import { deviceKey, localStore } from '../core/storage';
// Page preferences stay on this device in one versioned entry.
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
  of(id: string, remembered?: readonly string[]): Readonly<Record<string, string>>;
  choose(id: string, value: string, option?: string): void;
}

// Keep the original keys for view preferences. Other options are scoped to their game.
const optionKey = (id: string, option: string) => option === 'vue' ? id : `${id}/${option}`;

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
    of(id, remembered = []) {
      const saved = all();
      const options: Record<string, string> = {};
      for (const option of ['vue', ...remembered]) {
        const value = saved[optionKey(id, option)];
        if (value !== undefined) options[option] = value;
      }
      return options;
    },
    choose(id, value, option = 'vue') {
      chosen[optionKey(id, option)] = value;
      try {
        storage().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, views: all() }));
      } catch {
        // Kept for the visit only.
      }
    },
  };
}

export const views = createViewStore(localStore);
