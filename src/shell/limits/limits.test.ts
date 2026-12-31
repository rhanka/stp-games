import { expect, it } from 'vitest';
import type { GameMeta } from '../../core/contract';
import type { Energy } from '../../core/energy';
import { dayOf, timeOf } from '../learning/values';
import { chooseGame, presetOf } from './fields';
import {
  CHOICES, gameLimit, isLong, levelOf, LIMIT_DEFAULTS, onDay, parseLimits, play, PRESETS, quietNow,
  roomsOf, usesGift, type Amount, type LimitReason, type LimitSettings, type LimitState,
} from './limits';
import { lastDays, playedToday } from './reports';

const at = (hours: number, minutes = 0, day = 22) => new Date(2026, 11, day, hours, minutes).getTime();
const NOON = at(12);
const MINUTE = 60_000;

const game = (id: string, energy: Energy): GameMeta =>
  ({ id, title: id, summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 }, energy });
const kart = game('kart', 'very-lively');
const jump = game('jump', 'very-lively');
const snake = game('snake', 'lively');
const chess = game('chess', 'calm');

/** Nothing is limited but what the test chooses. */
const FREE = { goVery: null, goLively: null, very: null, lively: null, together: null, bed: null } as const;
const limits = (part: Partial<LimitSettings> = {}): LimitState => ({ ...LIMIT_DEFAULTS, settings: { ...LIMIT_DEFAULTS.settings, on: true, ...FREE, ...part } });
/** Minutes played from `now`, one at a time, as during a round. */
const after = (state: LimitState, meta: GameMeta, minutes: number, now = NOON) => {
  for (let i = 0; i < minutes; i++) state = play(state, meta, 60, 0, now + (i + 1) * MINUTE);
  return state;
};
const left = (state: LimitState, meta: GameMeta, now: number, gift = 0) =>
  Object.fromEntries(roomsOf(state, meta, gift, now).map((room) => [room.reason, room.left / 60])) as Partial<Record<LimitReason, number>>;

it('is off by default, with the balanced choice and a bedtime at 20:30', () => {
  const { settings } = LIMIT_DEFAULTS;
  expect(settings).toEqual({
    on: false, goVery: 20, goLively: 30, rest: 10, very: 30, lively: 45, together: null, bed: 1230, morning: 420, calmToo: false, games: {},
  });
  expect(presetOf(settings)).toBe('balanced');
  expect(presetOf({ ...settings, rest: 15 })).toBeNull();
  expect(presetOf({ ...settings, bed: null })).toBe('balanced'); // the bedtime depends on the child
  expect(roomsOf(LIMIT_DEFAULTS, kart, 0, at(22))).toEqual([]);
});

it('offers three choices that the page can show, from the most flexible to the strictest', () => {
  const [flexible, balanced, strict] = [PRESETS.flexible, PRESETS.balanced, PRESETS.strict];
  for (const preset of [flexible, balanced, strict]) {
    for (const [name, value] of Object.entries(preset)) if (value !== null) expect(CHOICES[name as Amount]).toContain(value);
    // The advice read asks for a break at least every 30 minutes.
    expect(Math.max(preset.goVery, preset.goLively)).toBeLessThanOrEqual(30);
  }
  for (const name of ['goVery', 'goLively', 'very', 'lively'] as const) {
    expect(flexible[name]).toBeGreaterThanOrEqual(balanced[name]);
    expect(balanced[name]).toBeGreaterThan(strict[name]);
  }
  expect([flexible.rest, balanced.rest, strict.rest]).toEqual([5, 10, 15]);
});

it('keeps the sound fields of a damaged entry', () => {
  const read = parseLimits({
    settings: { on: true, goVery: 17, goLively: null, rest: null, very: 45, together: '30', bed: 5, morning: 480, calmToo: 1, games: { serpent: { energy: 'calm', perDay: 7 }, dames: { perDay: null }, '<b>': {}, reversi: 3 } },
    today: { day: '2026-12-22', used: { kart: 90, chess: -4, snake: 'x' }, given: null, very: 1e9 },
    later: [{ day: '2026-12-25', used: { kart: 5 } }, { day: '2026-12-20' }, 'x'], past: 'x', go: { seconds: 60, at: 'x', level: 'wild' },
  });
  expect(read.settings).toEqual({
    on: true, goVery: 20, goLively: null, rest: 10, very: 45, lively: 45, together: null, bed: 1230, morning: 480, calmToo: false,
    games: { serpent: { energy: 'calm' }, dames: { perDay: null }, reversi: {} },
  });
  expect(read.today).toEqual({ day: '2026-12-22', used: { kart: 90, chess: 0, snake: 0 }, given: {}, very: 86_400 });
  expect(read.later.map(({ day }) => day)).toEqual(['2026-12-25']);
  expect([read.past, read.go]).toEqual([[], { seconds: 60, at: 0, level: 'calm' }]);
  for (const nothing of [undefined, null, 'x', 4, []]) expect(parseLimits(nothing)).toEqual(LIMIT_DEFAULTS);
  const played = after(after(limits(), kart, 3), chess, 2);
  expect(parseLimits(JSON.parse(JSON.stringify(played)))).toEqual(played);
});

