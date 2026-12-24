import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  check, clear, COPIES, help, hintOf, isDone, leans, leftOf, type Level, LEVELS, makeRound, MOST, next, nextWeighing, proofOf, put, ROOM, type Stall, STALLS, startRound, type State, tag, take, type Thing,
  told, usesBothPans, usesFruits, type Weighing,
} from './rules';

const fruit = (index: number): Thing => ({ kind: 'fruit', index });
const weight = (index: number): Thing => ({ kind: 'weight', index });
const NAMES = Object.keys(LEVELS) as Level[];
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** What a player who only reads the scales works out of a weighing: no value is taken from the stall but those that are known. */
function solved({ left, right, fruit: unknown, alike }: Weighing, weights: readonly number[], worth: ReadonlyMap<number, number>): number {
  const sum = (pan: readonly Thing[]) => pan.reduce((all, { kind, index }) => {
    if (kind === 'fruit' && index === unknown) return all;
    const value = kind === 'weight' ? weights[index] : worth.get(index);
    expect(value).toBeDefined();
    return all + value!;
  }, 0);
  return (sum(right) - sum(left)) / alike;
}

describe('the scales', () => {
  const stall: Stall = { fruits: [5, 8], weights: [1, 3, 9] };
  it('lean to the heavier side, and are level when both weigh the same', () => {
    expect(leans(stall, { left: [], right: [] })).toBeNull();
    expect(leans(stall, { left: [fruit(0)], right: [weight(1)] })).toBe('left');
    expect(leans(stall, { left: [fruit(0)], right: [weight(2)] })).toBe('right');
    expect(leans(stall, { left: [fruit(0), weight(0), weight(1)], right: [weight(2)] })).toBeNull();
  });

  it('hold each weight once and three fruits of a sort, five things on a pan', () => {
    let state: State = startRound([stall]);
    state = put(state, weight(0), 'left')!;
    expect(put(state, weight(0), 'right')).toBeNull();
    for (let i = 0; i < COPIES; i++) state = put(state, fruit(0), i ? 'left' : 'right')!;
    expect(leftOf(state, fruit(0))).toBe(0);
    expect(put(state, fruit(0), 'right')).toBeNull();
    state = put(put(state, fruit(1), 'left')!, fruit(1), 'left')!;
    expect(state.pans.left).toHaveLength(ROOM);
    expect(put(state, weight(1), 'left')).toBeNull();
    expect(put(state, fruit(7), 'right')).toBeNull();
    state = take(state, 'left', 0)!;
    expect(leftOf(state, weight(0))).toBe(1);
    expect(take(state, 'right', 4)).toBeNull();
    expect(clear(state).pans).toEqual({ left: [], right: [] });
  });

  it('note a weighing that balances once, whatever the order and the side', () => {
    let state = startRound([stall]);
    for (const [thing, side] of [[fruit(1), 'left'], [weight(0), 'left']] as const) state = put(state, thing, side)!;
    expect(state.notes).toEqual([]);
    state = put(state, weight(2), 'right')!;
    expect(state.notes).toHaveLength(1);
    state = clear(state);
    for (const [thing, side] of [[weight(0), 'right'], [fruit(1), 'right'], [weight(2), 'left']] as const) state = put(state, thing, side)!;
    expect(leans(stall, state.pans)).toBeNull();
    expect(state.notes).toHaveLength(1);
  });
});

describe('the tags', () => {
  const stalls: Stall[] = [{ fruits: [3, 7], weights: [1, 2, 5, 10] }, { fruits: [4, 6], weights: [1, 2, 5, 10] }];
  it('say on which side they are wrong, stay to be corrected, and open the next stall when all are right', () => {
    let state = startRound(stalls);
    expect(check(state, 0)).toBeNull();
    for (const bad of [0, MOST + 1, 2.5, NaN]) expect(tag(state, 0, bad)).toBeNull();
    expect(tag(state, 5, 3)).toBeNull();
    state = tag(state, 0, 2)!;
    const wrong = check(state, 0)!;
    expect(wrong).toMatchObject({ leans: 'left', ends: false, state: { misses: 1, tags: [2, null], known: [false, false] } });
    expect(check(tag(wrong.state, 0, 9)!, 0)!.leans).toBe('right');
    state = check(tag(wrong.state, 0, 3)!, 0)!.state;
    expect(state.known).toEqual([true, false]);
    // A right tag stays.
    expect(tag(state, 0, 5)).toBeNull();
    expect(check(state, 0)).toBeNull();
    // One wrong tag is a try: the star is still there. The second one takes it.
    const last = check(tag(state, 1, 7)!, 1)!;
    expect(last.ends).toBe(true);
    expect(next(last.state).stars).toBe(1);
    expect(next({ ...last.state, misses: 2 }).stars).toBe(0);
    state = next(last.state);
    expect(state).toMatchObject({ at: 1, stars: 1, misses: 0, tags: [null, null], notes: [] });
    for (const [i, value] of [4, 6].entries()) state = check(tag(state, i, value)!, i)!.state;
    state = next(state);
    expect(isDone(state)).toBe(true);
    expect(state.stars).toBe(2);
    expect(hintOf(state)).toBeNull();
    expect(put(state, weight(0), 'left')).toBeNull();
  });
});

