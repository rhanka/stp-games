// The educational mode on this device: one versioned entry, shared by the tabs. No account, no network.
import { signal, type ReadonlySignal } from '@preact/signals';
import { recentErrors, waitLeft } from './adult';
import { DEFAULTS, earn, give, parseState, serialize, use, type LearningState, type Reward, type Settings } from './minutes';
import type { RoundEnd } from '../../core/session';

export const STORAGE_KEY = 'stp-games.learning';

export interface LearningStore {
  readonly state: ReadonlySignal<LearningState>;
  /** False when the last change could not be written: it then lasts for the visit. */
  readonly kept: ReadonlySignal<boolean>;
  set(part: Partial<Settings>): void;
  give(minutes: number): void;
  /** Uses the time played. Returns the seconds that no minutes covered. */
  use(seconds: number, now: number): number;
  /** Counts a finished educational round. Returns what to tell the player, or null for an abandoned round. */
  earn(round: RoundEnd): Reward | null;
  /** Counts an answer to the question for adults. */
  answer(right: boolean, now: number): 'open' | 'wrong' | 'wait';
  /** Starts the wait again when the clock went back before the last error, so that it still ends. */
  followClock(now: number): void;
  /** Reads the device again: a tab in the background may not have heard from the others yet. */
  refresh(): void;
  /** Takes the text written by another tab. */
  receive(text: string | null): void;
  /** Removes the entry from the device: the mode is off again. */
  erase(): void;
}

const notAfter = (state: LearningState, now: number): LearningState => (state.failedAt > now ? { ...state, failedAt: now } : state);

/** `storage` is a function because reading `localStorage` can throw. */
export function createLearningStore(storage: () => Storage): LearningStore {
  const read = (): string | null | undefined => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return undefined; // no storage: the memory is all there is
    }
  };
  const state = signal(parseState(read() ?? null));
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
    const latest = stored === undefined ? state.peek() : parseState(stored);
    const changed = next(latest);
    if (changed === latest) {
      // The same text gives an equal state: keep the object, so that nothing is drawn again.
      if (serialize(latest) !== serialize(state.peek())) state.value = latest;
      return;
    }
    state.value = changed;
    write(serialize(changed));
  };

  return {
    state,
    kept,
    set: (part) => change((latest) => ({ ...latest, settings: { ...latest.settings, ...part } })),
    give: (minutes) => change((latest) => give(latest, minutes)),
    use(seconds, now) {
      let missing = 0;
      change((latest) => {
        const result = use(latest, seconds, now);
        missing = result.missing;
        return result.state;
      });
      return missing;
    },
    earn(round) {
      let reward: Reward | null = null;
      change((latest) => {
        const result = earn(latest, round);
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
      if (state.peek().failedAt > now) change((latest) => notAfter(latest, now));
    },
    refresh: () => change((latest) => latest),
    receive(text) {
      state.value = parseState(text);
      kept.value = true;
    },
    erase() {
      state.value = DEFAULTS;
      try {
        storage().removeItem(STORAGE_KEY);
        kept.value = true;
      } catch {
        kept.value = false;
      }
    },
  };
}

export const learning = createLearningStore(() => window.localStorage);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) learning.receive(event.newValue);
  });
}
