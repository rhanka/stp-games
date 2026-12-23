// Why a game waits, with the educational mode and the time limits together. Pure functions, no DOM.
import type { GameMeta } from '../../core/contract';
import { isEducational } from '../catalogue/organise';
import { secondsLeft, shortage, type LearningState } from '../learning/minutes';
import { MIN_START, MINUTE, timeOf } from '../learning/values';
import { roomsOf, strictest, type LimitReason, type Room } from './limits';
import { t } from './texts';

export interface Closure {
  /** `stock` and `day` come from the educational mode, the others from the limits. */
  readonly reason: 'stock' | 'day' | LimitReason;
  /** When the game opens again by itself, in milliseconds, or null when it waits for minutes. */
  readonly at: number | null;
  /** True when the game will also need minutes of the educational mode by then. */
  readonly needsMinutes: boolean;
}

export const isFromLimits = (reason: Closure['reason']): reason is LimitReason => reason !== 'stock' && reason !== 'day';

export function closedTitle({ limits }: LearningState, reason: LimitReason): string {
  const { title, night } = t().closed;
  return reason === 'evening' && limits.settings.calmToo ? night : title[reason];
}

const rooms = (state: LearningState, meta: GameMeta, now: number) => roomsOf(state.limits, meta, state.gift, now);

/**
 * Null when a round of this game can start. Of several reasons, the one given is the one that lasts longest: a child who comes back
 * at the time on the screen must not find another limit there.
 */
export function closureOf(state: LearningState, meta: GameMeta, now: number): Closure | null {
  const own = isEducational(meta) ? null : shortage(state, now);
  const midnight = timeOf(now, 0, 1);
  const limit = rooms(state, meta, now)
    .filter(({ left }) => left < MIN_START)
    .reduce<Room | null>((last, room) => (last && last.at >= room.at ? last : room), null);
  if (limit && !(own === 'day' && midnight >= limit.at)) return { reason: limit.reason, at: limit.at, needsMinutes: own === 'stock' };
  return own && { reason: own, at: own === 'day' ? midnight : null, needsMinutes: false };
}

/** The limit that ends the play time first, or null when it is the educational mode, or nothing. */
export function nextLimit(state: LearningState, meta: GameMeta, now: number): { limit: Room | null; minutes: number | null } {
  const limit = strictest(rooms(state, meta, now));
  const minutes = state.settings.on && !isEducational(meta) ? secondsLeft(state, now) : null;
  return limit && (minutes === null || limit.left <= minutes) ? { limit, minutes: null } : { limit: null, minutes };
}

/** With less than this left, in seconds, the next round is announced as the last one: a race lasts nearly three minutes. */
export const LAST_ROUND = 3 * MINUTE;
