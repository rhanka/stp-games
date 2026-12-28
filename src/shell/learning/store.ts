// The educational mode and the time limits, shared by the tabs of this device.
import { defaultProfileKey, deviceKey, hasAddedSlots, localStore, profileKey, profileStore, slot, type StorageEntries } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';
import { recentErrors, waitLeft } from './adult';
import { mergePlayDays, mergeTime, stricterGo, type Go, type LimitState } from '../limits/limits';
import { countUse, DEFAULTS, earn, earnLevels, give, parseState, readState, serialize, use, useGift, type LearningState, type Reward, type Settings } from './minutes';
import { decode, fields } from '../storageData';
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

function daysOf(state: LearningState) {
  const days = new Map<string, number>();
  for (const { day, used } of [state, ...state.later]) if (day) days.set(day, Math.max(days.get(day) ?? 0, used));
  return days;
}

function mergeDaily(state: LearningState, other: LearningState, playedDay = '', seen?: LearningState): LearningState {
  const days = daysOf(state);
  const original = seen && daysOf(seen);
  for (const [day, used] of daysOf(other)) {
    days.set(day, mergeTime(days.get(day) ?? 0, used, original && (original.get(day) ?? 0)));
  }
  const ordered = [...days.keys()].sort();
  const day = playedDay || ordered[0] || '';
  return {
    ...state, day, used: days.get(day) ?? 0,
    later: ordered.filter(otherDay => otherDay > day).slice(0, MAX_LATER).map(day => ({ day, used: days.get(day)! })),
    limits: mergePlayDays(state.limits, other.limits, seen?.limits),
  };
}

const sameGo = (go: Go, before?: Go) => go.at === before?.at && go.seconds === before.seconds && go.level === before.level;

function mergeSafety(state: LearningState, other: LearningState, seen?: LearningState): LearningState {
  const { limits } = state;
  const { settings } = other.limits;
  const { errors, failedAt } = other;
  const now = Math.max(state.failedAt, failedAt);
  const wait = waitLeft(errors, failedAt, now);
  const current = waitLeft(state.errors, state.failedAt, now);
  const otherIsStricter = (errors !== seen?.errors || failedAt !== seen?.failedAt) &&
    (wait > current || (wait === current && recentErrors(errors, failedAt, now) > recentErrors(state.errors, state.failedAt, now)));
  return {
    ...state,
    ...(otherIsStricter && { errors, failedAt }),
    limits: {
      ...limits,
      go: sameGo(other.limits.go, seen?.limits.go) ? limits.go : stricterGo(settings, limits.go, other.limits.go),
      long: sameGo(other.limits.long, seen?.limits.long) ? limits.long : stricterGo(settings, limits.long, other.limits.long),
    },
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
  interface Sample { counts: LearningState; legacy: LearningState }
  let pending: { sample: Sample; before: string | null | undefined } | undefined;
  const persist = (sample: Sample, before: string | null | undefined) => {
    // The original space's high-water counters and the device total are one write.
    const legacy = decode(serialize(withCounts(DEFAULTS, sample.legacy), false));
    const data = { ...withCounts(DEFAULTS, sample.counts), legacy };
    const text = serialize(data, false);
    pending = text === before || write(profileStore, COUNT_KEY, text) ? undefined : { sample, before };
  };
  const readSample = (profile?: LearningState, checkpoint = false, start = false) => {
    const text = read(localStore, COUNT_KEY);
    if (!slot && text == null && !pending && !start) return;
    const legacy = profile ?? readParentSettings();
    const reconcile = (counts: LearningState, seen?: LearningState) => ({
      counts: mergeSafety(mergeDaily(counts, legacy, counts.day, seen), legacy, seen),
      legacy: seen ? mergeDaily(legacy, seen, legacy.day) : legacy,
    });
    const data = decode(text);
    const baseline = fields(data.legacy);
    // Earlier shared totals have no record of how much came from the original space.
    const seen = baseline.version === undefined ? undefined : readState(baseline);
    const stored = text == null ? { counts: legacy, legacy } : reconcile(readState(data), seen);
    let sample = stored;
    if (pending) {
      const remembered = reconcile(pending.sample.counts, pending.sample.legacy);
      const counts = mergeDaily(remembered.counts, stored.counts, remembered.counts.day);
      sample = {
        counts: text === pending.before ? counts : mergeSafety(counts, stored.counts),
        legacy: mergeDaily(stored.legacy, remembered.legacy, stored.legacy.day),
      };
    }
    // Fold observed changes from an older tab before it can rewrite its entry with lower counts.
    if (checkpoint && !profile && (text != null || start || pending)) persist(sample, text);
    return { ...sample, text };
  };
  return {
    read: (profile?: LearningState, checkpoint = false, start = false) => readSample(profile, checkpoint, start)?.counts,
    kept: () => !pending,
    write(state: LearningState) {
      const latest = readSample()!;
      const counts = mergeDaily(state, latest.counts, state.day);
      persist({ counts, legacy: latest.legacy }, latest.text);
      return counts;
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
  const view = (profile: LearningState, shared: LearningState | undefined) => {
    const own = withSettings(profile);
    return shared ? withCounts(own, shared) : own;
  };
  let detail = parseState(read(storage, STORAGE_KEY) ?? null);
  const state = signal(view(detail, counts?.read(undefined, true)));
  const kept = signal(counts?.kept() ?? true);
  let profileKept = true;
  const updateKept = () => { kept.value = profileKept && (counts?.kept() ?? true); };

  /**
   * Applies a change to what the device holds now, not to what this tab saw last: another tab may have earned or used minutes.
   * After a write that failed, keep local changes and take any higher daily counts from storage.
   */
  const change = (next: (latest: LearningState) => LearningState,
    record?: (profile: LearningState, latest: LearningState, changed: LearningState) => LearningState,
    checkpoint = false) => {
    const stored = read(storage, STORAGE_KEY);
    const profile = stored === undefined ? detail : profileKept ? parseState(stored) : mergeDaily(detail, parseState(stored));
    const shared = counts?.read(!slot && !profileKept ? profile : undefined, checkpoint);
    const latest = view(profile, shared);
    let changed = next(latest);
    let own = profile;
    if (changed !== latest) {
      own = changed;
      if (shared) {
        const local = record?.(withSettings(profile), latest, changed) ?? profile;
        own = withCounts(changed, local);
      }
      const text = serialize(own, !slot);
      if (!shared || text !== serialize(profile, !slot)) profileKept = write(storage, STORAGE_KEY, text);
      if (shared && counts && (slot || profileKept)) {
        const before = serialize(withCounts(DEFAULTS, latest), false);
        if (!counts.kept() || before !== serialize(withCounts(DEFAULTS, changed), false)) {
          changed = withCounts(changed, counts.write(changed));
        }
      }
    }
    detail = own;
    // The same text gives an equal state: keep the object, so that nothing is drawn again.
    if (changed !== latest || serialize(changed) !== serialize(state.peek())) state.value = changed;
    updateKept();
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
    refresh: () => change((latest) => latest, undefined, true),
    receive(text) {
      profileKept = true;
      detail = parseState(text);
      state.value = view(detail, counts?.read(undefined, true));
      updateKept();
    },
    erase() {
      const shared = counts?.read(undefined, true, !slot && hasAddedSlots());
      detail = DEFAULTS;
      state.value = view(DEFAULTS, shared);
      try {
        storage().removeItem(STORAGE_KEY);
        profileKept = true;
      } catch {
        profileKept = false;
      }
      updateKept();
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
