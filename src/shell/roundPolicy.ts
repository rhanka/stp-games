// The one place that decides which rules apply to a round. A policy backed by a server would be added, or put in place of one, here.
import type { GameMeta } from '../core/contract';
import { combinePolicies, type SessionPolicy } from '../core/session';
import { isEducational } from './catalogue/organise';
import { rememberRounds } from './catalogue/preferences';
import { createLearningPolicy, type LearningPolicy } from './learning/policy';
import { learning } from './learning/store';

export interface RoundRules {
  policy: SessionPolicy;
  /** What the educational mode has to say during and after a round. */
  minutes: Pick<LearningPolicy, 'limited' | 'notice' | 'reward'>;
}

export function createRoundRules(meta: GameMeta): RoundRules {
  const minutes = createLearningPolicy(learning, isEducational(meta));
  return { policy: combinePolicies(rememberRounds, minutes), minutes };
}
