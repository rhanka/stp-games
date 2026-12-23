import { afterEach, expect, test, vi } from 'vitest';
import { ANSWER, ANSWER_PLAY, answers, follow, LAST_LIMIT, limitPlay, TEST_LIMIT } from './pace';

afterEach(() => void vi.useRealTimers());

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
    let from = 0;
    await until.touch(async () => { from = played(); });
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

test('what comes after its time is too late, even when the first look finds it', async () => {
  let clock = 0;
  const wait = async (milliseconds: number) => void (clock += milliseconds);
  const played = async () => clock / 1000;
  const late = (seconds: number) => async () => { clock += seconds * 1000; return true; };
  await expect(limitPlay({ played, now: () => clock }, 20)(late(19))).resolves.toBe(true);
  await expect(limitPlay({ played, now: () => clock }, 20)(late(21))).rejects.toThrow('The end came too late: after 20 s of play');
  // The clock alone: a page that was stuck has shown nothing meanwhile.
  await expect(limitPlay({ played: async () => 0, now: () => clock }, 20)(late(LAST_LIMIT / 1000))).rejects.toThrow('the last limit of the clock');

  // The time counts from before the touch, and again from the answer before when there is no touch.
  const until = answers({ played, now: () => clock }, wait);
  await until.touch(() => wait(ANSWER_PLAY * 1000 - 1500));
  await until(async () => true);
  await until(late(ANSWER_PLAY - 1));
  await until.touch(() => wait(ANSWER_PLAY * 1000));
  await expect(until(async () => true)).rejects.toThrow(`The answer came too late: after ${ANSWER_PLAY} s of play, answer 3 of the game`);
});

test('a page that never answers a question or a touch ends the wait by itself', async () => {
  vi.useFakeTimers();
  const never = () => new Promise<never>(() => {});
  const clock = { played: async () => 0, now: Date.now };
  const failure = async (work: Promise<unknown>, after: number) => {
    const start = Date.now();
    const message = work.then(() => 'passed', (error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(after);
    expect(await Promise.race([message, 'still waiting'])).not.toBe('still waiting');
    expect(Date.now() - start).toBe(after);
    return message;
  };
  expect(await failure(limitPlay(clock, 20)(never), ANSWER)).toBe('The page has not answered in time: no end');
  expect(await failure(limitPlay(clock, 20, { last: Date.now() + 3000 })(never), 3000)).toContain('The page has not answered in time');
  expect(await failure(limitPlay({ ...clock, played: never }, 0)(async () => true), ANSWER)).toContain('The page has not answered in time');
  const until = answers(clock, async () => {});
  expect(await failure(until(never), ANSWER)).toContain('answer 1 of the game');
  expect(await failure(answers(clock, async () => {}).touch(never), ANSWER)).toBe('The page has not answered in time, answer 1 of the game');
  expect(await failure(answers({ ...clock, played: never }, async () => {}).touch(async () => {}), ANSWER)).toContain('answer 1 of the game');
});
