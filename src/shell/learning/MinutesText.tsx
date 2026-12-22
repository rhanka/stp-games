import './learning.css';
import type { RoundRules } from '../roundPolicy';
import { inMinutes, secondsLeft } from './minutes';
import { learning } from './store';
import { t } from './texts';

/** What is left for the other games, while the mode is on. Whole minutes, never a running clock. */
export function MinutesLeft() {
  const state = learning.state.value;
  if (!state.settings.on) return null;
  return <p class="minutes-left">{t().left(inMinutes(secondsLeft(state, Date.now())))}</p>;
}

/** The line kept for the warning during a round. Its height never changes, so that the canvas does not either. */
export function RoundNotice({ minutes }: { minutes: RoundRules['minutes'] }) {
  if (!minutes.limited.value) return null;
  const notice = minutes.notice.value;
  return <p class="round-notice" role="status">{notice && t()[notice]}</p>;
}

/** What an educational round brought, in the panel shown at its end. */
export function RoundReward({ id, minutes }: { id: string; minutes: RoundRules['minutes'] }) {
  const reward = minutes.reward.value;
  if (!reward) return null;
  return <p id={id}>{'minutes' in reward ? t().reward[reward.kind](reward.minutes) : t().reward[reward.kind]}</p>;
}
