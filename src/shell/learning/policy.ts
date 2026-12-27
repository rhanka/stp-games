// The educational mode as a session policy. Games know nothing about it.
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { SessionPolicy } from '../../core/session';
import { secondsLeft, shortage, type Reward } from './minutes';
import type { LearningStore } from './store';
import { t } from './texts';

/** Seconds left when the round says that the end is near. */
export const SOON = 120;
/** Active seconds offered to finish the round once nothing is left. */
export const GRACE = 120;

export interface LearningPolicy extends SessionPolicy {
  /** True when the rounds of this game use minutes. */
  readonly limited: ReadonlySignal<boolean>;
  /** What to show during a round: the minutes are nearly used, or used. */
  readonly notice: ReadonlySignal<'soon' | 'over' | null>;
  /** What the last round brought, or null. */
  readonly reward: ReadonlySignal<Reward | null>;
}

/** The policy of one game page. Without the mode, or for an educational game, the time played is not counted. */
export function createLearningPolicy(store: LearningStore, educational: boolean, winsPerReward?: number): LearningPolicy {
  const notice = signal<'soon' | 'over' | null>(null);
  const reward = signal<Reward | null>(null);
  let grace = 0; // seconds already played in this round without any minutes
  const isOn = computed(() => store.state.value.settings.on);
  const limited = computed(() => isOn.value && !educational);

  const look = (now: number) => {
    const left = secondsLeft(store.state.peek(), now);
    notice.value = left > SOON ? null : left > 0 ? 'soon' : 'over';
    return left;
  };

  return {
    limited,
    notice,
    reward,
    refusal(_, now) {
      if (educational) return null;
      store.refresh();
      const reason = shortage(store.state.peek(), now);
      return reason && t().refusal[reason];
    },
    record(event) {
      if (event.type === 'round-start') {
        grace = 0;
        reward.value = null;
        notice.value = null;
        if (limited.peek()) look(event.startedAt);
      } else {
        notice.value = null;
        reward.value = isOn.peek() && educational ? store.earn(event, winsPerReward) : null;
      }
    },
    spend(_, seconds, now) {
      if (!limited.peek()) {
        notice.value = null; // the mode can be turned off in another tab
        return null;
      }
      const missing = store.use(seconds, now);
      grace = look(now) > 0 ? 0 : grace + missing;
      return grace >= GRACE ? t().stopped : null;
    },
  };
}
