import { expect, it } from 'vitest';
import { search, STRETCHES } from './testWays';

it.each(STRETCHES)('$id, piece $part, gives all its gears to a wound toy', (one) => {
  const { far, report } = search(one, 1);
  const { marks, start } = one.level;
  const [left, right] = [(marks[one.lamp] ?? start).x, marks[one.next].x];
  expect(far).toBe(true);
  expect(report).toMatchObject({ cut: false, locked: [] });
  expect(marks.filter(({ name, x }, i) => name === 'piece' && x >= left && x < right && !report.reached[i])).toEqual([]);
}, 60_000);
