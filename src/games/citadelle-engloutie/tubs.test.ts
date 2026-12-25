import { describe, expect, it } from 'vitest';
import { createPools, stepPools, turnWheel, type Waters } from '../../platform/pools';
import { type Rider, stepTubs, type Tubs } from './tubs';

const TUBS: Tubs = { travel: 4, speed: 1, body: 1 };
const WATERS: Waters = { pools: [{ x: 0, y: 0, w: 1, h: 3, from: 3 }, { x: 0, y: 0, w: 1, h: 3, from: 0 }], wheels: [{ from: 0, to: 1, speed: 0.6 }] };

/** The room in short: she comes in at the left, low; a wheel on each side sends the water across; what opens the way out is at the right, low; the way out is at the left, high; the tablet at the right, high. */
const PLACES = ['left', 'first', 'second', 'right', 'out', 'niche'] as const;
type Place = typeof PLACES[number];
interface Moment { readonly place: Place; readonly water: readonly number[]; readonly high: number; readonly open: boolean; readonly tablet: boolean }
const riderOf = (place: Place): Rider => (place === 'first' ? 0 : place === 'second' ? 1 : null);
const heightOf = (place: Place, high: number): number => ({ left: 0, right: 0, out: TUBS.travel, niche: TUBS.travel, first: high, second: TUBS.travel - high })[place];
const BESIDE: Readonly<Record<Place, readonly Place[]>> = { left: ['first'], first: ['left', 'second', 'out'], second: ['first', 'right', 'niche'], right: ['second'], out: [], niche: ['second'] };
/** Half a second, with the rules of the water and of the tubs. */
const wait = (now: Moment, place = now.place, steps = 30): Moment => {
  const water = [...now.water];
  let { high } = now;
  for (let i = 0; i < steps; i++) { stepPools(WATERS, water); high = stepTubs(TUBS, high, water, riderOf(place)); }
  return { ...now, place, water, high, open: now.open || place === 'right', tablet: now.tablet || place === 'niche' };
};
/** Her hands reach two metres, and she comes down five. */
const nexts = (now: Moment): Moment[] => {
  const all = [wait(now)];
  if (now.place === 'left' || now.place === 'right') { const water = [...now.water]; turnWheel(WATERS, water, 0); all.push(wait({ ...now, water })); }
  for (const to of BESIDE[now.place]) {
    const up = heightOf(to, now.high) - heightOf(now.place, now.high);
    if (up <= 2 && up >= -5 && (to !== 'out' || now.open)) all.push(wait(now, to));
  }
  return all;
};
const keyOf = ({ place, water, high, open, tablet }: Moment) => [place, Math.round(water[0] * 5), water[2], Math.round(high * 4), open, tablet].join();
const START: Moment = { place: 'left', water: createPools(WATERS), high: 0, open: false, tablet: false };

function search(start: Moment) {
  const nodes = new Map<string, { now: Moment; into: string[] }>([[keyOf(start), { now: start, into: [] }]]);
  for (const [from, { now }] of nodes) if (now.place !== 'out') for (const next of nexts(now)) {
    const key = keyOf(next);
    if (!nodes.has(key)) nodes.set(key, { now: next, into: [] });
    nodes.get(key)!.into.push(from);
  }
  const outs = (tablet: boolean) => {
    const good = new Set([...nodes].filter(([, { now }]) => now.place === 'out' && (!tablet || now.tablet)).map(([key]) => key));
    for (const key of good) for (const from of nodes.get(key)!.into) good.add(from);
    return good;
  };
  return { nodes, out: outs(false), marked: outs(true) };
}

describe('two tubs on one chain', () => {
  it('always come to rest, wherever they are, whatever they hold and whoever stands on one', () => {
    for (let first = 0; first <= 3; first += 0.25) for (const turned of [0, 1]) for (let from = 0; from <= 4; from += 0.5) for (const rider of [null, 0, 1] as const) {
      const water = [first, 3 - first, turned];
      let high = from;
      // The water takes five seconds at most, then the tubs four.
      for (let i = 0; i < 60 * 12; i++) { stepPools(WATERS, water); high = stepTubs(TUBS, high, water, rider); }
      const rest = high;
      for (let i = 0; i < 600; i++) { stepPools(WATERS, water); high = stepTubs(TUBS, high, water, rider); }
      expect(high).toBe(rest);
      expect(water[0] + water[1]).toBeCloseTo(3, 9);
      // At one end or the other: all the water is on one side then, and she alone is not heavier than it.
      expect(rest).toBe(turned ? 4 : 0);
    }
  });
  it('take her weight into account while the water runs: the one where she stands stays down for longer', () => {
    const leaves = (rider: Rider) => { const water = [3, 0, 1]; let steps = 0; for (; stepTubs(TUBS, 0, water, rider) === 0; steps++) stepPools(WATERS, water); return steps / 60; };
    expect(leaves(null)).toBeCloseTo(2.5, 1);
    expect(leaves(0)).toBeCloseTo(3.33, 1);
  });
  it('leave no state without a way out, nor without a way to the tablet as long as she is in the room', () => {
    const { nodes, out, marked } = search(START);
    console.log(`tubs: ${nodes.size} states`);
    expect(nodes.size).toBeGreaterThan(200);
    expect([...nodes.keys()].filter((key) => !out.has(key))).toEqual([]);
    expect([...nodes].filter(([key, { now }]) => now.place !== 'out' && !marked.has(key)).map(([key]) => key)).toEqual([]);
  });
  it('ask for the water on one side to go, then on the other side to come back', () => {
    // The fewest turns of the wheel: one to cross, one or more for the return.
    const turns = new Map<string, number>([[keyOf(START), 0]]);
    let [row, count, found] = [[START], 0, -1];
    while (row.length && found < 0) {
      const later: Moment[] = [];
      for (const now of row) for (const next of nexts(now)) {
        if (turns.has(keyOf(next))) continue;
        if (next.water[2] !== now.water[2]) { later.push(next); continue; }
        turns.set(keyOf(next), count);
        if (next.place === 'out') found = count;
        row.push(next);
      }
      row = later.filter((next) => !turns.has(keyOf(next)) && turns.set(keyOf(next), count + 1));
      count++;
    }
    console.log(`tubs: ${found} turns of the wheel`);
    expect(found).toBeGreaterThanOrEqual(2);
  });
});
