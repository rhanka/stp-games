/** The time of a round, what costs minutes, and the rank at its end. Nothing here can stop a round. */
import type { Clock, Scenario } from './format';

const YOUNG = { start: 'countdown', penalty: { answer: 1, object: 1, pair: 1 }, hint: [0, 1, 2], most: 4 } as const;
const OLDER = { start: 'countdown', penalty: { answer: 2, object: 1, pair: 1 }, hint: [0, 1, 3], most: 8 } as const;

/** That of the scenario, or the one of its age. */
export const clockOf = ({ play, age, minutes }: Pick<Scenario, 'play' | 'age' | 'minutes'>): Clock => play?.clock ?? { ...(age >= 13 ? OLDER : YOUNG), minutes };

/** A story or an adventure is never timed. */
export const isTimed = ({ kind }: Pick<Scenario, 'kind'>): boolean => kind === 'escape' || kind === 'investigation';

/** "12:05", or "+1:30" once the time announced has passed. */
export function clockText(left: number): string {
  const seconds = Math.abs(Math.ceil(left));
  return `${left < 0 && seconds > 0 ? '+' : ''}${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** From the best one. `within` is a part of the length announced, penalties included. */
export const RANKS = [
  { id: 'comet', within: 0.6 },
  { id: 'compass', within: 1 },
  { id: 'lantern', within: 1.5 },
  { id: 'anchor', within: Infinity },
] as const;
export type RankId = (typeof RANKS)[number]['id'];

/** The first rank is for a round without a paid hint. */
export const rankOf = (seconds: number, minutes: number, paidHints: number): RankId =>
  RANKS.find(({ id, within }) => seconds <= within * minutes * 60 && (id !== 'comet' || paidHints === 0))!.id;

export interface Result {
  /** Played, without the penalties. */
  readonly seconds: number;
  /** In minutes. */
  readonly penalties: number;
  readonly hints: number;
  /** Null without the clock. */
  readonly rank: RankId | null;
}

const totalOf = ({ seconds, penalties }: Result) => seconds + penalties * 60;
/** The one to keep: with the clock rather than without, then the shorter. */
export function better(one: Result | null, other: Result): Result {
  if (!one) return other;
  if ((one.rank === null) !== (other.rank === null)) return one.rank === null ? other : one;
  return totalOf(other) < totalOf(one) ? other : one;
}

/** Reads what the device kept. Null for anything else. */
export function parseResult(text: string | undefined): Result | null {
  try {
    const { seconds, penalties, hints, rank } = JSON.parse(text ?? '');
    if (![seconds, penalties, hints].every((value) => Number.isFinite(value) && value >= 0)) return null;
    if (rank !== null && !RANKS.some(({ id }) => id === rank)) return null;
    return { seconds, penalties, hints, rank };
  } catch {
    return null;
  }
}
