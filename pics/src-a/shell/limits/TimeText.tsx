import '../learning/learning.css';
import type { GameMeta } from '../../core/contract';
import { inMinutes, type LearningState } from '../learning/minutes';
import { learning } from '../learning/store';
import { t as learningTexts } from '../learning/texts';
import { useClock } from '../learning/useClock';
import { clockOf } from '../learning/values';
import { closedTitle, closureOf, isFromLimits, LAST_ROUND, nextLimit } from './closure';
import { BEFORE_BED, isLong, quietNow, type Room } from './limits';
import { t } from './texts';

const longWord = (state: LearningState, now: number) => isLong(state.limits, now) && <p class="long-play">{t().long}</p>;

function leftText({ limits, gift }: LearningState, { reason, left }: Room): string {
  const texts = t();
  if (left < LAST_ROUND) return texts.last[reason];
  if (reason !== 'evening') return texts.left[reason](inMinutes(left));
  const { bed } = limits.settings;
  return left <= gift || bed === null ? texts.leftGift(inMinutes(left)) : texts.leftEvening(bed - BEFORE_BED);
}

/** Before a round: what is left for this game, by the rule that ends first. Whole minutes, never a running clock. */
export function TimeLeft({ meta }: { meta: GameMeta }) {
  const state = learning.state.value;
  const now = Date.now();
  const { limit, minutes } = nextLimit(state, meta, now);
  const text = limit ? leftText(state, limit) : minutes !== null && learningTexts().left(inMinutes(minutes));
  return <>{text && <p class="minutes-left">{text}</p>}{longWord(state, now)}</>;
}

/** At the end of a round: whether the next one is the last, or has to wait. */
export function NextRound({ meta }: { meta: GameMeta }) {
  const state = learning.state.value;
  const now = Date.now();
  const closure = closureOf(state, meta, now);
  if (closure) return isFromLimits(closure.reason) ? <p>{closedTitle(state, closure.reason)}.</p> : null;
  const { limit } = nextLimit(state, meta, now);
  if (limit && limit.left < LAST_ROUND) return <p>{t().last[limit.reason]}</p>;
  return <>{longWord(state, now)}</>;
}

/** On the catalogue, while a break or the evening closes games. */
export function QuietNow() {
  return learning.state.value.limits.settings.on ? <QuietLine /> : null;
}

function QuietLine() {
  const { limits, gift } = learning.state.value;
  useClock(30_000);
  const quiet = quietNow(limits, gift, Date.now());
  if (!quiet) return null;
  const reason = quiet.reason === 'evening' && limits.settings.calmToo ? 'night' : quiet.reason;
  return <p class="minutes-left">{t().now[reason](clockOf(quiet.at))}</p>;
}
