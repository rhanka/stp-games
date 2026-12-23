import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { englishWords, frenchWords } from './numbers';
import {
  BOX, compare, type Day, evidence, type Form, give, isDone, type Level, LEVELS, makeDay, needs, nextOrders, open, orderOf, ordersAt, pack, put, receive, startDay, type State, type Stock, stockOf,
  takeBack, total, TRAY,
} from './rules';

const NAMES = ['20', '50', '100'] as const;
const within = (n: number, [low, high]: readonly [number, number]) => n >= low && n <= high;
const state = (boxes: number, loose: number, order: number, counter: Stock = { boxes: 0, loose: 0 }): State =>
  ({ ...startDay({ start: 0, events: [{ kind: 'order', n: order }] }, 2), stock: { boxes, loose }, counter });

/** Everything that a level asks for. */
const expectGood = (day: Day, level: Level) => {
  const rule = LEVELS[level];
  expect(day.events.map(({ kind }) => (kind === 'order' ? 'O' : 'D')).join('')).toBe(rule.events);
  expect(within(day.start, rule.start)).toBe(true);
  const orders = day.events.filter(({ kind }) => kind === 'order').map(({ n }) => n);
  expect(new Set(orders).size).toBe(orders.length);
  orders.forEach((n, i) => expect(within(n, ordersAt(rule, i, orders.length))).toBe(true));
  if (level !== '20') expect(orders.every((n) => n % 10 > 0)).toBe(true);
  let marbles = day.start;
  for (const { kind, n } of day.events) {
    if (kind === 'delivery') expect(within(n, rule.delivery)).toBe(true);
    marbles += kind === 'order' ? -n : n;
    expect(within(marbles, [0, rule.most])).toBe(true);
  }
  // The first customer needs no exchange.
  expect(orders[0] % 10).toBeLessThanOrEqual(day.start % 10);
  const { opens, packs, left } = needs(day)!;
  expect(within(opens, rule.opens)).toBe(true);
  expect(packs).toBeGreaterThan(1);
  expect(left).toBe(marbles);
};

describe('makeDay', () => {
  it.each(NAMES)('gives at level %s a day that can be served, with the exchanges asked for', (level) => {
    for (let seed = 1; seed <= 500; seed++) {
      const day = makeDay(createRandom(seed), level);
      expect(makeDay(createRandom(seed), level)).toEqual(day);
      expectGood(day, level);
    }
  });

  it.each(NAMES)('has a good spare day at level %s, for a generator that finds nothing', (level) => {
    const { spare } = LEVELS[level];
    expect(makeDay(() => 0, level)).toBe(spare);
    expectGood(spare, level);
  });
});

