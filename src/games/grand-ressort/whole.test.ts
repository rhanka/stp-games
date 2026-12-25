import { describe, expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { LEVELS } from './levels';
import { searchAll } from './testWays';

/** Everywhere in the third level, in three files that run at the same time: this one, `whole-odd.test.ts` and `whole-even.test.ts`. Only on demand, after a change of the level or of the engine: `WHOLE=1 npx vitest run src/games/grand-ressort/whole`. */
describe.runIf(process.env.WHOLE)('the night train, everywhere', () => {
  it('can be finished from its start with an empty spring, and locks nobody', () => {
    const { report, wins } = searchAll(readLevel(LEVELS.find(({ id }) => id === 'train')!), 0);
    console.log('empty:', (report.steps / 60).toFixed(1), 's; states', report.states);
    expect(report).toMatchObject({ won: true, cut: false, locked: [] });
    expect(wins).toBe(true);
  }, 600_000);
});
