// Time limits by game: what is kept, how it is read, counted and limited. Pure functions, no DOM.
import { ENERGIES, type Energy } from '../../core/energy';
import type { CardMeta } from '../catalogue/card';
import { energyOf } from '../catalogue/organise';
import { between, DAY, dayOf, isDay, MAX_LATER, MIN_START, MINUTE, record, timeOf } from '../learning/values';

const DAILY = [10, 15, 20, 30, 45, 60, 90, 120] as const;
const halfHours = (from: number, to: number) => Array.from({ length: (to - from) * 2 + 1 }, (_, index) => from * 60 + index * 30);

const MINUTES_IN_ONE_GO = [10, 15, 20, 30, 45, 60] as const;

/** What an adult can choose, in minutes; the two times in minutes after midnight. Anything else falls back to the default. */
export const CHOICES = {
  /** Longest time in one go with very lively games, and with lively ones, then the break. */
  goVery: MINUTES_IN_ONE_GO,
  goLively: MINUTES_IN_ONE_GO,
  rest: [5, 10, 15, 20, 30, 60],
  /** A day, for each very lively game, for each lively game, and for all very lively games together. */
  very: DAILY,
  lively: DAILY,
  together: DAILY,
  /** Lively games close one hour before the bedtime, until the morning. */
  bed: halfHours(18, 23.5),
  morning: halfHours(5, 10),
} as const;
export type Amount = keyof typeof CHOICES;

/** The amounts that can be left out are null when they are. */
export const OPTIONAL = ['goVery', 'goLively', 'very', 'lively', 'together', 'bed'] as const satisfies readonly Amount[];
type Optional = (typeof OPTIONAL)[number];
export type Amounts = Readonly<Record<Exclude<Amount, Optional>, number> & Record<Optional, number | null>>;

/** Minutes between the end of the lively games and the bedtime. */
export const BEFORE_BED = 60;

/** Our careful choices, not a medical rule. The limits start with "balanced". The evening depends on the child, not on them. */
export const PRESETS = {
  flexible: { goVery: 30, goLively: 30, rest: 5, very: 45, lively: 60, together: null },
  balanced: { goVery: 20, goLively: 30, rest: 10, very: 30, lively: 45, together: null },
  strict: { goVery: 15, goLively: 20, rest: 15, very: 20, lively: 30, together: 30 },
} as const satisfies Record<string, Partial<Amounts>>;
export type Preset = keyof typeof PRESETS;

/** What an adult decided for one game. A missing field follows the game, or the rule of its level. */
export interface GameChoice {
  readonly energy?: Energy;
  /** Minutes a day, or null for no limit. */
  readonly perDay?: number | null;
}

export interface LimitSettings extends Amounts {
  readonly on: boolean;
  /** Whether the evening closes the calm games too. */
  readonly calmToo: boolean;
  readonly games: Readonly<Record<string, GameChoice>>;
}

export type Times = Readonly<Record<string, number>>;

/** Seconds played on one day, by game. */
export interface PlayDay {
  readonly day: string;
  readonly used: Times;
  /** Covered by the gift of an adult: shown, but not limited. */
  readonly given: Times;
  /** The part of `used` played with very lively games, by their level at that moment. */
  readonly very: number;
}

/** Time played without a real break. */
export interface Go {
  readonly seconds: number;
  /** Its latest second, in milliseconds since the epoch. */
  readonly at: number;
  /** Level of the game played last. */
  readonly level: Energy;
}

export interface LimitState {
  readonly settings: LimitSettings;
  readonly today: PlayDay;
  /** Days after `today`, in order, while the clock is behind them. */
  readonly later: readonly PlayDay[];
  /** The other days, in order, only shown. */
  readonly past: readonly PlayDay[];
  /** The time in one go with lively and very lively games. */
  readonly go: Go;
  /** The same with every game, for a simple word: it closes nothing. */
  readonly long: Go;
}

const NO_GO: Go = { seconds: 0, at: 0, level: 'calm' };
const emptyDay = (day: string): PlayDay => ({ day, used: {}, given: {}, very: 0 });

