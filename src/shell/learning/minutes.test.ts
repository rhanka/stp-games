import { expect, it } from 'vitest';
import type { Outcome } from '../../core/contract';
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

it('earns minutes with a finished round, won or lost, up to the limit of the stock', () => {
  const first = earn(state(), real);
  expect(first).toMatchObject({ state: { balance: 300 }, reward: { kind: 'earned', minutes: 5 } });
  expect(earn(state(), { ...real, outcome: { ...won, result: 'lost' } }).reward).toEqual({ kind: 'earned', minutes: 5 });
  expect(earn(state({ balance: 28 * 60 }), real)).toMatchObject({ state: { balance: 1800 }, reward: { kind: 'earned', minutes: 2 } });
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

it('limits what an adult gives, and what is shown to whole minutes', () => {
  expect(give(state({ gift: 30 }), 10).gift).toBe(630);
  expect(give(state({ gift: MAX_GIFT }), 60).gift).toBe(MAX_GIFT);
  expect(inMinutes(119)).toBe(1);
});

it('reads back what it wrote', () => {
  const written = state({ balance: 12.5, gift: 3, used: 9, errors: 2, failedAt: NOON }, { perDay: 90, code: '0420' });
  expect(parseState(serialize(written))).toEqual(written);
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
    balance: 7200, gift: 0, day: '', used: 0, errors: 2, failedAt: 0,
  });
  expect(parseState('{"version":1,"settings":{"on":"yes"}}')).toEqual(DEFAULTS);
});
