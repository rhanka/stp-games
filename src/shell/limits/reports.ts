import { dayOf, timeOf } from '../learning/values';
import { onDay, type LimitState, type PlayDay, type Times } from './limits';

const playedOn = ({ used, given }: PlayDay): Times => {
  const played = { ...used };
  for (const [id, seconds] of Object.entries(given)) {
    if (seconds > 0) played[id] = (played[id] ?? 0) + seconds;
  }
  return played;
};

/** Seconds played today by game, with the gifts. */
export const playedToday = (state: LimitState, now: number): Times => playedOn(onDay(state, now).today);

/** The last seven days, today first, with the most played games first within each day. */
export function lastDays(state: LimitState, now: number, gameId: string | null = null) {
  const { today, past } = onDay(state, now);
  return Array.from({ length: 7 }, (_, index) => {
    const time = timeOf(now, 12 * 60, -index);
    const found = [today, ...past].find(({ day }) => day === dayOf(time));
    const games = Object.entries(found ? playedOn(found) : {})
      .filter(([id, seconds]) => seconds > 0 && (gameId === null || id === gameId))
      .sort(([, a], [, b]) => b - a);
    return { time, games, total: games.reduce((sum, [, seconds]) => sum + seconds, 0) };
  });
}
