// Device-side helpers and versioned storage for the account flow.
// Stores ONLY `adult: true`, the unsent opinion draft, the game to return to after sign-in, and a session-end counter.
// The birth year is NEVER stored or sent.
import { deviceKey, localStore, slot } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';
import { MAX_COMMENT, STARS, type Stars } from '../ratings/store';

export const ACCOUNT_STORAGE_KEY = deviceKey('account');
const STORAGE_VERSION = 1;
const MIN_ADULT_AGE = 19;
const MIN_BIRTH_YEAR = 1900;

export const MAX_OPINION_TEXT = MAX_COMMENT;

export interface OpinionDraft {
  readonly stars: Stars | null;
  readonly text: string;
  readonly version?: string;
}

export interface StoredAccountState {
  readonly adult: boolean;
  readonly drafts: Readonly<Record<string, OpinionDraft>>;
  readonly pendingGameId: string | null;
  readonly session: number;
}

const EMPTY_STATE: StoredAccountState = { adult: false, drafts: {}, pendingGameId: null, session: 0 };

export type BirthYearResult = 'adult' | 'minor' | 'invalid';

/** Evaluates the birth year in memory only: 19 or more is an adult. Never stores or sends it. */
export function evaluateBirthYear(raw: string, currentYear: number): BirthYearResult {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return 'invalid';
  const year = Number(trimmed);
  if (year < MIN_BIRTH_YEAR || year > currentYear) return 'invalid';
  return currentYear - year >= MIN_ADULT_AGE ? 'adult' : 'minor';
}

/** Keeps the text within HTML maxlength units, trimmed, without splitting an emoji surrogate pair. */
export function cleanOpinionText(text: string): string {
  const cut = text.replace(/\r\n?/g, '\n').trim().slice(0, MAX_OPINION_TEXT);
  return cut.replace(/[\uD800-\uDBFF\u200D]+$/, '').trimEnd();
}

/** Game version allowed by CONTRACT.md: letters, digits, `.`, `_`, `-`, 32 chars at most. */
export function sanitizeVersion(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const token = raw.trim().split(/\s+/, 1)[0];
  return /^[A-Za-z0-9._-]{1,32}$/.test(token) ? token : undefined;
}

function hasBadSegments(pathPart: string): boolean {
  return pathPart.split('/').some((segment) => segment === '.' || segment === '..');
}

/** Validates a same-origin return_to path per CONTRACT.md; invalid values fall back to "/". */
export function sanitizeReturnTo(raw: string): string {
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (raw.includes('%') || raw.includes('\\') || raw.includes('//') || /\s/.test(raw)) return '/';
  const [beforeHash, hash = ''] = raw.split('#', 2);
  const [pathname] = beforeHash.split('?', 2);
  if (hasBadSegments(pathname)) return '/';
  if (hash && hasBadSegments(hash)) return '/';
  return raw;
}