export const LIMIT_DEFAULTS: LimitState = {
  settings: { on: false, ...PRESETS.balanced, bed: 20 * 60 + 30, morning: 7 * 60, calmToo: false, games: {} },
  today: emptyDay(''),
  later: [],
  past: [],
  go: NO_GO,
  long: NO_GO,
};

/** Twice what is shown, so that a clock set wrong for a while does not empty the view. */
const MAX_PAST = 14;

const entries = (value: unknown) => Object.entries(record(value)).filter(([id]) => /^[a-z0-9-]+$/.test(id));

function parseAmount(name: Amount, value: unknown): number | null {
  if (value === null && (OPTIONAL as readonly string[]).includes(name)) return null;
  return CHOICES[name].find((choice) => choice === value) ?? LIMIT_DEFAULTS.settings[name];
}

export function parseGame(value: unknown): GameChoice {
  const { energy, perDay } = record(value);
  const level = ENERGIES.find((known) => known === energy);
  const minutes = perDay === null ? null : DAILY.find((choice) => choice === perDay);
  return { ...(level && { energy: level }), ...(minutes !== undefined && { perDay: minutes }) };
}

const parseTimes = (value: unknown): Times => Object.fromEntries(entries(value).map(([id, seconds]) => [id, between(seconds, DAY)]));

function parseDay(value: unknown): PlayDay {
  const { day, used, given, very } = record(value);
  return isDay(day) ? { day, used: parseTimes(used), given: parseTimes(given), very: between(very, DAY) } : emptyDay('');
}

const inOrder = (days: readonly PlayDay[]) => [...days].sort((a, b) => (a.day < b.day ? -1 : 1));
const parseDays = (value: unknown) => inOrder((Array.isArray(value) ? value : []).map(parseDay).filter(({ day }) => day !== ''));

function parseGo(value: unknown): Go {
  const { seconds, at, level } = record(value);
  return {
    seconds: between(seconds, DAY),
    at: between(at, Number.MAX_SAFE_INTEGER),
    level: ENERGIES.find((known) => known === level) ?? NO_GO.level,
  };
}

/** Reads each field on its own: a damaged one falls back to its default. */
export function parseLimits(value: unknown): LimitState {
  const data = record(value);
  const settings = record(data.settings);
  const amounts = Object.fromEntries((Object.keys(CHOICES) as Amount[]).map((name) => [name, parseAmount(name, settings[name])]));
  const today = parseDay(data.today);
  return {
    settings: {
      ...(amounts as unknown as Amounts),
      on: settings.on === true,
      calmToo: settings.calmToo === true,
      games: Object.fromEntries(entries(settings.games).map(([id, game]) => [id, parseGame(game)])),
    },
    today,
    later: parseDays(data.later).filter(({ day }) => day > today.day).slice(0, MAX_LATER),
    past: parseDays(data.past).filter(({ day }) => day !== today.day).slice(-MAX_PAST),
    go: parseGo(data.go),
    long: parseGo(data.long),
  };
}

export const levelOf = ({ games }: LimitSettings, meta: CardMeta): Energy => games[meta.id]?.energy ?? energyOf(meta);

/** Minutes a day for each game of this level, or null. */
export const levelLimit = ({ very, lively }: LimitSettings, energy: Energy) => ({ calm: null, lively, 'very-lively': very })[energy];

/** Minutes in one go for this level, or null. */
const goLimit = ({ goVery, goLively }: LimitSettings, energy: Energy) => ({ calm: null, lively: goLively, 'very-lively': goVery })[energy];

export function gameLimit(settings: LimitSettings, meta: CardMeta): number | null {
  const own = settings.games[meta.id]?.perDay;
  return own === undefined ? levelLimit(settings, levelOf(settings, meta)) : own;
}

const plus = (times: Times, id: string, seconds: number): Times => (seconds > 0 ? { ...times, [id]: (times[id] ?? 0) + seconds } : times);
const most = (a: Times, b: Times): Times =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((id) => [id, Math.max(a[id] ?? 0, b[id] ?? 0)]));

export const mergeTime = (total: number, fresh: number, seen?: number) =>
  seen === undefined ? Math.max(total, fresh) : Math.min(DAY, total + Math.max(0, fresh - seen));

