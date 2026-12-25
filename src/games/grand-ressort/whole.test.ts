import { describe, expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { LEVELS } from './levels';
import { search, searchAll, STRETCHES } from './testWays';

/** Everywhere in the third level. It takes about six minutes, so only on demand, after a change of the level or of the engine: `WHOLE=1 npx vitest run src/games/grand-ressort/whole.test.ts`. */
describe.runIf(process.env.WHOLE)('the night train, everywhere', () => {
  it('can be finished from its start with an empty spring, and locks nobody', () => {
    const { report, wins } = searchAll(readLevel(LEVELS.find(({ id }) => id === 'train')!), 0);
    console.log('empty:', (report.steps / 60).toFixed(1), 's; states', report.states);
    expect(report).toMatchObject({ won: true, cut: false, locked: [] });
    expect(wins).toBe(true);
  }, 600_000);

  it.each(STRETCHES.filter(({ id }) => id === 'train'))('piece $part gives all its gears to a wound toy, and locks nobody', (one) => {
    const { far, report, wins } = search(one, 1);
    const { marks, start } = one.level;
    const [left, right] = [(marks[one.lamp] ?? start).x, marks[one.next].x];
    expect([far, wins]).toEqual([true, true]);
    expect(report).toMatchObject({ cut: false, locked: [] });
    expect(marks.filter(({ name, x }, i) => name === 'piece' && x >= left && x < right && !report.reached[i])).toEqual([]);
  }, 300_000);
});
