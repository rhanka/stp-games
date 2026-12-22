// The minutes of the educational mode: what is kept, how it is read, earned and used. Pure functions, no DOM.
import type { RoundEnd } from '../../core/session';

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

export interface LearningState {
  readonly settings: Settings;
  /** Seconds earned with educational games and not used yet. */
  readonly balance: number;
  /** Seconds given by an adult, used first. The daily limit does not apply to them. */
  readonly gift: number;
  /** Local day of `used`, as YYYY-MM-DD, or '' before the first use. */
  readonly day: string;
  /** Seconds of other games played on that day, gifts excluded. */
  readonly used: number;
  /** The counts of later days, in order, while the clock is behind them: they are found again when it comes back to them. */
  readonly later: readonly DayCount[];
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
  errors: 0,
  failedAt: 0,
};

const VERSION = 1;
const MINUTE = 60;
export const MAX_GIFT = 120 * MINUTE;
const MAX_BALANCE = Math.max(...CHOICES.stock) * MINUTE;
const DAY = 24 * 60 * MINUTE;
/** Days kept in `later`, the nearest ones first. */
const MAX_LATER = 31;

/** Below this, a new round is not worth starting. */
export const MIN_START = MINUTE;
/** A finished round is a real one from this many active seconds, with an input in this many of them. */
export const REAL_ROUND = { active: 30, acted: 4 } as const;

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? { ...value } : {});
const between = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;

const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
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
  let data: Record<string, unknown>;
  try {
    data = record(JSON.parse(text ?? 'null'));
  } catch {
    return DEFAULTS;
  }
  if (data.version !== VERSION) return DEFAULTS;
  const settings = record(data.settings);
  const day = isDay(data.day) ? data.day : '';
  const amount = (name: Amount) => CHOICES[name].find((choice) => choice === settings[name]) ?? DEFAULTS.settings[name];
  return {
    settings: {
      on: settings.on === true,
      perRound: amount('perRound'),
      stock: amount('stock'),
      perDay: amount('perDay'),
      code: isCode(settings.code) ? settings.code : null,
    },
    balance: between(data.balance, MAX_BALANCE),
    gift: between(data.gift, MAX_GIFT),
    day,
    used: between(data.used, DAY),
    later: parseLater(data.later, day),
    errors: Math.floor(between(data.errors, 1000)),
    failedAt: between(data.failedAt, Number.MAX_SAFE_INTEGER),
  };
}

export const serialize = (state: LearningState) => JSON.stringify({ version: VERSION, ...state });

/** The day on the clock of the device. */
export function dayOf(now: number): string {
  const date = new Date(now);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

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
      ...today,
      gift: today.gift - given,
      balance: today.balance - earned,
      used: today.used + earned,
      // Played while the clock is behind these days: it counts for them too.
      later: today.later.map((count) => ({ ...count, used: count.used + earned })),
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

export const give = (state: LearningState, minutes: number): LearningState =>
  ({ ...state, gift: Math.min(state.gift + minutes * MINUTE, MAX_GIFT) });
