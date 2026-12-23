import { describe, expect, it } from 'vitest';
import { createRandom, shuffled } from '../../core/random';
import {
  type Band, BANDS, berriesLeft, canFinish, cardsLeft, createRound, type Crossing, evidence, hasMissed, hop, isCrossed, type Level, makeCrossing, solutions,
  startCrossing, type State, undo,
} from './rules';

const TEN: Crossing = { length: 10, hand: [1, 2, 3, 4], berries: [4] };
const TWENTY: Crossing = { length: 20, hand: [3, 3, 4, 5, 5], berries: [13, 17] };
const play = (state: State, card: number) => hop(state, card, state.at + state.crossing.hand[card]).state;
const playValues = (crossing: Crossing, values: readonly number[]) => values.reduce((state, value) =>
  play(state, cardsLeft(state).find((card) => crossing.hand[card] === value)!), startCrossing(crossing));

describe('solutions', () => {
  it('counts the different orders, and those that take every berry', () => {
    expect(solutions(TEN)).toEqual({ orders: 24, good: 10 });
    expect(solutions(TWENTY)).toEqual({ orders: 30, good: 3 });
    expect(isCrossed(playValues(TWENTY, [5, 3, 5, 4, 3]))).toBe(true);
  });

  it('leaves out an order that goes back into the water', () => {
    expect(solutions({ length: 3, hand: [-1, 1, 3], berries: [] })).toEqual({ orders: 6, good: 2 });
  });
});

/** Everything that a band asks for. */
const expectInside = (crossing: Crossing, band: Band) => {
  const { length, hand, berries } = crossing;
  const forward = hand.filter((card) => card > 0);
  const between = (value: number, [low, high]: readonly [number, number]) => {
    expect(value).toBeGreaterThanOrEqual(low);
    expect(value).toBeLessThanOrEqual(high);
  };
  expect(hand.reduce((sum, card) => sum + card, 0)).toBe(length);
  between(length, band.length);
  between(forward.length, band.cards);
  for (const card of forward) between(card, band.values);
  expect(hand.length - forward.length).toBe(band.back);
  for (const card of hand) if (card < 0) expect([-1, -2]).toContain(card);
  expect(new Set(berries).size).toBe(band.berries);
  expect(berries.every((berry) => berry > 0 && berry < length)).toBe(true);
  const { orders, good } = solutions(crossing);
  expect(good).toBeGreaterThan(0);
  between(good / orders, band.share);
};

describe('crossings', () => {
  for (const level of ['a', 'b', 'c'] as const) {
    BANDS[level].forEach((band, index) => {
      it(`level ${level}, crossing ${index + 1}: 500 seeds give a crossing inside its band`, () => {
        for (let seed = 0; seed < 500; seed++) {
          const crossing = makeCrossing(createRandom(seed), band);
          expectInside(crossing, band);
        }
      });
    });
  }

  it('always gives a crossing, even when no draw is good', () => {
    for (const level of ['a', 'b', 'c'] as const) {
      for (const band of BANDS[level]) {
        expectInside(band.spare, band);
        expect(makeCrossing(() => 0, band)).toBe(band.spare);
      }
      const { crossings } = createRound(() => 0, level);
      for (let i = 1; i < crossings.length; i++) expect(String(crossings[i].hand)).not.toBe(String(crossings[i - 1].hand));
    }
  });

  it('gets harder little by little: never shorter, never fewer berries nor cards', () => {
    for (const bands of Object.values(BANDS)) {
      for (let i = 1; i < bands.length; i++) {
        const [before, band] = [bands[i - 1], bands[i]];
        expect(band.length[1]).toBeGreaterThanOrEqual(before.length[1]);
        expect(band.berries).toBeGreaterThanOrEqual(before.berries);
        expect(band.cards[1]).toBeGreaterThanOrEqual(before.cards[1]);
        expect(band.share[1]).toBeLessThanOrEqual(before.share[1]);
      }
    }
  });

  it('gives the same round for the same seed, and never the same hand twice in a row', () => {
    for (const level of ['a', 'b', 'c'] as const) {
      for (let seed = 0; seed < 100; seed++) {
        const { crossings } = createRound(createRandom(seed), level);
        if (seed < 20) expect(createRound(createRandom(seed), level).crossings).toEqual(crossings);
        for (let i = 1; i < crossings.length; i++) expect(String(crossings[i].hand)).not.toBe(String(crossings[i - 1].hand));
      }
    }
  });
});

