import { signal } from '@preact/signals';
import type { GameMeta, GameModule, GameSelection, RoundOptions, ShowcaseSpec } from '../core/contract';
import { optionApplies } from '../core/options';
import type { Session } from '../core/session';
import type { StartPlan } from './startPlan';

export type SelectionTarget = readonly [entry: string, options?: RoundOptions];

export function selectionReady(loading: Promise<GameSelection>) {
  const ready = signal<GameSelection>();
  void loading.then(value => { ready.value = value; }, () => {});
  return ready;
}

/** Hands a game its own choices and the live round controls. An action waiting on a download
 * must leave the next round alone if the player has already left this one. */
export function bindSelection(spec: GameModule['selection'], session: Session,
  choose: (id: string, value: string) => void, open: (target: SelectionTarget) => void) {
  const state = session.state.peek();
  const close = () => open(['']);
  const start = (options: RoundOptions) => {
    if (session.state.peek() !== state) return false;
    for (const id of spec!.options) choose(id, options[id]);
    close();
    session.start(options);
    return true;
  };
  const actions = state.phase === 'ended' ? spec?.ready?.peek()?.end?.(session.options(), (entry, options) => {
    if (session.state.peek() !== state) return;
    open([entry, options]);
    session.stop();
  }, start) : undefined;
  return { actions, close, start };
}

/** Controls already offered by a visual chooser are omitted from its round settings. */
export function otherSettings(meta: GameMeta, options: RoundOptions, plan: StartPlan, selection?: readonly string[], showcase?: ShowcaseSpec) {
  const shown = selection ?? (showcase && [showcase.option, showcase.paintOption, ...showcase.rows ?? []]);
  return shown ? (meta.options ?? []).filter(option => option !== plan.part && !shown.includes(option.id) && optionApplies(option, options))
    : plan.settings;
}