/** Encodes the validated return_to path once for `/auth/login`. */
export function buildLoginUrl(returnTo: string): string {
  return `/auth/login?return_to=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseDraft(value: unknown): OpinionDraft | null {
  if (!isRecord(value)) return null;
  const stars = value.stars === null
    ? null
    : STARS.find((known) => known === value.stars) ?? undefined;
  if (stars === undefined) return null;
  const text = typeof value.text === 'string' ? cleanOpinionText(value.text) : '';
  const version = sanitizeVersion(typeof value.version === 'string' ? value.version : undefined);
  return version ? { stars, text, version } : { stars, text };
}

function decode(text: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(text ?? 'null');
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseState(text: string | null): StoredAccountState {
  const data = decode(text);
  if (data.version !== STORAGE_VERSION) return EMPTY_STATE;
  const drafts: Record<string, OpinionDraft> = {};
  if (isRecord(data.drafts)) {
    for (const [gameId, rawDraft] of Object.entries(data.drafts)) {
      const draft = parseDraft(rawDraft);
      if (draft) drafts[gameId] = draft;
    }
  }
  const session = typeof data.session === 'number' && Number.isSafeInteger(data.session) && data.session >= 0
    ? data.session
    : 0;
  return {
    adult: data.adult === true,
    drafts,
    pendingGameId: typeof data.pendingGameId === 'string' && data.pendingGameId.length > 0
      ? data.pendingGameId
      : null,
    session,
  };
}

const serialize = (state: StoredAccountState) =>
  JSON.stringify({
    version: STORAGE_VERSION,
    adult: state.adult,
    drafts: state.drafts,
    pendingGameId: state.pendingGameId,
    ...(state.session > 0 ? { session: state.session } : {}),
  });

const isNewer = (text: string | null) => Number(decode(text).version) > STORAGE_VERSION;

function isSessionEndMessage(data: unknown): number | null {
  if (!isRecord(data) || data.type !== 'session_end') return null;
  const { session } = data;
  return typeof session === 'number' && Number.isSafeInteger(session) && session > 0 ? session : null;
}

function postSessionEnd(session: number): void {
  if (typeof BroadcastChannel !== 'function') return;
  try {
    const channel = new BroadcastChannel(ACCOUNT_STORAGE_KEY);
    try {
      channel.postMessage({ type: 'session_end', session });
    } finally {
      channel.close();
    }
  } catch {
    // Cross-tab fallback is unavailable in this environment.
  }
}

export interface AccountStore {
  readonly kept: ReadonlySignal<boolean>;
  isAdult(): boolean;
  setAdult(adult: boolean): void;
  forgetAdult(): void;
  getDraft(gameId: string): OpinionDraft | null;
  setDraft(gameId: string, draft: OpinionDraft): void;
  clearDraft(gameId: string): void;
  getPendingGame(): string | null;
  setPendingGame(gameId: string | null): void;
  getSession(): number;
  syncSession(raw?: string | null): number;
  applySessionEnd(session: number): boolean;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, state lasts for the visit. */
export function createAccountStore(storage: () => Storage): AccountStore {
  const read = (): string | null | undefined => {
    try {
      return storage().getItem(ACCOUNT_STORAGE_KEY);
    } catch {
      return undefined;
    }
  };
  const write = (text: string): boolean => {
    try {
      const target = storage();
      if (isNewer(target.getItem(ACCOUNT_STORAGE_KEY))) return false;
      target.setItem(ACCOUNT_STORAGE_KEY, text);
      return target.getItem(ACCOUNT_STORAGE_KEY) === text;
    } catch {
      return false;
    }
  };

  let current = parseState(read() ?? null);
  let publishing = false;
  const kept = signal(true);

  const refresh = (): StoredAccountState => {
    const raw = read();
    if (raw !== undefined && kept.peek()) {
      const parsed = parseState(raw);
      if (parsed.session >= current.session) current = parsed;
    }
    return current;
  };

  const commit = (update: (prev: StoredAccountState) => StoredAccountState) => {
    current = update(refresh());
    kept.value = write(serialize(current));
  };

  return {
    kept,
    isAdult: () => refresh().adult,
    setAdult: (adult) => commit((prev) => ({ ...prev, adult })),
    forgetAdult: () => {
      commit((prev) => ({
        ...prev,
        adult: false,
        pendingGameId: null,
        session: prev.session + 1,
      }));
      if (!kept.peek()) {
        publishing = true;
        try {
          postSessionEnd(current.session);
        } finally {
          publishing = false;
        }
      }
    },
    getDraft: (gameId) => (Object.hasOwn(current.drafts, gameId) ? current.drafts[gameId] : null),
    setDraft: (gameId, draft) => {
      const clean: OpinionDraft = draft.version
        ? { stars: draft.stars, text: cleanOpinionText(draft.text), version: sanitizeVersion(draft.version) }
        : { stars: draft.stars, text: cleanOpinionText(draft.text) };
      commit((prev) => ({ ...prev, drafts: { ...prev.drafts, [gameId]: clean } }));
    },
    clearDraft: (gameId) => commit((prev) => {
      const nextDrafts = { ...prev.drafts };
      delete nextDrafts[gameId];
      return {
        ...prev,
        drafts: nextDrafts,
        pendingGameId: prev.pendingGameId === gameId ? null : prev.pendingGameId,
      };
    }),
    getPendingGame: () => current.pendingGameId,
    setPendingGame: (gameId) => commit((prev) => ({ ...prev, pendingGameId: gameId })),
    getSession: () => current.session,
    syncSession: (raw) => {
      const nextRaw = raw !== undefined ? raw : read();
      if (nextRaw === undefined) return current.session;
      const next = parseState(nextRaw);
      if (next.session > current.session) current = next;
      return next.session;
    },
    applySessionEnd: (session) => {
      if (publishing || session <= current.session) return false;
      current = {
        ...current,
        adult: false,
        pendingGameId: null,
        session,
      };
      return true;
    },
  };
}

const ignore = () => {};
export const accountStore: AccountStore = slot ? {
  kept: signal(true),
  isAdult: () => false,
  setAdult: ignore,
  forgetAdult: ignore,
  getDraft: () => null,
  setDraft: ignore,
  clearDraft: ignore,
  getPendingGame: () => null,
  setPendingGame: ignore,
  getSession: () => 0,
  syncSession: () => 0,
  applySessionEnd: () => false,
} : createAccountStore(localStore);

interface SessionEndListener {
  readonly source?: object;
  readonly notify: (session: number, isSource: boolean) => void;
}

const sessionEndListeners = new WeakMap<AccountStore, Set<SessionEndListener>>();

function subscribeSessionEnd(
  store: AccountStore,
  source: object | undefined,
  notify: (session: number, isSource: boolean) => void,
): () => void {
  const existing = sessionEndListeners.get(store);
  const listeners = existing ?? new Set<SessionEndListener>();
  if (!existing) sessionEndListeners.set(store, listeners);
  const entry: SessionEndListener = { source, notify };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
    if (listeners.size === 0) sessionEndListeners.delete(store);
  };
}

/** Publishes a session end to this store, same-document subscribers, and other tabs independently of any mounted component. */
export function publishSessionEnd(
  store: AccountStore,
  expectedSession: number,
  clearDraftGameId?: string,
  source?: object,
): boolean {
  if (store.getSession() !== expectedSession) return false;
  if (clearDraftGameId !== undefined) store.clearDraft(clearDraftGameId);
  store.forgetAdult();
  const nextSession = store.getSession();
  const listeners = sessionEndListeners.get(store);
  if (listeners) {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener.notify(nextSession, source !== undefined && listener.source === source);
      }
    }
  }
  return true;
}

/** Publishes a session end when a response reports `unauthenticated`, independently of component lifetime. */
export function publishIfUnauthenticated(
  result: { readonly ok: true } | { readonly ok: false; readonly code: string },
  store: AccountStore,
  expectedSession: number,
  source?: object,
): boolean {
  if (!result.ok && result.code === 'unauthenticated') {
    return publishSessionEnd(store, expectedSession, undefined, source);
  }
  return false;
}

/** Subscribes to cross-tab session-end notifications via `storage` events with `BroadcastChannel` fallback. */
export function listenSessionEnd(store: AccountStore, onSessionEnd: () => void, source?: object): () => void {
  let seen = store.getSession();
  const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  const onStorage = (event: Event) => {
    const key = 'key' in event ? (event as { key: unknown }).key : undefined;
    if (key !== ACCOUNT_STORAGE_KEY) return;
    const rawNew = 'newValue' in event ? (event as { newValue: unknown }).newValue : undefined;
    const raw = typeof rawNew === 'string' || rawNew === null ? rawNew : undefined;
    const nextSession = store.syncSession(raw);
    if (nextSession <= seen) return;
    seen = nextSession;
    onSessionEnd();
  };
  let channel: BroadcastChannel | null = null;
  const onBroadcast = (event: Event) => {
    const data = 'data' in event ? (event as { data: unknown }).data : undefined;
    const incoming = isSessionEndMessage(data);
    if (incoming === null || !store.applySessionEnd(incoming)) return;
    seen = Math.max(seen, incoming);
    onSessionEnd();
  };
  const unsubscribeLocal = subscribeSessionEnd(store, source, (session, isSource) => {
    seen = Math.max(seen, session);
    if (!isSource) onSessionEnd();
  });
  if (hasWindow) window.addEventListener('storage', onStorage);
  if (typeof BroadcastChannel === 'function') {
    try {
      channel = new BroadcastChannel(ACCOUNT_STORAGE_KEY);
      channel.addEventListener('message', onBroadcast);
    } catch {
      channel = null;
    }
  }
  return () => {
    unsubscribeLocal();
    if (hasWindow) window.removeEventListener('storage', onStorage);
    if (channel) {
      channel.removeEventListener('message', onBroadcast);
      channel.close();
    }
  };
}
