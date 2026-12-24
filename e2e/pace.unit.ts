import type { Page } from '@playwright/test';
import { afterEach, expect, test, vi } from 'vitest';
import { ANSWER, ANSWER_PLAY, answers, follow, type Happening, LAST_LIMIT, limitPlay, standstill, TEST_LIMIT } from './pace';

afterEach(() => void (vi.useRealTimers(), vi.unstubAllGlobals()));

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

/** A page that notes what it says, at its times, and whose every request takes `request` seconds of the clock. It plays `slow` times slower than the clock. */
function roundOf({ request = 0, slow = 1 } = {}) {
  let clock = 0;
  const played = () => clock / 1000 / slow;
  /** What will be said, each at its time. */
  let coming: Happening[] = [{ at: 0, what: 'status', text: 'À toi.' }];
  const pass = async (seconds: number) => void (clock += seconds * 1000);
  const happened = () => coming.filter(({ at }) => at <= played()).sort((one, other) => one.at - other.at);
  const until = answers({
    played: async () => played(), now: () => clock,
    tell: async () => { await pass(request); return { seconds: played(), happened: happened() }; },
  }, (milliseconds) => pass(milliseconds / 1000));
  return {
    until, pass, seconds: () => clock / 1000,
    /** The page receives a touch after one request, and says these texts so many seconds of play later; '' is the end. Then the request goes on. */
    touch: (...says: [after: number, text: string][]) => until.touch(async () => {
      await pass(request);
      const from = played();
      coming = [...happened(), { at: from, what: 'touch', text: '' }, ...says.map(([after, text]): Happening => ({ at: from + after, what: text ? 'status' : 'end', text }))];
      await pass(request);
    }),
  };
}

test('neither slow requests nor a slow script make a slow game', async () => {
  // Release 51447746820: 53 touches of about 1.1 s each, all answered, in a round that was limited to 61 s of play.
  for (const request of [0, 0.3, 3, 10]) {
    const { until, touch, pass, seconds } = roundOf({ request });
    for (let turn = 1; turn <= (request > 3 ? 2 : 12); turn++) {
      await pass(1.5);
      await touch([ANSWER_PLAY - 1, `Oui, ${turn} !`]);
      await until.says(`Oui, ${turn}\u00a0!`);
    }
    await touch([1, '']);
    await until.ends();
    expect(seconds()).toBeLessThan(LAST_LIMIT / 1000);
  }
});

test('a status that has already left when the script looks was said all the same', async () => {
  for (const request of [0, 0.3, 5]) {
    const { until, touch } = roundOf({ request });
    await touch([0.1, 'Bravo'], [0.4, 'La suite']);
    await until.says('Bravo');
    await until.says('La suite');
    await touch([0.1, 'La fin']);
    // What was said before the touch is no answer to it, but for the status that stood then.
    await expect(until.says('Bravo')).rejects.toThrow('No answer after 8 s of play, answer 3 of the game: the status says “La fin”');
  }
});

test('the same status can answer two touches', async () => {
  const { until, touch } = roundOf();
  await touch([0.1, 'Un à un']);
  await until.says('Un à un');
  await touch();
  await until.says('Un à un');
});

test('a touch that the game loses fails after its own time, by its number; one that the page does not receive fails at once', async () => {
  for (const slow of [1, 3]) {
    const { until, touch } = roundOf({ slow, request: 0.2 });
    await touch([0.3, 'Un']);
    await until.says('Un');
    await touch();
    await expect(until.says('Deux')).rejects.toThrow(`No answer after ${ANSWER_PLAY} s of play, answer 2 of the game`);
    await expect(until.touch(async () => {})).rejects.toThrow('The page has not received the touch, answer 2 of the game');
  }
  const { until } = roundOf({ slow: Infinity });
  await expect(until.says('Un')).rejects.toThrow('No answer before the last limit of the clock');
});

