import { expect, test } from 'vitest';
import { ANSWER_PLAY, answers, follow, LAST_LIMIT, limitPlay, TEST_LIMIT } from './pace';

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

/** A round of `touches`, each given `busy` seconds of the clock after the last answer, which comes after `needs` seconds of play. */
async function touchAndWait(touches: number, busy: number, needs: (touch: number) => number, slow = 1) {
  let clock = 0;
  const played = () => clock / 1000 / slow;
  const until = answers({ played: async () => played(), now: () => clock }, async (milliseconds) => void (clock += milliseconds));
  for (let touch = 1; touch <= touches; touch++) {
    clock += busy * 1000;
    const from = played();
    await until(async () => played() - from >= needs(touch));
  }
  return clock / 1000;
}

test('a script that is slow between its touches is not a slow game', async () => {
  // Release 51409125206: 53 touches of 1.5 s each, all answered, in a round limited to 61 s of play.
  expect(await touchAndWait(53, 1.5, () => 0.3)).toBeGreaterThan(80);
  expect(await touchAndWait(20, 1.5, () => ANSWER_PLAY - 1, 1.4)).toBeGreaterThan(200);
});

test('a touch that the game loses fails after its own time, by its number', async () => {
  for (const slow of [1, 3]) await expect(touchAndWait(53, 0.2, (touch) => (touch === 7 ? Infinity : 0.3), slow)).rejects.toThrow(`No answer after ${ANSWER_PLAY} s of play, answer 7 of the game`);
  await expect(touchAndWait(400, 1.5, () => 0.3)).rejects.toThrow('No answer before the last limit of the clock');
});