describe('hop', () => {
  const start = startCrossing(TEN);

  it('lands where the card says, whatever stone was pointed at', () => {
    expect(hop(start, 2, 3)).toMatchObject({ exact: true, kind: 'exact', path: [1, 2, 3], state: { at: 3 } });
    expect(hop(start, 2, 2)).toMatchObject({ exact: false, kind: 'start-counted', state: { at: 3 } });
    expect(hop(start, 2, 7)).toMatchObject({ exact: false, kind: 'other', state: { at: 3 } });
  });

  it('gives the card back when the hop leaves the path', () => {
    const state = startCrossing({ length: 5, hand: [-2, 3, 4], berries: [] });
    expect(hop(state, 0, 0)).toEqual({ state, path: [], exact: false, kind: 'too-far' });
    const after = play(state, 2);
    expect(hop(after, 1, 5)).toMatchObject({ kind: 'too-far', state: after });
  });

  it('goes back with a backward card: one stone short is then one too high', () => {
    const state = play(startCrossing({ length: 5, hand: [-2, 3, 4], berries: [2] }), 2);
    expect(hop(state, 0, 2)).toMatchObject({ exact: true, path: [3, 2], state: { at: 2, eaten: [2] } });
    expect(hop(state, 0, 3).kind).toBe('start-counted');
  });

  it('takes a berry only by landing on it', () => {
    expect(playValues(TEN, [3, 2]).eaten).toEqual([]);
    expect(playValues(TEN, [3, 1]).eaten).toEqual([4]);
    expect(playValues(TEN, [4]).eaten).toEqual([4]);
  });

  it('refuses a card that is not in the hand any more', () => {
    expect(() => hop(play(start, 0), 0, 1)).toThrow();
  });
});

it('gives the first state back after any series of moves', () => {
  for (let seed = 0; seed < 200; seed++) {
    const random = createRandom(seed);
    const { state: first } = createRound(random, (['a', 'b', 'c'] as Level[])[seed % 3]);
    const seen = [first];
    for (const card of shuffled(random, cardsLeft(first))) {
      const { state, kind } = hop(seen.at(-1)!, card, seen.at(-1)!.at + first.crossing.hand[card]);
      if (kind !== 'too-far') seen.push(state);
    }
    let state = seen.pop()!;
    while (seen.length > 0) {
      state = undo(state);
      expect({ ...state, help: 0, streak: 0 }).toEqual({ ...seen.pop()!, help: 0, streak: 0 });
    }
    expect(undo(state)).toEqual(state);
  }
});

it('knows when a berry is out of reach', () => {
  expect(hasMissed(startCrossing(TEN))).toBe(false);
  expect(hasMissed(playValues(TEN, [3, 2]))).toBe(true);
  expect(berriesLeft(playValues(TEN, [3, 2]))).toEqual([4]);
  // A step back can still fetch it.
  const back: Crossing = { length: 5, hand: [-1, 2, 4], berries: [3] };
  expect(canFinish(playValues(back, [4]))).toBe(true);
  expect(hasMissed(playValues(back, [4]))).toBe(false);
  expect(isCrossed(playValues(back, [4, -1, 2]))).toBe(true);
});

it('takes help away after two exact landings, and gives it back after a mistake', () => {
  let state = startCrossing(TWENTY);
  expect(state.help).toBe(1);
  state = play(state, 0);
  expect(state.help).toBe(1);
  state = play(state, 1);
  expect(state.help).toBe(0);
  state = hop(state, 2, 1).state;
  expect(state.help).toBe(1);
  state = hop(state, 3, 1).state;
  expect(state.help).toBe(2);
});

it('counts what the round showed, and nothing else', () => {
  const round = createRound(createRandom(1), 'b');
  Object.assign(round.tally, { landings: 10, exact: 7, crossed: 3, straight: 2, help: 12 });
  expect(evidence(round)).toEqual([
    { skill: 'skill_count_on', tries: 10, firstTry: 7, help: 1 },
    { skill: 'skill_number_line', tries: 10, firstTry: 7, help: 1 },
    { skill: 'skill_add_sense', tries: 3, firstTry: 2, help: 1 },
  ]);
});
