import { expect, it } from 'vitest';
import type { Outcome } from '../../core/contract';
import { LIMIT_DEFAULTS } from '../limits/limits';
import {
  CHOICES, DEFAULTS, dayOf, earn, give, inMinutes, MAX_GIFT, onDay, parseState, secondsLeft, serialize, shortage, use,
  type LearningState, type Settings,
} from './minutes';

const NOON = new Date(2026, 11, 22, 12).getTime();
const HOUR = 3_600_000;
const TODAY = dayOf(NOON);

function state(part: Partial<LearningState> = {}, settings: Partial<Settings> = {}): LearningState {
  return { ...DEFAULTS, day: TODAY, ...part, settings: { ...DEFAULTS.settings, on: true, ...settings } };
}

const won: Outcome = { result: 'won', message: '' };
const real = { outcome: won, activeSeconds: 90, actedSeconds: 20 };

it('is off by default, with the amounts chosen by the owner', () => {
  expect(DEFAULTS.settings).toEqual({ on: false, perRound: 5, stock: 30, perDay: 45, code: null });
  for (const name of ['perRound', 'stock', 'perDay'] as const) expect(CHOICES[name]).toContain(DEFAULTS.settings[name]);
  expect(shortage(DEFAULTS, NOON)).toBeNull();
});

it.each(['won', 'lost', 'draw', 'finished'] as const)('earns minutes with a round whose outcome is "%s"', (result) => {
  const after = earn(state(), { ...real, outcome: { ...won, result } });
  expect(after).toMatchObject({ state: { balance: 300 }, reward: { kind: 'earned', minutes: 5 } });
});

it.each([
  [29.9, 4, 'short'], [30, 4, 'earned'], [600, 3, 'short'], [30, 3, 'short'],
])('counts a round of %d active seconds with an input in %d of them as "%s"', (activeSeconds, actedSeconds, kind) => {
  const after = earn(state(), { outcome: won, activeSeconds, actedSeconds });
  expect(after.reward?.kind).toBe(kind);
  expect(after.state.balance).toBe(kind === 'earned' ? 300 : 0);
});

it('fills the stock up to its limit, and says so whenever something was added', () => {
  expect(earn(state({ balance: 25 * 60 }), real)).toMatchObject({ state: { balance: 1800 }, reward: { kind: 'earned', minutes: 5 } });
  for (const missing of [299, 90, 20, 0.5]) {
    expect(earn(state({ balance: 1800 - missing }), real)).toMatchObject({ state: { balance: 1800 }, reward: { kind: 'filled', minutes: 30 } });
  }
  expect(earn(state({ balance: 1800 }), real)).toMatchObject({ state: { balance: 1800 }, reward: { kind: 'full' } });
  // An adult has just lowered the limit: nothing is taken back.
  expect(earn(state({ balance: 1800 }, { stock: 10 }), real)).toMatchObject({ state: { balance: 1800 }, reward: { kind: 'full' } });
});

it.each([
  ['left before the end', { ...real, outcome: null }, null],
  ['lost on purpose in a few seconds', { outcome: { ...won, result: 'lost' as const }, activeSeconds: 6, actedSeconds: 5 }, { kind: 'short' }],
  ['left to run without playing', { outcome: { ...won, result: 'lost' as const }, activeSeconds: 600, actedSeconds: 1 }, { kind: 'short' }],
])('earns nothing with a round %s', (_, round, reward) => {
  const before = state({ balance: 60 });
  expect(earn(before, round)).toEqual({ state: before, reward });
});

it('uses the gift first, then the stock, and only the stock counts for the day', () => {
  const { state: after, missing } = use(state({ gift: 40, balance: 100 }), 60, NOON);
  expect(after).toMatchObject({ gift: 0, balance: 80, used: 20 });
  expect(missing).toBe(0);
  expect(use(state({ balance: 25 }), 60, NOON)).toMatchObject({ state: { balance: 0, used: 25 }, missing: 35 });
  expect(use(state({ balance: 600, used: 45 * 60 - 10 }), 60, NOON)).toMatchObject({ state: { balance: 590, used: 2700 }, missing: 50 });
});

it('ignores a time played that is not a positive number', () => {
  const before = state({ balance: 100 });
  for (const seconds of [0, -5, Number.NaN]) expect(use(before, seconds, NOON)).toEqual({ state: before, missing: 0 });
});

it('says why a round cannot start', () => {
  expect(shortage(state(), NOON)).toBe('stock');
  expect(shortage(state({ balance: 59 }), NOON)).toBe('stock');
  expect(shortage(state({ balance: 60 }), NOON)).toBeNull();
  expect(shortage(state({ balance: 1800, used: 45 * 60 }), NOON)).toBe('day');
  expect(shortage(state({ balance: 1800, used: 45 * 60, gift: 600 }), NOON)).toBeNull();
  expect(shortage(state({}, { on: false }), NOON)).toBeNull();
});