function mergeDay(total: PlayDay, fresh: PlayDay, seen?: PlayDay): PlayDay {
  const merge = (sum: Times, next: Times, old?: Times): Times => old ? Object.fromEntries(
    [...new Set([...Object.keys(sum), ...Object.keys(next)])].map(id => [id, mergeTime(sum[id] ?? 0, next[id] ?? 0, old[id] ?? 0)]),
  ) : most(sum, next);
  return {
    day: total.day,
    used: merge(total.used, fresh.used, seen?.used), given: merge(total.given, fresh.given, seen?.given),
    very: mergeTime(total.very, fresh.very, seen?.very),
  };
}

function playDays({ today, later, past }: LimitState) {
  const days = new Map<string, PlayDay>();
  for (const entry of [today, ...later, ...past]) {
    if (!entry.day) continue;
    const previous = days.get(entry.day);
    days.set(entry.day, previous ? mergeDay(previous, entry) : entry);
  }
  return days;
}

/** An older release adds to the original space. Only its growth since the last sample is new play. */
export function mergePlayDays(state: LimitState, other: LimitState, seen?: LimitState): LimitState {
  const days = playDays(state);
  const original = seen && playDays(seen);
  for (const [day, fresh] of playDays(other)) {
    const total = days.get(day) ?? emptyDay(day);
    days.set(day, mergeDay(total, fresh, original && (original.get(day) ?? emptyDay(day))));
  }
  const today = state.today.day || other.today.day;
  const ordered = inOrder([...days.values()]);
  return {
    ...state,
    today: days.get(today) ?? state.today,
    later: ordered.filter(day => day.day > today).slice(0, MAX_LATER),
    past: ordered.filter(day => day.day < today).slice(-MAX_PAST),
  };
}

export function stricterGo(settings: LimitSettings, a: Go, b: Go): Go {
  const [older, newer] = a.at > b.at ? [b, a] : [a, b];
  if (newer.at - older.at >= settings.rest * MINUTE * 1000) return newer;
  const limit = (go: Go) => goLimit(settings, go.level) ?? Infinity;
  return { ...newer, seconds: Math.max(a.seconds, b.seconds), level: limit(older) < limit(newer) ? older.level : newer.level };
}

/** Moves to the present day, by the rules of the educational mode: what was used stays counted when the clock goes back. */
export function onDay(state: LimitState, now: number): LimitState {
  const { today, later, past } = state;
  const day = dayOf(now);
  if (day === today.day) return state;
  const known = [...past, ...later].find((other) => other.day === day) ?? emptyDay(day);
  if (day < today.day) {
    return {
      ...state,
      today: { day, used: most(today.used, known.used), given: most(today.given, known.given), very: Math.max(today.very, known.very) },
      later: [today, ...later].slice(0, MAX_LATER),
      past: past.filter((other) => other.day !== day),
    };
  }
  const passed = [...past, today, ...later.filter((other) => other.day < day)];
  return {
    ...state,
    today: known,
    later: later.filter((other) => other.day > day),
    past: inOrder(passed.filter((other) => other.day !== '' && other.day !== day)).slice(-MAX_PAST),
  };
}

/** Whether these games have been left alone for as long as a break. */
const isRested = ({ settings }: LimitState, go: Go, now: number) => now - go.at >= settings.rest * MINUTE * 1000;

/** Counts the time played: `seconds` within the limits, and `given` covered by the gift of an adult. */
export function play(state: LimitState, meta: CardMeta, seconds: number, given: number, now: number): LimitState {
  if (!(seconds + given > 0)) return state;
  const moved = onDay(state, now);
  const energy = levelOf(state.settings, meta);
  const very = energy === 'very-lively' ? seconds : 0;
  const count = (day: PlayDay): PlayDay => ({ ...day, used: plus(day.used, meta.id, seconds), very: day.very + very });
  const next = {
    ...moved,
    today: { ...count(moved.today), given: plus(moved.today.given, meta.id, given) },
    later: moved.later.map(count), // played while the clock is behind these days: it counts for them too
  };
  // A gift does not make the time in one go longer, but it is not a break either.
  const goOn = (go: Go, more: number): Go => ({ seconds: (isRested(state, go, now) ? 0 : go.seconds) + more, at: now, level: energy });
  return { ...next, go: energy === 'calm' ? state.go : goOn(state.go, seconds), long: goOn(state.long, seconds + given) };
}

