// The educational mode and the time limits, shared by the tabs of this device.
import { defaultProfileKey, deviceKey, hasAddedSlots, localStore, profileKey, profileStore, slot, type StorageEntries } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';
import { recentErrors, waitLeft } from './adult';
import { mergePlayDays, type Go, type LimitState } from '../limits/limits';
import { countUse, DEFAULTS, earn, earnLevels, give, parseState, serialize, use, useGift, type LearningState, type Reward, type Settings } from './minutes';
import { MAX_LATER } from './values';
import type { RoundEnd } from '../../core/session';

export const STORAGE_KEY = profileKey('learning');
const DEVICE_SETTINGS_KEY = defaultProfileKey('learning');
const COUNT_KEY = deviceKey('play-count');

export interface LearningStore {
  readonly state: ReadonlySignal<LearningState>;
  /** False when the last change could not be written: it then lasts for the visit. */
  readonly kept: ReadonlySignal<boolean>;
  set(part: Partial<Settings>): void;
  give(minutes: number): void;
  /** Covers the time played with the gift. Returns the seconds that it could not cover. */
  useGift(seconds: number): number;
  /** Changes the time limits, or what they count. */
  limit(next: (limits: LimitState) => LimitState): void;
  /** Uses the time played. Returns the seconds that no minutes covered. */
  use(seconds: number, now: number): number;
  /** Counts a finished educational round or level. Returns what to tell the player, or null while no reward is due. */
  earn(round: RoundEnd, winsPerReward?: number): Reward | null;
  /** Counts an answer to the question for adults. */
  answer(right: boolean, now: number): 'open' | 'wrong' | 'wait';
  /** Starts the wait after an error, or the break of the limits, again when the clock went back before it, so that it still ends. */
  followClock(now: number): void;
  /** Reads the device again: a tab in the background may not have heard from the others yet. */
  refresh(): void;
  /** Takes the text written by another tab. */
  receive(text: string | null): void;
  /** Erases this space's data. In the original space this also resets the device settings. */
  erase(): void;
}

const notAfter = (state: LearningState, now: number): LearningState => {
  const { failedAt, limits: { go, long } } = state;
  if (Math.max(failedAt, go.at, long.at) <= now) return state;
  const before = (time: Go): Go => ({ ...time, at: Math.min(time.at, now) });
  return { ...state, failedAt: Math.min(failedAt, now), limits: { ...state.limits, go: before(go), long: before(long) } };
};

function withCounts(state: LearningState, counts: LearningState): LearningState {
  const { day, used, later, errors, failedAt, limits } = counts;
  return { ...state, day, used, later, errors, failedAt, limits: { ...limits, settings: state.limits.settings } };
}

function mergeDaily(state: LearningState, other: LearningState, playedDay = ''): LearningState {
  const days = new Map<string, number>();
  for (const { day, used } of [state, other, ...state.later, ...other.later]) {
    if (day) days.set(day, Math.max(days.get(day) ?? 0, used));
  }
  const ordered = [...days.keys()].sort();
  const day = playedDay || ordered[0] || '';
  return {
    ...state, day, used: days.get(day) ?? 0,
    later: ordered.filter(otherDay => otherDay > day).slice(0, MAX_LATER).map(day => ({ day, used: days.get(day)! })),
    limits: mergePlayDays(state.limits, other.limits),
  };
}

function read(open: () => StorageEntries, key: string) {
  try { return open().getItem(key); } catch { return undefined; }
}

function write(open: () => StorageEntries, key: string, text: string) {
  try {
    open().setItem(key, text);
    // Some private modes accept a write and forget it.
    return open().getItem(key) === text;
  } catch { return false; }
}

function deviceCounts() {
  let pending: LearningState | undefined;
  const readCounts = () => {
    const text = read(localStore, COUNT_KEY);
    if (!slot && text == null && !pending) return;
    const legacy = readParentSettings();
    const stored = text == null ? legacy : mergeDaily(parseState(text), legacy);
    return pending ? mergeDaily(pending, stored) : stored;
  };
  return {
    read: readCounts,
    clearPending() { pending = undefined; },
    write(state: LearningState) {
      const latest = readCounts();
      const counts = withCounts(DEFAULTS, latest ? mergeDaily(state, latest, state.day) : state);
      const ok = write(profileStore, COUNT_KEY, serialize(counts, false));
      pending = ok ? undefined : counts;
      return { ok, counts };
    },
  };
}

