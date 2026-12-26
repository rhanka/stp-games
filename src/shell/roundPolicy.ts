// The one place that decides which rules apply to a round. A policy backed by a server would be added, or put in place of one, here.
import type { ReadonlySignal } from '@preact/signals';
import type { GameMeta } from '../core/contract';
import { combinePolicies, type SessionPolicy } from '../core/session';
import { isEducational, playedAs } from './catalogue/organise';
import { rememberRounds } from './catalogue/rememberRounds';
import { createLearningPolicy, type LearningPolicy } from './learning/policy';
import { learning, type LearningStore } from './learning/store';
import { t } from './learning/texts';
import { closedTitle, closureOf, isFromLimits } from './limits/closure';
import { usesGift } from './limits/limits';
import { createLimitPolicy } from './limits/policy';
import { rememberResults } from './results/store';
import { planStart } from './startPlan';

export interface RoundRules {
  policy: SessionPolicy;
  /** What the educational mode has to say during and after a round. The time limits speak between two rounds only. */
  minutes: Pick<LearningPolicy, 'limited' | 'notice' | 'reward'>;
}

/** The options chosen for the round. */
type Options = ReadonlySignal<Readonly<Record<string, string>>>;

/**
 * The educational mode and the time limits, for one game. Each works alone; together, the strictest wins. They share the gift of an
 * adult, which is used first, once, and that no limit touches.
 */
export function combineRules(store: LearningStore, meta: GameMeta, options: Options): RoundRules {
  const minutes = createLearningPolicy(store, isEducational(meta), meta.winsPerReward);
  const limits = createLimitPolicy(store);
  const played = () => playedAs(meta, options.peek());

  let given = 0; // seconds that the gift has just covered

  const both = combinePolicies(
    {
      refusal(_, now) {
        store.refresh();
        store.followClock(now);
        const state = store.state.peek();
        const closure = closureOf(state, played(), now);
        if (!closure) return null;
        return isFromLimits(closure.reason) ? closedTitle(state, closure.reason) : t().refusal[closure.reason];
      },
      record(event) {
        if (event.type === 'round-start') limits.start();
      },
      spend: (_, seconds, now) => limits.spend(played(), seconds, given, now),
    },
    { ...minutes, refusal: () => null }, // already in the closure
  );
  const policy: SessionPolicy = {
    ...both,
    spend(gameId, seconds, now) {
      const gives = minutes.limited.peek() || usesGift(store.state.peek().limits, played(), now);
      const left = gives ? store.useGift(seconds) : seconds;
      given = seconds - left;
      return both.spend!(gameId, left, now);
    },
  };
  return { policy, minutes };
}

export function createRoundRules(meta: GameMeta, options: Options): RoundRules {
  const { policy, minutes } = combineRules(learning, meta, options);
  const place = () => {
    const { part, level } = planStart(meta, options.peek());
    return part && { part: options.peek()[part.id], level: level ? options.peek()[level.id] : '' };
  };
  return { policy: combinePolicies(rememberRounds, rememberResults(place), policy), minutes };
}