it('follows the choice of the parent for a game, before its own level', () => {
  let { settings } = limits({ very: 30, lively: 45 });
  expect([kart, snake, chess].map((meta) => gameLimit(settings, meta))).toEqual([30, 45, null]);
  settings = chooseGame(settings, 'chess', { energy: 'very-lively' });
  expect([levelOf(settings, chess), gameLimit(settings, chess)]).toEqual(['very-lively', 30]);
  settings = chooseGame(settings, 'chess', { perDay: 60 });
  expect(gameLimit(settings, chess)).toBe(60);
  settings = chooseGame(settings, 'chess', { energy: undefined });
  expect([levelOf(settings, chess), gameLimit(settings, chess)]).toEqual(['calm', 60]);
  settings = chooseGame(chooseGame(settings, 'chess', { perDay: undefined }), 'kart', { perDay: null });
  expect(settings.games).toEqual({ kart: { perDay: null } });
  expect(gameLimit(settings, kart)).toBeNull();
});

it('counts a day by game, and by level for all the very lively games together', () => {
  const state = after(after(after(limits({ very: 30, lively: 45, together: 45 }), kart, 20), jump, 15), snake, 10);
  expect(left(state, kart, NOON)).toEqual({ game: 10, together: 10 });
  expect(left(state, jump, NOON)).toEqual({ game: 15, together: 10 });
  expect(left(state, snake, NOON)).toEqual({ game: 35 });
  expect(left(state, chess, NOON)).toEqual({});
  expect(left(after(state, kart, 15), kart, NOON)).toEqual({ game: 0, together: 0 });
  expect(roomsOf(state, kart, 0, NOON).map((room) => room.at)).toEqual([at(0, 0, 23), at(0, 0, 23)]);
});

it('closes every lively game for a break after the longest time in one go, and leaves the calm ones open', () => {
  let state = after(limits({ goVery: 20, goLively: 30 }), kart, 15);
  const now = at(12, 15);
  expect([left(state, kart, now), left(state, snake, now), left(state, chess, now)]).toEqual([{ break: 5 }, { break: 15 }, {}]);
  state = after(state, jump, 5, now); // another game does not start again from zero
  const end = at(12, 20);
  expect([left(state, kart, end), left(state, snake, end)]).toEqual([{ break: 0 }, { break: 0 }]);
  expect(roomsOf(state, kart, 0, end)[0].at).toBe(at(12, 30));
  expect(quietNow(state, 0, end)).toEqual({ reason: 'break', at: at(12, 30) });
  state = after(state, chess, 8, end); // a calm game is a break
  expect(left(state, kart, at(12, 29))).toEqual({ break: 0 });
  expect([left(state, kart, at(12, 30)), left(state, snake, at(12, 30))]).toEqual([{ break: 20 }, { break: 30 }]);
  expect(quietNow(state, 0, at(12, 30))).toBeNull();
  expect(after(state, kart, 1, at(12, 30)).go.seconds).toBe(60);
});

it('gives the break to every lively game even when only one level has a longest time', () => {
  const state = after(limits({ goVery: 20 }), kart, 20);
  expect(left(state, snake, at(12, 20))).toEqual({ break: 0 });
  expect(left(state, snake, at(12, 30))).toEqual({});
  expect(left(after(limits({ goVery: 20 }), snake, 25), kart, at(12, 25))).toEqual({ break: 0 });
});

it('ends the break when the clock went back, or after its whole length at most', () => {
  const state = after(limits({ goVery: 20 }), kart, 20);
  expect(roomsOf(state, kart, 0, at(9))[0]).toEqual({ reason: 'break', left: 0, at: at(9, 10) });
});

it('closes the lively games one hour before the bedtime, until the morning', () => {
  const state = limits({ bed: 20 * 60 + 30, morning: 7 * 60 });
  expect(left(state, kart, at(19, 20))).toEqual({ evening: 10 });
  for (const [now, end] of [[at(19, 30), at(7, 0, 23)], [at(23, 59), at(7, 0, 23)], [at(0), at(7)], [at(6, 59), at(7)]]) {
    for (const meta of [kart, snake]) expect(roomsOf(state, meta, 0, now)).toEqual([{ reason: 'evening', left: 0, at: end }]);
    expect(roomsOf(state, chess, 0, now)).toEqual([]);
    expect(quietNow(state, 0, now)).toEqual({ reason: 'evening', at: end });
  }
  expect(left(state, kart, at(7))).toEqual({ evening: 12.5 * 60 });
  expect(left(limits({ bed: 1230, calmToo: true }), chess, at(19, 30))).toEqual({ evening: 0 });
});