describe('exchanges', () => {
  it('packs ten marbles, opens a box only when the tray has room, and moves marbles one way and back', () => {
    expect(pack(state(1, 9, 5))).toBeNull();
    expect(pack(state(1, 12, 5))!.stock).toEqual({ boxes: 2, loose: 2 });
    expect(open(state(1, 10, 5))).toBeNull();
    expect(open(state(0, 3, 5))).toBeNull();
    expect(open(state(1, 9, 5))!.stock).toEqual({ boxes: 0, loose: 19 });
    expect(put(state(0, 3, 5), 10)).toBeNull();
    expect(put(state(0, 3, 5), 5)).toBeNull();
    const after = put(state(2, 8, 5), 5)!;
    expect([after.stock, after.counter]).toEqual([{ boxes: 2, loose: 3 }, { boxes: 0, loose: 5 }]);
    expect(takeBack(after, 'loose')!.counter.loose).toBe(4);
    expect(takeBack(after, 'box')).toBeNull();
    expect(takeBack(state(0, TRAY, 5, { boxes: 0, loose: 1 }), 'loose')).toBeNull();
    expect(put(state(0, 9, 5, { boxes: 0, loose: 15 }), 5)).toBeNull();
  });

  it('makes a delivery wait exactly when its loose marbles would pass 19', () => {
    for (let loose = 0; loose <= TRAY; loose++) {
      for (let n = 6; n <= 48; n++) {
        const waiting = { ...startDay({ start: 0, events: [{ kind: 'delivery', n }] }, 1), stock: { boxes: 1, loose } };
        const after = receive(waiting);
        if (loose + (n % 10) > TRAY) expect(after).toBeNull();
        else expect(total(after!.stock)).toBe(10 + loose + n);
        if (!after) expect(receive(pack(waiting)!)).not.toBeNull();
      }
    }
    expect(receive(state(1, 1, 5))).toBeNull();
  });

  it('never creates or loses a marble, whatever is done', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const random = createRandom(seed);
      let now = startDay(makeDay(random, '50'), 2);
      let all = total(now.stock);
      for (let i = 0; i < 400 && !isDone(now); i++) {
        const moves = [pack(now), open(now), put(now, 10), put(now, 5), put(now, 1), takeBack(now, 'box'), takeBack(now, 'loose')];
        const move = moves[Math.floor(random() * moves.length)];
        const order = orderOf(now);
        if (order === null) {
          const got = receive(now);
          if (got) all += now.events[now.at].n;
          now = got ?? pack(now)!;
        } else if (total(now.counter) === order && random() < 0.5) {
          now = give(now).state;
          all -= order;
        } else now = move ?? now;
        expect(total(now.stock) + total(now.counter)).toBe(all);
        expect(now.stock.loose).toBeLessThanOrEqual(TRAY);
        expect(now.counter.loose).toBeLessThanOrEqual(TRAY);
        expect(Math.min(now.stock.boxes, now.stock.loose, now.counter.boxes, now.counter.loose)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

it('has no dead end: from every state of 200 days at level 50, the customer of the moment can be served', () => {
  const key = ({ stock, counter }: State) => `${stock.boxes},${stock.loose},${counter.boxes},${counter.loose}`;
  let seen = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const day = makeDay(createRandom(seed), '50');
    let entries = new Map([['', startDay(day, 2)]]);
    for (const { kind, n } of day.events) {
      const states = new Map([...entries.values()].map((one) => [key(one), one]));
      const from = new Map<string, string[]>();
      const queue = [...states.values()];
      const good: string[] = [];
      const exits = new Map<string, State>();
      for (const now of queue) {
        const here = key(now);
        const after = kind === 'delivery' ? receive(now) : total(now.counter) === n ? give(now).state : null;
        if (after) {
          good.push(here);
          exits.set(key(after), after);
        }
        const moves = [pack(now), open(now), put(now, 10), put(now, 5), put(now, 1), takeBack(now, 'box'), takeBack(now, 'loose')];
        for (const next of moves) {
          if (!next) continue;
          const there = key(next);
          if (!states.has(there)) {
            states.set(there, next);
            queue.push(next);
          }
          from.set(there, [...(from.get(there) ?? []), here]);
        }
      }
      const served = new Set(good);
      for (const one of served) for (const before of from.get(one) ?? []) served.add(before);
      expect(served.size).toBe(states.size);
      seen += states.size;
      entries = exits;
    }
  }
  expect(seen).toBeGreaterThan(50_000);
});

describe('give', () => {
  it('is exact in every mix, and names what is wrong', () => {
    for (const loose of [6, 16]) expect(give(state(0, 0, 26, { boxes: (26 - loose) / BOX, loose })).result).toBe('exact');
    expect(compare(62, 26)).toBe('reversed');
    expect(compare(36, 26)).toBe('tens');
    expect(compare(28, 26)).toBe('ones');
    expect(compare(31, 26)).toBe('other');
    expect(compare(11, 11)).toBe('exact');
    expect(compare(1, 10)).toBe('reversed');
    expect(() => give(startDay({ start: 5, events: [{ kind: 'delivery', n: 5 }] }, 1))).toThrow('no customer');
  });

  it('keeps a wrong number on the counter, and the customer in front of it', () => {
    const { state: after, result } = give(state(0, 0, 26, { boxes: 6, loose: 2 }));
    expect(result).toBe('reversed');
    expect([after.counter, orderOf(after), after.served, after.tries]).toEqual([{ boxes: 6, loose: 2 }, 26, 0, 1]);
  });

  it('never says an order in a harder way than the level does', () => {
    let now = startDay({ start: 0, events: Array.from({ length: 9 }, () => ({ kind: 'order' as const, n: 5 })) }, 1, 3);
    const forms = Array.from({ length: 8 }, () => (now = give({ ...now, counter: { boxes: 0, loose: 5 } }).state).form);
    expect(forms).toEqual([1, 2, 2, 3, 3, 3, 3, 3]);
  });

  it('moves the form right after two exact orders in a row, left after a mistake, always from 1 to 5', () => {
    let now = startDay({ start: 0, events: Array.from({ length: 15 }, () => ({ kind: 'order' as const, n: 5 })) }, 2);
    const answer = (loose: number) => {
      now = give({ ...now, counter: { boxes: 0, loose } }).state;
      return now.form;
    };
    expect([5, 5, 5, 5, 5, 5, 5, 5].map(answer)).toEqual([2, 3, 3, 4, 4, 5, 5, 5]);
    // Only the first miss of a customer counts, and an order corrected does not start a new streak.
    expect([4, 6, 5, 5, 5].map(answer)).toEqual([4, 4, 4, 4, 5]);
    expect([4, 5, 4, 5, 4, 5].map(answer)).toEqual([4, 4, 3, 3, 2, 2]);
    expect(now.firstTry).toBe(10);
    for (let form = 2; form > 0; form--) expect(give({ ...now, form: 1 as Form, misses: 0, counter: { boxes: 0, loose: 1 } }).state.form).toBe(1);
  });
});

it('shows the two orders to come, and counts what the day showed', () => {
  const day = LEVELS[100].spare;
  expect(nextOrders(startDay(day, 3))).toEqual([24, 32]);
  expect(stockOf(72)).toEqual({ boxes: 7, loose: 2 });
  expect(evidence({ ...startDay(day, 3), tries: 6, firstTry: 4, served: 5, exchanges: 3, forms: 10 })).toEqual([
    { skill: 'skill_tens_ones', tries: 6, firstTry: 4, help: 1 },
    { skill: 'skill_read_numbers', tries: 6, firstTry: 4, help: 1 },
    { skill: 'skill_exchange_tens', tries: 3, firstTry: 3, help: 1 },
    { skill: 'skill_subtract_sense', tries: 5, firstTry: 4, help: 1 },
  ]);
});

it('writes the numbers in words, from 0 to 99', () => {
  expect([0, 1, 16, 17, 21, 30, 71, 77, 80, 81, 91, 99].map(frenchWords)).toEqual([
    'zéro', 'un', 'seize', 'dix-sept', 'vingt-et-un', 'trente', 'soixante-et-onze', 'soixante-dix-sept', 'quatre-vingts', 'quatre-vingt-un', 'quatre-vingt-onze',
    'quatre-vingt-dix-neuf',
  ]);
  expect([0, 1, 12, 15, 21, 40, 71, 77, 80, 81, 91, 99].map(englishWords)).toEqual([
    'zero', 'one', 'twelve', 'fifteen', 'twenty-one', 'forty', 'seventy-one', 'seventy-seven', 'eighty', 'eighty-one', 'ninety-one', 'ninety-nine',
  ]);
  for (const words of [frenchWords, englishWords]) expect(new Set(Array.from({ length: 100 }, (_, n) => words(n))).size).toBe(100);
});
