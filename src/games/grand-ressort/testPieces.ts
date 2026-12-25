/** The pieces of the night train, one after the other: half of them in each of two test files. */
import { describe, expect, it } from 'vitest';
import { search, STRETCHES } from './testWays';

export const provePieces = (odd: 0 | 1): void => void describe.runIf(process.env.WHOLE)('the night train, everywhere', () => {
  it.each(STRETCHES.filter(({ id, part }) => id === 'train' && part % 2 === odd))('piece $part gives all its gears to a wound toy, and locks nobody', (one) => {
    const { far, report, wins } = search(one, 1);
    const { marks, start } = one.level;
    const [left, right] = [(marks[one.lamp] ?? start).x, marks[one.next].x];
    expect([far, wins]).toEqual([true, true]);
    expect(report).toMatchObject({ cut: false, locked: [] });
    expect(marks.filter(({ name, x }, i) => name === 'piece' && x >= left && x < right && !report.reached[i])).toEqual([]);
  }, 300_000);
});
