import { expect, test } from 'vitest';
import { follow, LAST_LIMIT, limitPlay, TEST_LIMIT } from './pace';

/** Follows a round of `length` seconds of play, limited to 20, on a page whose game goes `slow` times slower than the clock. */
async function watch(length: number, slow: number, last?: number) {
  let clock = 0;
  let asked = 0;
  const played = () => clock / 1000 / slow;
  const look = limitPlay({ played: async () => (asked++, played()), now: () => clock }, 20, { last, about: () => ', here' });
  await follow(look, async () => played() >= length, async (milliseconds) => void (clock += milliseconds));
  return { seconds: clock / 1000, asked };
}

test('a slow browser only makes a round longer', async () => {
  expect(await watch(18, 1)).toEqual({ seconds: 18, asked: 0 });
  expect((await watch(18, 3)).seconds).toBe(54);
  expect((await watch(18, 10)).seconds).toBe(180);
});

test('a round that lasts too long in its own time fails, at any speed', async () => {
  for (const slow of [1, 3, 10]) for (const length of [22, Infinity]) await expect(watch(length, slow)).rejects.toThrow('No end after 20 s of play, here');
});

test('a browser that is stuck fails at the last limit of the clock, before the limit of the test', async () => {
  await expect(watch(18, Infinity)).rejects.toThrow(`the last limit of the clock, ${LAST_LIMIT / 1000} s: the browser has only shown 0.0 s of play, here`);
  await expect(watch(18, 10, 15_000)).rejects.toThrow('only shown 1.5 s of play');
  expect(LAST_LIMIT).toBeLessThan(TEST_LIMIT);
});