export type LimitReason = 'game' | 'together' | 'break' | 'evening';

/** One limit of a game: the seconds left before it, and when the game opens again once it is reached, in milliseconds. */
export interface Room {
  readonly reason: LimitReason;
  readonly left: number;
  readonly at: number;
}

const breakEnd = ({ settings, go }: LimitState, now: number) => Math.min(go.at, now) + settings.rest * MINUTE * 1000;

/** Seconds left in one go with the level played last. Below a minute, it is the break of every lively game. */
function breakLeft({ settings, go }: LimitState): number {
  const limit = goLimit(settings, go.level);
  return limit === null ? Infinity : Math.max(limit * MINUTE - go.seconds, 0);
}

/** Seconds left in one go for a game of this level. */
function goLeft(state: LimitState, energy: Energy, now: number): number {
  const limit = (goLimit(state.settings, energy) ?? Infinity) * MINUTE;
  if (energy === 'calm' || isRested(state, state.go, now)) return limit;
  const left = Math.max(limit - state.go.seconds, 0);
  const pause = breakLeft(state);
  return pause < MIN_START ? Math.min(pause, left) : left;
}

/** Seconds before the evening, 0 during it, and its end: always from one hour before the bedtime to the morning. */
function evening({ morning }: LimitSettings, bed: number, now: number) {
  const opening = timeOf(now, morning);
  const start = timeOf(now, bed - BEFORE_BED);
  const quiet = now < opening || now >= start;
  return { left: quiet ? 0 : (start - now) / 1000, at: now < opening ? opening : timeOf(now, morning, 1) };
}

/** Every limit that applies to this game now. `gift` is used first: only the evening comes at the same time whatever is given. */
export function roomsOf(state: LimitState, meta: CardMeta, gift: number, now: number): Room[] {
  const { settings } = state;
  if (!settings.on) return [];
  const { today } = onDay(state, now);
  const energy = levelOf(settings, meta);
  const rooms: Room[] = [];
  const add = (reason: LimitReason, left: number, at: number) => rooms.push({ reason, left: gift + Math.max(left, 0), at });
  const perDay = gameLimit(settings, meta);
  const midnight = timeOf(now, 0, 1);
  if (settings.bed !== null && (energy !== 'calm' || settings.calmToo)) {
    const { left, at } = evening(settings, settings.bed, now);
    rooms.push({ reason: 'evening', left: Math.max(left, gift), at });
  }
  if (energy === 'very-lively' && settings.together !== null) add('together', settings.together * MINUTE - today.very, midnight);
  if (perDay !== null) add('game', perDay * MINUTE - (today.used[meta.id] ?? 0), midnight);
  const inOneGo = goLeft(state, energy, now);
  if (inOneGo < Infinity) add('break', inOneGo, breakEnd(state, now));
  return rooms;
}

/** Whether the gift of an adult serves for this game now: not for one that only the evening will close. */
export const usesGift = (state: LimitState, meta: CardMeta, now: number) =>
  roomsOf(state, meta, 0, now).some(({ reason, left }) => reason !== 'evening' || left === 0);

/** The limit that comes first; of two reached at once, the one that keeps the game closed for longer. */
export const strictest = (rooms: readonly Room[]): Room | null =>
  rooms.reduce<Room | null>((first, room) => (!first || room.left < first.left || (room.left === first.left && room.at > first.at) ? room : first), null);

/** What closes the lively games for everyone now, whatever the game: the evening or the break. */
export function quietNow(state: LimitState, gift: number, now: number): { reason: 'break' | 'evening'; at: number } | null {
  const { settings } = state;
  if (!settings.on || gift >= MIN_START) return null;
  if (settings.bed !== null) {
    const { left, at } = evening(settings, settings.bed, now);
    if (left === 0) return { reason: 'evening', at };
  }
  return !isRested(state, state.go, now) && breakLeft(state) < MIN_START ? { reason: 'break', at: breakEnd(state, now) } : null;
}

/** After this many minutes without a break, a calm game says a simple word. It stays open. */
const LONG = 30;
export const isLong = (state: LimitState, now: number) =>
  state.settings.on && !isRested(state, state.long, now) && state.long.seconds >= LONG * MINUTE;
