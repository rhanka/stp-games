import { expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { LEVELS } from './levels';
import { searchAll } from './testWays';

const ALL = LEVELS.map((data) => ({ id: data.id, data }));

// Those of the third level are looked for in whole.test.ts, which takes minutes.
it.each(ALL.filter(({ id }) => id !== 'train'))('$id gives all its gears to a wound toy, and locks nobody', ({ data }) => {
  const level = readLevel(data);
  const { report, wins } = searchAll(level, 1);
  expect(report).toMatchObject({ won: true, cut: false, locked: [] });
  expect(wins).toBe(true);
  expect(level.marks.filter((_, i) => !report.reached[i])).toEqual([]);
}, 60_000);

it.each(ALL)('$id has no gear before its start, nor at its exit or beyond', ({ data }) => {
  const { marks, start } = readLevel(data);
  const last = marks.find(({ name }) => name === 'exit')!.x;
  expect(marks.filter(({ name, x }) => name === 'piece' && (x < start.x || x >= last))).toEqual([]);
});
