import { expect, it } from 'vitest';
import { boundaries, capacity, HINT_LIMIT, key, moves, pour, quantity, read, solve, visible, won } from './rules';
import beach from './beach';
import { legacy as tall } from './parts/hauts';
import neck from './parts/cols';
import { legacy as hidden } from './parts/secrets';
import dunes from './parts/dunes';

it('moves just the top run and stops at the rim', () => {
  const s = read('abbb/bb/a//bbbb/+bb');
  expect(s.jars.map((_, i) => quantity(s, 0, i))).toEqual([0, 2, 0, 3, 0, 3]);
  expect(pour(s, { from: 0, to: 1 })?.jars[0]).toBe('ab');
  expect(pour(s, { from: 0, to: 2 })).toBeNull();
  expect(pour(s, { from: 3, to: 1 })).toBeNull();
  expect(s.jars[0]).toBe('abbb');
  expect(won(read('aa/a//ccc'))).toBe(true);
});

it('remembers the first kind even after emptying the neck', () => {
  const full = pour(read('ab/a//*'), { from: 0, to: 3 })!;
  const empty = pour(full, { from: 3, to: 2 })!;
  expect(quantity(empty, 1, 3)).toBe(0);
  expect(quantity(empty, 2, 3)).toBe(1);
});

it('reveals a covered layer only at the surface', () => {
  const start = read('aBca//');
  const next = pour(start, { from: 0, to: 1 })!;
  expect(visible(next.jars[0])).toBe('a?c');
  expect(pour(next, { from: 0, to: 2 })!.jars[0]).toBe('ab');
});

it('distinguishes no solution from an unfinished search', () => {
  const blocked = read('aaab/bbbc/ccca');
  expect(moves(blocked)).toEqual([]);
  expect(solve(blocked)).toBeNull();
  expect(solve(read(beach[0]), 0)).toBeUndefined();
});

it('proves every level, in order within each chapter', () => {
  const seen = new Set<string>();
  for (const levels of [beach, tall, neck, hidden, dunes]) {
    let least = 4;
    expect(levels).toHaveLength(15);
    for (const level of levels) {
      let state = read(level);
      seen.add(key(state));
      expect(state.jars.filter(jar => !jar)).toHaveLength(2);
      expect(boundaries(state)).toBeGreaterThanOrEqual(new Set(state.jars.join('').toLowerCase()).size);
      const path = solve(state, HINT_LIMIT)!;
      expect(path.length).toBeGreaterThanOrEqual(least);
      least = path.length;
      for (const move of path) {
        state = pour(state, move)!;
        expect(state.jars.every((jar, i) => jar.length <= capacity(state, i))).toBe(true);
      }
      expect(won(state)).toBe(true);
    }
  }
  expect(seen.size).toBe(75);
});