it('starts a new count at midnight, and keeps the stock and the gift', () => {
  const late = new Date(2026, 11, 22, 23, 59, 59).getTime();
  const used = state({ balance: 600, gift: 60, used: 45 * 60 });
  expect(secondsLeft(used, late)).toBe(60);
  expect(secondsLeft(used, late + 1000)).toBe(660);
  expect(use(used, 90, late + 1000).state).toMatchObject({ day: '2026-12-23', used: 30, gift: 0, balance: 570 });
});

it('keeps the count when the clock goes back, and never stays stuck in the future', () => {
  const full = state({ balance: 600, used: 45 * 60 });
  expect(shortage(full, NOON - 24 * HOUR)).toBe('day');
  // The date was 2030 for a while, then it is right again: the count holds today, and starts again tomorrow.
  const wrong = { ...full, day: '2030-01-01' };
  expect(shortage(wrong, NOON)).toBe('day');
  const back = onDay(wrong, NOON);
  expect(back.day).toBe(TODAY);
  expect(shortage(back, NOON + 24 * HOUR)).toBeNull();
});

it('finds the count of a day again when the clock goes back, then forward', () => {
  const full = state({ balance: 1800, used: 45 * 60 });
  for (const days of [1, 2, 40]) {
    // Something is used while the clock is back, so that the earlier day is written.
    const back = use({ ...full, gift: 30 }, 30, NOON - days * 24 * HOUR).state;
    expect(back.day).not.toBe(TODAY);
    expect(shortage(back, NOON), `${days} days`).toBe('day');
  }
  // What is used meanwhile counts too, on the day before and on a day in between.
  let some = state({ balance: 1800, used: 10 * 60 });
  some = use(some, 5 * 60, NOON - 48 * HOUR).state;
  some = use(some, 7 * 60, NOON - 24 * HOUR).state;
  expect(some.used).toBe(7 * 60);
  some = parseState(serialize(some));
  expect(onDay(some, NOON).used).toBe(22 * 60);
  // The next midnight counts as usual.
  expect(onDay(onDay(some, NOON), NOON + 24 * HOUR).used).toBe(0);
  expect(onDay(some, NOON + 24 * HOUR)).toMatchObject({ used: 0, later: [] });
});

it('opens a day once at most, however often the clock goes back and forward', () => {
  let current = state({ balance: 7200, used: 45 * 60 });
  let played = 0;
  for (let i = 0; i < 20; i++) {
    const now = NOON - (2 - (i % 2)) * 24 * HOUR;
    const { state: next, missing } = use(current, 45 * 60, now);
    played += 45 * 60 - missing;
    current = { ...next, balance: 7200 };
  }
  expect(played).toBeLessThanOrEqual(2 * 45 * 60); // two other days
  expect(shortage(current, NOON)).toBe('day');
});

it('limits what an adult gives, and what is shown to whole minutes', () => {
  expect(give(state({ gift: 30 }), 10).gift).toBe(630);
  expect(give(state({ gift: MAX_GIFT }), 60).gift).toBe(MAX_GIFT);
  expect(inMinutes(119)).toBe(1);
});

it('reads back what it wrote', () => {
  const written = state({ balance: 12.5, gift: 3, used: 9, errors: 2, failedAt: NOON }, { perDay: 90, code: '0420' });
  expect(parseState(serialize(written))).toEqual(written);
  const back = { ...written, later: [{ day: '2026-12-25', used: 40 }] };
  expect(parseState(serialize(back))).toEqual(back);
  // An entry written before this field, or a damaged one.
  for (const later of [undefined, 4, {}, [null], [{ day: 'demain', used: 3 }], [{ day: TODAY, used: 3 }]]) {
    expect(parseState(JSON.stringify({ version: 1, ...written, later }))).toEqual(written);
  }
});

it.each([null, '', '{', 'null', '3', '[]', '"text"', '{}', '{"version":2,"settings":{"on":true}}'])('falls back to the defaults for %j', (text) => {
  expect(parseState(text)).toEqual(DEFAULTS);
});

it('keeps the sound fields of a damaged entry, within the limits', () => {
  const damaged = {
    version: 1, settings: { on: true, perRound: 5000, stock: '60', perDay: 60, code: '12a4' },
    balance: 1e9, gift: -4, day: 'demain', used: 'x', errors: 2.7, failedAt: null,
  };
  expect(parseState(JSON.stringify(damaged))).toEqual({
    settings: { on: true, perRound: 5, stock: 30, perDay: 60, code: null },
    balance: 7200, gift: 0, day: '', used: 0, later: [], limits: LIMIT_DEFAULTS, errors: 2, failedAt: 0,
  });
  expect(parseState('{"version":1,"settings":{"on":"yes"}}')).toEqual(DEFAULTS);
});
