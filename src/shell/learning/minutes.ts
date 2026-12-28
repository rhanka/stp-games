// The minutes of the educational mode: what is kept, how it is read, earned and used. Pure functions, no DOM.
import type { RoundEnd } from '../../core/session';
import { LIMIT_DEFAULTS, parseLimits, type LimitState } from '../limits/limits';
import { between, DAY, dayOf, isDay, MAX_LATER, MIN_START, MINUTE, record } from './values';

export { dayOf, MIN_START };

/** What an adult can choose, in minutes. Anything else in the storage falls back to the default. */
export const CHOICES = {
  perRound: [1, 2, 3, 5, 10, 15, 20],
  stock: [10, 15, 20, 30, 45, 60, 90, 120],
  perDay: [15, 30, 45, 60, 90, 120, 180],
} as const;
export type Amount = keyof typeof CHOICES;

/** What an adult can give at once, in minutes. */
export const GIFTS = [10, 20, 30, 60] as const;

export interface Settings extends Readonly<Record<Amount, number>> {
  readonly on: boolean;
  /** Four digits that replace the calculation, or null. */
  readonly code: string | null;
}

export interface DayCount {
  readonly day: string;
  readonly used: number;
}

interface RewardProgress {
  readonly wins: number;
  readonly activeSeconds: number;
  readonly actedSeconds: number;
}

export interface LearningState {
  readonly settings: Settings;
  /** Seconds earned with educational games and not used yet. */
  readonly balance: number;
  /** Unfinished reward groups, by game, saved across visits. */
  readonly rewardProgress?: Readonly<Record<string, RewardProgress>>;
  /** Seconds given by an adult, used first. No limit applies to them. */
  readonly gift: number;
  /** Local day of `used`, as YYYY-MM-DD, or '' before the first use. */
  readonly day: string;
  /** Seconds of other games played on that day, gifts excluded. */
  readonly used: number;
  /** The counts of later days, in order, while the clock is behind them: they are found again when it comes back to them. */
  readonly later: readonly DayCount[];
  /** The time limits by game. They work without the educational mode, and share its gift and its question for adults. */
  readonly limits: LimitState;
  /** Wrong answers in a row to the question for adults, and the time of the last one. */
  readonly errors: number;
  readonly failedAt: number;
}

export const DEFAULTS: LearningState = {
  settings: { on: false, perRound: 5, stock: 30, perDay: 45, code: null },
  balance: 0,
  gift: 0,
  day: '',
  used: 0,
  later: [],
  limits: LIMIT_DEFAULTS,
  errors: 0,
  failedAt: 0,
};

const VERSION = 1;
export const MAX_GIFT = 120 * MINUTE;
const MAX_BALANCE = Math.max(...CHOICES.stock) * MINUTE;

/** A finished round is a real one from this many active seconds, with an input in this many of them. */
export const REAL_ROUND = { active: 30, acted: 4 } as const;

function parseLater(value: unknown, day: string): DayCount[] {
  return (Array.isArray(value) ? value : [])
    .map(record)
    .flatMap((count) => (isDay(count.day) && count.day > day ? [{ day: count.day, used: between(count.used, DAY) }] : []))
    .sort((a, b) => (a.day < b.day ? -1 : 1))
    .slice(0, MAX_LATER);
}

export const isCode = (value: unknown): value is string => typeof value === 'string' && /^\d{4}$/.test(value);

/** Reads each field on its own: a damaged one falls back to its default, another version is ignored. */
export function parseState(text: string | null): LearningState {
  try {
    return readState(JSON.parse(text ?? 'null'));
  } catch {
    return DEFAULTS;
  }
}

export function readState(value: unknown): LearningState {
  const data = record(value);
  if (data.version !== VERSION) return DEFAULTS;
  const settings = record(data.settings);
  const day = isDay(data.day) ? data.day : '';
  const amount = (name: Amount) => CHOICES[name].find((choice) => choice === settings[name]) ?? DEFAULTS.settings[name];
  const rewardProgress = Object.entries(record(data.rewardProgress)).flatMap(([id, value]) => {
    const pending = record(value);
    const wins = Math.floor(between(pending.wins, Number.MAX_SAFE_INTEGER));
    if (!wins) return [];
    return [[id, {
      wins,
      activeSeconds: between(pending.activeSeconds, REAL_ROUND.active),
      actedSeconds: between(pending.actedSeconds, REAL_ROUND.acted),
    }] as const];
  });
  return {
    settings: {
      on: settings.on === true,
      perRound: amount('perRound'),
      stock: amount('stock'),
      perDay: amount('perDay'),
      code: isCode(settings.code) ? settings.code : null,
    },
    balance: between(data.balance, MAX_BALANCE),
    ...(rewardProgress.length && { rewardProgress: Object.fromEntries(rewardProgress) }),
    gift: between(data.gift, MAX_GIFT),
    day,
    used: between(data.used, DAY),
    later: parseLater(data.later, day),
    limits: parseLimits(data.limits),
    errors: Math.floor(between(data.errors, 1000)),
    failedAt: between(data.failedAt, Number.MAX_SAFE_INTEGER),
  };
}

export const serialize = (state: LearningState, keepSettings = true) => JSON.stringify(keepSettings ?
  { version: VERSION, ...state } :
  { version: VERSION, ...state, settings: undefined, limits: { ...state.limits, settings: undefined } });