/** `storage` is a function because reading `localStorage` can throw. */
export function createLearningStore(storage: () => StorageEntries, counts?: ReturnType<typeof deviceCounts>): LearningStore {
  const withSettings = (progress: LearningState): LearningState => {
    if (!slot) return progress;
    const { settings, limits } = readParentSettings();
    return { ...progress, settings, limits: { ...progress.limits, settings: limits.settings } };
  };
  const view = (profile: LearningState, shared = counts?.read()) => {
    const own = withSettings(profile);
    return shared ? withCounts(own, shared) : own;
  };
  let detail = parseState(read(storage, STORAGE_KEY) ?? null);
  const state = signal(view(detail));
  const kept = signal(true);
  let profileKept = true, countsKept = true;

  /**
   * Applies a change to what the device holds now, not to what this tab saw last: another tab may have earned or used minutes.
   * After a write that failed, keep local changes and take any higher daily counts from storage.
   */
  const change = (next: (latest: LearningState) => LearningState,
    record?: (profile: LearningState, latest: LearningState, changed: LearningState) => LearningState) => {
    const stored = read(storage, STORAGE_KEY);
    const profile = stored === undefined ? detail : profileKept ? parseState(stored) : mergeDaily(detail, parseState(stored));
    const shared = counts?.read();
    const latest = view(profile, shared);
    let changed = next(latest);
    let own = profile;
    if (changed !== latest) {
      own = changed;
      const usesShared = shared && counts && (slot || hasAddedSlots());
      if (usesShared) {
        const local = record?.(withSettings(profile), latest, changed) ?? profile;
        own = withCounts(changed, local);
        const before = serialize(withCounts(DEFAULTS, latest), false);
        if (before !== serialize(withCounts(DEFAULTS, changed), false)) {
          const result = counts.write(changed);
          countsKept = result.ok;
          changed = withCounts(changed, result.counts);
        }
      }
      const text = serialize(own, !slot);
      if (!shared || text !== serialize(profile, !slot)) profileKept = write(storage, STORAGE_KEY, text);
      if (!usesShared && profileKept) {
        counts?.clearPending();
        countsKept = true;
      }
    }
    detail = own;
    // The same text gives an equal state: keep the object, so that nothing is drawn again.
    if (changed !== latest || serialize(changed) !== serialize(state.peek())) state.value = changed;
    kept.value = countsKept && profileKept;
  };

  return {
    state,
    kept,
    set: (part) => change((latest) => slot ? latest : { ...latest, settings: { ...latest.settings, ...part } }),
    give: (minutes) => change((latest) => give(latest, minutes)),
    useGift(seconds) {
      let left = seconds;
      change((latest) => {
        const result = useGift(latest, seconds);
        left = result.left;
        return result.state;
      });
      return left;
    },
    limit: (next) => {
      const update = (latest: LearningState) => {
        const limits = next(latest.limits);
        return limits === latest.limits ? latest : {
          ...latest, limits: slot ? { ...limits, settings: latest.limits.settings } : limits,
        };
      };
      change(update, update);
    },
    use(seconds, now) {
      let missing = 0;
      change((latest) => {
        const result = use(latest, seconds, now);
        missing = result.missing;
        return result.state;
      }, (profile, latest, changed) => changed.balance === latest.balance ? profile : countUse(profile, latest.balance - changed.balance, now));
      return missing;
    },
    earn(round, winsPerReward) {
      let reward: Reward | null = null;
      change((latest) => {
        const result = winsPerReward ? earnLevels(latest, round, winsPerReward) : earn(latest, round);
        reward = result.reward;
        return result.state;
      });
      return reward;
    },
    answer(right, now) {
      let result: 'open' | 'wrong' | 'wait' = 'wait';
      change((latest) => {
        // The page does not follow the clock while nothing moves on it: a clock that went back starts the wait again here.
        if (waitLeft(latest.errors, latest.failedAt, now) > 0) return notAfter(latest, now);
        result = right ? 'open' : 'wrong';
        if (right) return latest.errors === 0 ? latest : { ...latest, errors: 0, failedAt: 0 };
        return { ...latest, errors: recentErrors(latest.errors, latest.failedAt, now) + 1, failedAt: now };
      });
      return result;
    },
    followClock(now) {
      if (notAfter(state.peek(), now) !== state.peek()) change((latest) => notAfter(latest, now));
    },
    refresh: () => change((latest) => latest),
    receive(text) {
      profileKept = true;
      detail = parseState(text);
      state.value = view(detail);
      kept.value = countsKept;
    },
    erase() {
      const shared = counts?.read();
      detail = DEFAULTS;
      state.value = view(DEFAULTS, shared);
      try {
        storage().removeItem(STORAGE_KEY);
        profileKept = true;
      } catch {
        profileKept = false;
      }
      kept.value = countsKept && profileKept;
    },
  };
}

let parentSettings = DEFAULTS;
const readParentSettings = () => {
  try { parentSettings = parseState(localStore().getItem(DEVICE_SETTINGS_KEY)); } catch { /* keep the last settings read */ }
  return parentSettings;
};
export const learning = createLearningStore(profileStore, deviceCounts());

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) learning.receive(event.newValue);
    else if (event.key === COUNT_KEY || (slot && event.key === DEVICE_SETTINGS_KEY)) learning.refresh();
  });
}