it('adds the gift to every limit, except that the evening does not wait for it', () => {
  const state = after(limits({ very: 30, goVery: 20, bed: 1230 }), kart, 20, at(19));
  expect(left(state, kart, at(19, 20), 600)).toEqual({ game: 20, break: 10, evening: 10 });
  expect(left(state, kart, at(19, 40), 600)).toMatchObject({ evening: 10 });
  expect(quietNow(state, 600, at(19, 40))).toBeNull();
  // A calm game that only the evening will close leaves the gift alone during the day.
  const night = limits({ bed: 1230, calmToo: true });
  expect([usesGift(night, chess, NOON), usesGift(night, chess, at(20)), usesGift(state, kart, NOON)]).toEqual([false, true, true]);
});

it('shows the time covered by the gift, does not limit it, and does not take it for a break', () => {
  let state = after(limits({ very: 30, goVery: 20 }), kart, 20);
  for (let i = 0; i < 12; i++) state = play(state, kart, 0, 60, at(12, 21 + i));
  expect(playedToday(state, at(12, 32))).toEqual({ kart: 32 * 60 });
  expect(left(state, kart, at(12, 32))).toEqual({ game: 10, break: 0 });
  expect(roomsOf(state, kart, 0, at(12, 32)).at(-1)!.at).toBe(at(12, 42));
});

it('starts a new day at midnight, and keeps what was used when the clock goes back', () => {
  const state = after(limits({ very: 30 }), kart, 20);
  const next = at(0, 1, 23);
  expect(left(state, kart, next)).toEqual({ game: 30 });
  const back = after(state, kart, 5, at(12, 0, 21)); // the clock is put back to the day before
  expect(left(back, kart, at(13, 0, 21))).toEqual({ game: 5 });
  expect(left(back, kart, at(13))).toEqual({ game: 5 }); // found again
  const tomorrow = after(state, kart, 10, next);
  expect(left(tomorrow, kart, at(13))).toEqual({ game: 10 });
  // Forward to a day not counted yet: open again, as with the educational mode.
  expect(left(state, kart, at(12, 0, 28))).toEqual({ game: 30 });
});

it('shows the last seven days, the most played game first, and forgets the older ones in the end', () => {
  let state = limits();
  for (let day = 1; day <= 22; day++) state = after(after(state, kart, 1, at(12, 0, day)), chess, day === 20 ? 5 : 0, at(15, 0, day));
  const days = lastDays(state, NOON);
  expect(days.map(({ time }) => dayOf(time))).toEqual([22, 21, 20, 19, 18, 17, 16].map((day) => `2026-12-${day}`));
  expect(days.map(({ total }) => total / 60)).toEqual([1, 1, 6, 1, 1, 1, 1]);
  expect(days[2].games).toEqual([['chess', 300], ['kart', 60]]);
  expect(lastDays(state, NOON, 'kart')[2]).toMatchObject({ total: 60, games: [['kart', 60]] });
  expect(state.past.length).toBeLessThanOrEqual(14);
  expect(lastDays(state, at(12, 0, 24)).map(({ total }) => total / 60)).toEqual([0, 0, 1, 1, 6, 1, 1]);
  expect(lastDays(limits(), NOON).every(({ total, games }) => total === 0 && games.length === 0)).toBe(true);
});

it('finds the days again after a clock set wrong for years, in both directions', () => {
  let state = limits();
  for (let day = 16; day <= 22; day++) state = after(state, kart, 2, at(12, 0, day));
  for (const year of [2020, 2035]) {
    const moved = after(state, kart, 1, new Date(year, 5, 1, 12).getTime());
    const again = lastDays(parseLimits(JSON.parse(JSON.stringify(moved))), NOON).map(({ total }) => total / 60);
    expect(again).toEqual([year === 2020 ? 3 : 2, 2, 2, 2, 2, 2, 2]);
  }
  expect(onDay(state, NOON)).toBe(state);
});

it('says a simple word after 30 minutes without a break, calm games included', () => {
  const state = after(after(limits(), chess, 20), kart, 9, at(12, 20));
  expect(isLong(state, at(12, 29))).toBe(false);
  const long = after(state, chess, 1, at(12, 29));
  expect(isLong(long, at(12, 30))).toBe(true);
  expect(isLong(long, at(12, 40))).toBe(false);
  expect(isLong({ ...long, settings: { ...long.settings, on: false } }, at(12, 30))).toBe(false);
});

it('gives the hours of the clock on the days when it changes', () => {
  // Wherever the tests run, 7:00 is 7:00.
  for (const month of [2, 9]) {
    for (let day = 22; day <= 31; day++) {
      const morning = new Date(timeOf(new Date(2026, month, day, 23).getTime(), 420, 1));
      expect([morning.getHours(), morning.getMinutes()]).toEqual([7, 0]);
    }
  }
});