test('an answer that the game gives too late fails, even when the first look finds it; so does the end in place of an answer', async () => {
  const late = roundOf({ request: 5 });
  await late.touch([ANSWER_PLAY + 0.5, 'Un']);
  await expect(late.until.says('Un')).rejects.toThrow('The answer came too late: after 8.5 s of play, answer 1 of the game');
  const own = roundOf();
  await own.touch([2.5, 'Un']);
  await expect(own.until.says('Un', 2)).rejects.toThrow('No answer after 2 s of play');
  const over = roundOf();
  await over.touch([1, '']);
  await expect(over.until.says('Un')).rejects.toThrow('The round ended in place of answer 1');
  const either = roundOf();
  await either.touch([1, 'Un'], [2, '']);
  expect(await either.until.saysOrEnds((text) => text === 'Un')).toBe('Un');
  expect(await either.until.saysOrEnds((text) => text === 'Deux')).toBeNull();
});

test('what moves is waited for from the answer, not from the look', async () => {
  const { until, touch, seconds } = roundOf();
  await touch([1, 'Un'], [1.2, 'Encore'], [3, 'Un']);
  await until.says('Un');
  expect(await until.settles((text) => text === 'Un', 0.6)).toBe('Un');
  expect(seconds()).toBeGreaterThanOrEqual(3);
});

test('what comes after its time is too late, even when the first look finds it', async () => {
  let clock = 0;
  const played = async () => clock / 1000;
  const late = (seconds: number) => async () => { clock += seconds * 1000; return true; };
  await expect(limitPlay({ played, now: () => clock }, 20)(late(19))).resolves.toBe(true);
  await expect(limitPlay({ played, now: () => clock }, 20)(late(21))).rejects.toThrow('The end came too late: after 20 s of play');
  // The clock alone: a page that was stuck has shown nothing meanwhile.
  await expect(limitPlay({ played: async () => 0, now: () => clock }, 20)(late(LAST_LIMIT / 1000))).rejects.toThrow('the last limit of the clock');
});

test('a page that never answers a question or a touch ends the wait by itself', async () => {
  vi.useFakeTimers();
  const never = () => new Promise<never>(() => {});
  const clock = { played: async () => 0, now: Date.now, tell: async () => ({ seconds: 0, happened: [] }) };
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
  const mute = answers({ ...clock, tell: never }, async () => {});
  expect(await failure(mute.says('Un'), ANSWER)).toBe('The page has not answered in time, answer 1 of the game');
  expect(await failure(mute.touch(async () => {}), ANSWER)).toContain('answer 1 of the game');
  expect(await failure(answers(clock, async () => {}).touch(never), ANSWER)).toBe('The page has not answered in time, answer 1 of the game');
});

test('the page holds the game at the status that a script waits for, however late the script is', async () => {
  let frames: ((now: number) => void)[] = [];
  const shown = { textContent: 'Partie' };
  vi.stubGlobal('window', { requestAnimationFrame: (run: (now: number) => void) => frames.push(run) });
  vi.stubGlobal('document', { querySelector: () => shown });
  const page = { evaluateHandle: async (run: () => object) => {
    const state = run();
    return { evaluate: async (read: (state: object, given?: unknown) => unknown, given?: unknown) => read(state, given) };
  } };
  const time = await standstill(page as unknown as Page);
  await time.next('Vague 1 sur 2 : les barques');
  /** The times that the game is told, 100 ms after 100 ms. */
  const told: number[] = [];
  let now = 1000;
  window.requestAnimationFrame(function tick(at) {
    told.push(at);
    window.requestAnimationFrame(tick);
  });
  const turn = (count: number) => {
    for (let i = 0; i < count; i++) {
      const due = frames;
      frames = [];
      for (const run of due) run(now);
      now += 100;
    }
    return told.splice(0);
  };
  expect(turn(2)).toEqual([1000, 1100]);
  expect(await time.stands()).toBe(false);
  // With the spaces that French asks for.
  shown.textContent = 'Vague 1 sur 2\u00a0: les barques';
  expect(turn(50)).toEqual(Array(50).fill(1200));
  expect(await time.stands()).toBe(true);
  // It goes on from there, without a jump, and does not stop again for the same status.
  await time.next('Vague 2 sur 2');
  expect(await time.stands()).toBe(false);
  expect(turn(3)).toEqual([1300, 1400, 1500]);
  shown.textContent = 'Vague 2 sur 2';
  expect(turn(2)).toEqual([1600, 1600]);
  await time.next();
  expect(turn(2)).toEqual([1700, 1800]);
});
