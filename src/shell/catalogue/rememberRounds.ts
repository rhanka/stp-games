import { allowAll, type SessionPolicy } from '../../core/session';
import { preferences } from './preferences';

/** Session policy that notes when a game was last played, and nothing else about the round. */
export const rememberRounds: SessionPolicy = {
  ...allowAll,
  record(event) {
    if (event.type === 'round-start') preferences.markPlayed(event.gameId, event.startedAt);
  },
};
