import { profileKey, profileStore, type StorageEntries } from '../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';
import type { Stars } from '../shell/ratings/store';

export const OPINIONS_STORAGE_KEY = profileKey('opinions');
export const MAX_OPINION_TEXT = 500;
const VERSION = 1;
const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

export interface OpinionDraft {
  readonly stars: Stars | null;
  /** Plain text, line breaks kept, at most 500 UTF-16 code units as HTML `maxlength` counts. */
  readonly text: string;
}

export interface DraftStore {
  readonly kept: ReadonlySignal<boolean>;
  isAdult(): boolean;
  setAdult(adult: boolean): void;
  getDraft(gameId: string): OpinionDraft | undefined;
  setDraft(gameId: string, draft: OpinionDraft): void;
  clearDraft(gameId: string): void;
  clearAllDrafts(): void;
  getReturning(): string | null;
  setReturning(gameId: string | null): void;
  /** Clears adult flag, returning marker and all drafts (used after a confirmed 200 erasure). */
  resetAfterErase(): void;
  /** Applies an update from another tab, or `null` when storage was cleared. */
  receive(raw: string | null): void;
}

interface StoredState {
  readonly adult: boolean;
  readonly returning: string | null;
  readonly drafts: ReadonlyMap<string, OpinionDraft>;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValidId = (value: unknown): value is string =>
  typeof value === 'string' && ID_RE.test(value);

const isStars = (value: unknown): value is Stars =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;

/** Trims and caps like HTML `maxlength`, without keeping half of an emoji or a trailing ZWJ. */
export function cleanOpinionText(text: string): string {
  const cut = text.replace(/\r\n?/g, '\n').trim().slice(0, MAX_OPINION_TEXT);
  return cut.replace(/[\uD800-\uDBFF\u200D]+$/, '').trimEnd();
}

function readDraft(value: unknown): OpinionDraft | undefined {
  if (!isObject(value)) return undefined;
  const stars = value.stars === null ? null : isStars(value.stars) ? value.stars : undefined;
  if (stars === undefined) return undefined;
  const text = typeof value.text === 'string' ? cleanOpinionText(value.text) : '';
  return { stars, text };
}

function decode(raw: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null');
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Never stores, reads or preserves a birth year or any unknown field. */
function parse(raw: string | null): StoredState {
  const data = decode(raw);
  const sound = data.version === VERSION ? data : {};
  const drafts = new Map<string, OpinionDraft>();
  if (isObject(sound.drafts)) {
    for (const [gameId, value] of Object.entries(sound.drafts)) {
      if (!isValidId(gameId)) continue;
      const draft = readDraft(value);
      if (draft) drafts.set(gameId, draft);
    }
  }
  return {
    adult: sound.adult === true,
    returning: isValidId(sound.returning) ? sound.returning : null,
    drafts,
  };
}

function serialize(state: StoredState): string {
  const drafts: Record<string, OpinionDraft> = {};
  for (const [gameId, draft] of state.drafts) {
    drafts[gameId] = { stars: draft.stars, text: draft.text };
  }
  return JSON.stringify({
    version: VERSION,
    adult: state.adult,
    returning: state.returning,
    drafts,
  });
}

/** Entries written by a later version must never be overwritten. */
const isNewer = (raw: string | null): boolean => {
  const version = decode(raw).version;
  return typeof version === 'number' && Number.isFinite(version) && version > VERSION;
};

/**
 * Keeps drafts and the boolean `adult` flag under the one key above (version 1).
 * When storage is unavailable, full or holds a newer version, changes last for the visit only.
 */
export function createDraftStore(storage: () => StorageEntries): DraftStore {
  const read = (): string | null | undefined => {
    try {
      return storage().getItem(OPINIONS_STORAGE_KEY);
    } catch {
      return undefined;
    }
  };

  const write = (text: string): boolean => {
    try {
      const store = storage();
      if (isNewer(store.getItem(OPINIONS_STORAGE_KEY))) return false;
      store.setItem(OPINIONS_STORAGE_KEY, text);
      return store.getItem(OPINIONS_STORAGE_KEY) === text;
    } catch {
      return false;
    }
  };

  let device = parse(read() ?? null);
  const state = signal<StoredState>(device);
  const kept = signal(true);

  const commit = (apply: (next: { adult: boolean; returning: string | null; drafts: Map<string, OpinionDraft> }) => void) => {
    const stored = read();
    const keepMemory = stored === undefined || !kept.peek();
    if (stored !== undefined) {
      if (isNewer(stored)) {
        // Keep in-memory state for the visit, never touching the newer entry on disk.
        const current = state.peek();
        const memNext = { adult: current.adult, returning: current.returning, drafts: new Map(current.drafts) };
        apply(memNext);
        state.value = memNext;
        kept.value = false;
        return;
      }
      if (!keepMemory) device = parse(stored);
    }
    const base = keepMemory ? state.peek() : device;
    const next = { adult: base.adult, returning: base.returning, drafts: new Map(base.drafts) };
    apply(next);
    state.value = next;
    const saved = write(serialize(next));
    kept.value = saved;
    if (saved) device = next;
  };

  return {
    kept,
    isAdult: () => state.value.adult,
    setAdult(adult) {
      commit((next) => {
        next.adult = adult;
      });
    },
    getDraft: (gameId) => state.value.drafts.get(gameId),
    setDraft(gameId, draft) {
      if (!isValidId(gameId)) return;
      const clean = readDraft(draft);
      if (!clean) return;
      commit((next) => {
        next.drafts.set(gameId, clean);
      });
    },
    clearDraft(gameId) {
      commit((next) => {
        next.drafts.delete(gameId);
      });
    },
    clearAllDrafts() {
      commit((next) => {
        next.drafts.clear();
      });
    },
    getReturning: () => state.value.returning,
    setReturning(gameId) {
      const valid = gameId !== null && isValidId(gameId) ? gameId : null;
      commit((next) => {
        next.returning = valid;
      });
    },
    resetAfterErase() {
      commit((next) => {
        next.adult = false;
        next.returning = null;
        next.drafts.clear();
      });
    },
    receive(raw) {
      device = parse(raw);
      state.value = device;
      kept.value = !isNewer(raw);
    },
  };
}

export const opinionsDraft = createDraftStore(profileStore);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === OPINIONS_STORAGE_KEY || event.key === null) {
      opinionsDraft.receive(event.newValue);
    }
  });
}