it('tell a fruit only when nothing else on them is unknown', () => {
  const stall: Stall = { fruits: [7, 3], weights: [1, 2, 5, 10] };
  const laid = (left: Thing[], right: Thing[], state = startRound([stall])) => {
    for (const thing of left) state = put(state, thing, 'left')!;
    for (const thing of right) state = put(state, thing, 'right')!;
    return state;
  };
  expect(told(laid([fruit(0)], [weight(1), weight(2)]))).toBe(0);
  expect(told(laid([fruit(0)], [weight(2)]))).toBeNull();
  // 7 + 3 = 10 tells neither of them, and 7 = 7 tells nothing.
  expect(told(laid([fruit(0), fruit(1)], [weight(3)]))).toBeNull();
  expect(told(laid([fruit(0)], [fruit(0)]))).toBeNull();
  const known = check(tag(startRound([stall]), 1, 3)!, 1)!.state;
  expect(told(laid([fruit(0), fruit(1)], [weight(3)], known))).toBe(0);
  // A hint on scales that tell nothing takes the star.
  expect(next(help(laid([fruit(0), fruit(1)], [weight(3)]))!).stars).toBe(0);
});

describe('the proof of a stall', () => {
  it('finds a fruit against weights, by a difference, by alike ones, and through another fruit', () => {
    expect(nextWeighing({ fruits: [7], weights: [1, 2, 5] }, [false])).toMatchObject({ left: [fruit(0)], right: [weight(1), weight(2)], alike: 1 });
    const difference = nextWeighing({ fruits: [2], weights: [1, 3] }, [false])!;
    expect(usesBothPans(difference)).toBe(true);
    expect(usesFruits(difference)).toBe(false);
    expect(nextWeighing({ fruits: [5], weights: [10] }, [false])).toMatchObject({ alike: 2, right: [weight(0)] });
    const proof = proofOf({ fruits: [15, 5], weights: [10] })!;
    expect(proof.map((weighing) => weighing.fruit)).toEqual([1, 0]);
    expect(proof.every(usesFruits)).toBe(true);
  });

  it('is missing when no weighing balances', () => {
    expect(proofOf({ fruits: [7], weights: [3] })).toBeNull();
    // Both fruits hide each other: one weighing alone does not tell them.
    expect(proofOf({ fruits: [7, 11], weights: [4] })).toBeNull();
  });
});

describe.each(NAMES)('the round of level %s', (level) => {
  const { fruits, values, suits, spare } = LEVELS[level];
  const rounds = SEEDS.map((seed) => makeRound(createRandom(seed), level));

  it('has four stalls of different fruits, each found by reading the scales alone', () => {
    for (const stalls of [...rounds, spare]) {
      expect(stalls.map((stall) => stall.fruits.length)).toEqual(fruits);
      expect(stalls).toHaveLength(STALLS);
      for (const stall of stalls) {
        expect(new Set(stall.fruits).size).toBe(stall.fruits.length);
        for (const value of stall.fruits) {
          expect(value).toBeGreaterThanOrEqual(values[0]);
          expect(value).toBeLessThanOrEqual(Math.min(MOST, values[1]));
        }
        const proof = proofOf(stall);
        expect(proof, JSON.stringify(stall)).not.toBeNull();
        expect(suits(proof!), JSON.stringify(stall)).toBe(true);
        const worth = new Map<number, number>();
        for (const weighing of proof!) {
          expect(leans(stall, weighing)).toBeNull();
          expect(Math.max(weighing.left.length, weighing.right.length)).toBeLessThanOrEqual(ROOM);
          worth.set(weighing.fruit, solved(weighing, stall.weights, worth));
        }
        expect(stall.fruits.map((_, i) => worth.get(i))).toEqual(stall.fruits);
      }
    }
  });

  it('is won by the hints, with four stars', () => {
    for (const stalls of rounds.slice(0, 8)) {
      let state = startRound(stalls);
      for (let turn = 0; !isDone(state); turn++) {
        expect(turn).toBeLessThan(20);
        const hint = hintOf(state)!;
        const { weights } = state.stalls[state.at];
        const worth = new Map(state.tags.flatMap((value, i) => (state.known[i] ? [[i, value!] as const] : [])));
        state = clear(state);
        for (const side of ['left', 'right'] as const) for (const thing of hint[side]) state = put(state, thing, side)!;
        expect(leans(state.stalls[state.at], state.pans)).toBeNull();
        expect(state.notes.length).toBeGreaterThan(0);
        // These scales tell that fruit, so a hint changes nothing and costs nothing.
        expect(told(state)).toBe(hint.fruit);
        expect(help(state)).toBe(state);
        state = check(tag(state, hint.fruit, solved(hint, weights, worth))!, hint.fruit)!.state;
        if (!state.known.includes(false)) state = next(state);
      }
      expect(state.stars).toBe(STALLS);
    }
  });

  it('is drawn, not taken from the spare stalls', () => {
    const spares = new Set(spare.map((stall) => JSON.stringify(stall)));
    const drawn = rounds.flat().filter((stall) => !spares.has(JSON.stringify(stall))).length;
    expect(drawn / (rounds.length * STALLS)).toBeGreaterThan(0.9);
    expect(new Set(rounds.flat().map((stall) => JSON.stringify(stall))).size).toBeGreaterThan(rounds.length);
  });
});

it('asks for more at each level: a sum, a difference, then other fruits', () => {
  const share = (level: Level, is: (weighing: Weighing) => boolean) => {
    const all = SEEDS.flatMap((seed) => makeRound(createRandom(seed), level)).flatMap((stall) => proofOf(stall)!);
    return all.filter(is).length / all.length;
  };
  expect(share('facile', usesBothPans)).toBe(0);
  expect(share('facile', usesFruits)).toBe(0);
  expect(share('moyen', usesBothPans)).toBeGreaterThan(0.5);
  expect(share('moyen', usesFruits)).toBe(0);
  expect(share('difficile', usesFruits)).toBeGreaterThan(0.6);
});