/**
 * Moves to the present day. A clock moved backwards keeps what was used, and a day that has already been counted finds its count
 * again. Any other later day starts a new one, so a date set wrong for a while never locks the games for long.
 */
export function onDay(state: LearningState, now: number): LearningState {
  const day = dayOf(now);
  if (day === state.day) return state;
  if (day < state.day) return { ...state, day, later: [{ day: state.day, used: state.used }, ...state.later].slice(0, MAX_LATER) };
  const counted = state.later.find((count) => count.day === day);
  return { ...state, day, used: counted?.used ?? 0, later: state.later.filter((count) => count.day > day) };
}

const roomToday = ({ settings, used }: LearningState) => Math.max(settings.perDay * MINUTE - used, 0);

/** Counts seconds paid from the stock, also on any later days retained after a clock change. */
export function countUse(state: LearningState, earned: number, now: number): LearningState {
  const today = onDay(state, now);
  return {
    ...today,
    used: today.used + earned,
    later: today.later.map((count) => ({ ...count, used: count.used + earned })),
  };
}

/** Seconds of other games that can be played now. */
export function secondsLeft(state: LearningState, now: number): number {
  const today = onDay(state, now);
  return today.gift + Math.min(today.balance, roomToday(today));
}

/** Whole minutes, for display. */
export const inMinutes = (seconds: number) => Math.floor(seconds / MINUTE);

/** Why a round of another game cannot start: the limit of the day, or no minutes in stock. Null when it can. */
export function shortage(state: LearningState, now: number): 'day' | 'stock' | null {
  if (!state.settings.on || secondsLeft(state, now) >= MIN_START) return null;
  return roomToday(onDay(state, now)) < MIN_START ? 'day' : 'stock';
}

/** Covers the time played with the gift of an adult. `left` is what it could not cover. */
export function useGift(state: LearningState, seconds: number): { state: LearningState; left: number } {
  const given = Math.min(state.gift, Math.max(seconds, 0));
  return { state: given > 0 ? { ...state, gift: state.gift - given } : state, left: seconds - given };
}

/** Uses the time played: the gift first, then the stock within the limit of the day. `missing` is what neither could cover. */
export function use(state: LearningState, seconds: number, now: number): { state: LearningState; missing: number } {
  if (!(seconds > 0)) return { state, missing: 0 };
  const today = onDay(state, now);
  const given = Math.min(today.gift, seconds);
  const earned = Math.min(today.balance, roomToday(today), seconds - given);
  const missing = seconds - given - earned;
  if (given + earned === 0) return { state, missing };
  return {
    state: {
      ...countUse(today, earned, now),
      gift: today.gift - given,
      balance: today.balance - earned,
    },
    missing,
  };
}

/**
 * What an educational round brought: all its minutes, only what was missing to fill the stock (`minutes` is then the whole stock),
 * nothing because the stock was already full, or nothing because it was too short.
 */
export type Reward = { kind: 'earned' | 'filled'; minutes: number } | { kind: 'full' } | { kind: 'short' };

/** An abandoned round brings nothing and says nothing. A lost one counts, as long as it was really played. */
export function earn(
  state: LearningState,
  { outcome, activeSeconds, actedSeconds }: Pick<RoundEnd, 'outcome' | 'activeSeconds' | 'actedSeconds'>,
): { state: LearningState; reward: Reward | null } {
  if (outcome === null) return { state, reward: null };
  if (activeSeconds < REAL_ROUND.active || actedSeconds < REAL_ROUND.acted) return { state, reward: { kind: 'short' } };
  const { perRound, stock } = state.settings;
  // The stock can be above its limit when an adult has just lowered it: what is earned stays earned.
  const room = Math.max(stock * MINUTE - state.balance, 0);
  if (room === 0) return { state, reward: { kind: 'full' } };
  if (room < perRound * MINUTE) return { state: { ...state, balance: stock * MINUTE }, reward: { kind: 'filled', minutes: stock } };
  return { state: { ...state, balance: state.balance + perRound * MINUTE }, reward: { kind: 'earned', minutes: perRound } };
}

/** A level game can accumulate wins and play time before applying the usual round reward. */
export function earnLevels(state: LearningState, round: RoundEnd, winsPerReward: number): ReturnType<typeof earn> {
  const { gameId, outcome } = round;
  if (!state.settings.on || outcome?.result !== 'won') return { state, reward: null };
  const { [gameId]: pending, ...others } = state.rewardProgress ?? {};
  const wins = (pending?.wins ?? outcome.priorWins ?? 0) + 1;
  const activeSeconds = (pending?.activeSeconds ?? 0) + round.activeSeconds;
  const actedSeconds = (pending?.actedSeconds ?? 0) + round.actedSeconds;
  if (wins < winsPerReward) {
    const rewardProgress = { ...others, [gameId]: { wins, activeSeconds, actedSeconds } };
    return { state: { ...state, rewardProgress }, reward: null };
  }
  const { rewardProgress, ...rest } = state;
  const next = Object.keys(others).length ? { ...rest, rewardProgress: others } : rest;
  return earn(next, { outcome, activeSeconds, actedSeconds });
}

export const give = (state: LearningState, minutes: number): LearningState =>
  ({ ...state, gift: Math.min(state.gift + minutes * MINUTE, MAX_GIFT) });
