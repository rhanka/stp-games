import { describe, expect, it } from 'vitest';
import { reaches, STRETCHES } from './testWays';

/** Every piece of the three first levels at every pace, from its lamp to the next one with a spring that stays empty: nothing on the way may need it. Only on demand, as whole.test.ts. */
describe.runIf(process.env.WHOLE)('an empty spring', () => {
  for (const pace of ['calme', 'normal', 'vif'] as const) it.each(STRETCHES)(`leads from each lamp to the next one: $id, piece $part, ${pace}`, (piece) => {
    expect(reaches(piece, 0, pace)).toBe(true);
  }, 60_000);
});
