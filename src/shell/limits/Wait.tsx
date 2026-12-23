import type { CardMeta } from '../catalogue/card';
import { learning } from '../learning/store';
import { useClock } from '../learning/useClock';
import { clockOf, dayOf } from '../learning/values';
import { Icon } from '../theme/Icon';
import { closureOf } from './closure';
import { t } from './texts';

/** Draws a list of games again when a break, the evening or midnight can open or close some of them. */
export function useOpenings() {
  const { settings, limits } = learning.state.value;
  useClock(settings.on || limits.settings.on ? 30_000 : null);
}

/** When a closed game opens again, in two or three words, or null for an open one. */
export function waitOf(meta: CardMeta): string | null {
  const now = Date.now();
  const closure = closureOf(learning.state.value, meta, now);
  if (!closure) return null;
  const { wait } = t();
  if (closure.at === null) return wait.minutes;
  return dayOf(closure.at) === dayOf(now) ? wait.from(clockOf(closure.at)) : wait.tomorrow;
}

/** On the box of a closed game. The box still opens: its page says why, and what else to play. `id`: for the link that it describes. */
export function WaitSign({ wait, id }: { wait: string; id: string }) {
  return <span class="g-wait" id={id}><Icon name="time" /><span class="visually-hidden">{t().wait.closed} </span>{wait}</span>;
}
