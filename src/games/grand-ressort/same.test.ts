import { expect, it } from 'vitest';
import { roundOf } from './testing';
import { feelOf } from './toy';

/** Read on the version that was online (main at b80366c2), before a game could bring its own body. Only a change made on purpose, of the rules or of these levels, changes them. */
it.each([['etabli', '1573 steps, 2f280984'], ['horloge', '1116 steps, d0b9b1a4']])('%s plays exactly as before', (id, before) => {
  expect(feelOf('normal').body).toBeUndefined();
  expect(roundOf(id)).toBe(before);
}, 120_000);
