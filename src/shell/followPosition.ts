import { effect, untracked } from '@preact/signals';
import type { GameModule } from '../core/contract';
import type { Session } from '../core/session';
import { followSaved, type SavedStore } from './saved';

export function followPosition(session: Session, { meta, clearEmptySave }: GameModule, store: SavedStore) {
  const stop = followSaved(session, meta.id, store);
  if (!clearEmptySave) return stop;
  const stopEmpty = effect(() => {
    const state = session.state.value;
    if (state.phase === 'playing' && state.game.saves?.value === '') {
      untracked(() => store.forgetRound(meta.id));
    }
  });
  return () => { stopEmpty(); stop(); };
}
