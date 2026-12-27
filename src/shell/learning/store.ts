// The educational mode and the time limits: one versioned entry per space, shared by its tabs.
import { defaultProfileKey, localStore, profileKey, profileStore, slot, type StorageEntries } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';
import { recentErrors, waitLeft } from './adult';
import type { Go, LimitState } from '../limits/limits';
import { DEFAULTS, earn, earnLevels, give, parseState, serialize, use, useGift, type LearningState, type Reward, type Settings } from './minutes';
import type { RoundEnd } from '../../core/session';

export const STORAGE_KEY = profileKey('learning');
const DEVICE_SETTINGS_KEY = defaultProfileKey('learning');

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

/** `storage` is a function because reading `localStorage` can throw. */
export function createLearningStore(storage: () => StorageEntries, device?: () => LearningState): LearningStore {
  const read = (): string | null | undefined => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return undefined; // no storage: the memory is all there is
    }
  };
  const withSettings = (progress: LearningState): LearningState => {
    if (!device) return progress;
    const { settings, limits } = device();
    return { ...progress, settings, limits: { ...progress.limits, settings: limits.settings } };
  };
  const state = signal(withSettings(parseState(read() ?? null)));
  const kept = signal(true);

  const write = (text: string) => {
    try {
      storage().setItem(STORAGE_KEY, text);
      // Some private modes accept a write and forget it.
      kept.value = storage().getItem(STORAGE_KEY) === text;
    } catch {
      kept.value = false;
    }
  };

  /**
   * Applies a change to what the device holds now, not to what this tab saw last: another tab may have earned or used minutes.
   * After a write that failed, the memory is ahead of the device and stays the reference.
   */
  const change = (next: (latest: LearningState) => LearningState) => {
    const stored = kept.peek() ? read() : undefined;
    const latest = withSettings(stored === undefined ? state.peek() : parseState(stored));
    const changed = next(latest);
    if (changed === latest) {
      // The same text gives an equal state: keep the object, so that nothing is drawn again.
      if (serialize(latest) !== serialize(state.peek())) state.value = latest;
      return;
    }
    state.value = changed;
    write(serialize(changed, !device));
  };

  return {
    state,
    kept,
    set: (part) => change((latest) => device ? latest : { ...latest, settings: { ...latest.settings, ...part } }),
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
    limit: (next) => change((latest) => {
      const limits = next(latest.limits);
      return limits === latest.limits ? latest : {
        ...latest, limits: device ? { ...limits, settings: latest.limits.settings } : limits,
      };
    }),
    use(seconds, now) {
      let missing = 0;
      change((latest) => {
        const result = use(latest, seconds, now);
        missing = result.missing;
        return result.state;
      });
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
      state.value = withSettings(parseState(text));
      kept.value = true;
    },
    erase() {
      state.value = withSettings(DEFAULTS);
      try {
        storage().removeItem(STORAGE_KEY);
        kept.value = true;
      } catch {
        kept.value = false;
      }
    },
  };
}

let parentSettings = DEFAULTS;
const readParentSettings = () => {
  try { parentSettings = parseState(localStore().getItem(DEVICE_SETTINGS_KEY)); } catch { /* keep the last settings read */ }
  return parentSettings;
};
export const learning = createLearningStore(profileStore, slot ? readParentSettings : undefined);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) learning.receive(event.newValue);
    else if (slot && event.key === DEVICE_SETTINGS_KEY) learning.refresh();
  });
}
