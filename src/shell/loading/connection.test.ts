// When a page asks again by itself once the connection is back: soon, once, not with everybody else, and never in a loop.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGAIN, whenBack } from './connection';

const connection = { onLine: true };
const call = vi.fn();
let stop: () => void;
let asked: () => void;
const cut = () => {
  connection.onLine = false;
  window.dispatchEvent(new Event('offline'));
};
const back = () => {
  connection.onLine = true;
  window.dispatchEvent(new Event('online'));
};
const chance = (value: number) => vi.spyOn(Math, 'random').mockReturnValue(value);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', connection);
  vi.stubGlobal('window', new EventTarget());
  call.mockReset();
  ({ stop, asked } = whenBack(call));
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([0, 0.5, 0.999])('asks a moment after the return, soon enough for a child and not with everybody else: %s', (value) => {
  chance(value);
  back();
  const wait = AGAIN.least + value * (AGAIN.most - AGAIN.least);
  expect(wait).toBeGreaterThanOrEqual(300);
  expect(wait).toBeLessThanOrEqual(1500);
  vi.advanceTimersByTime(wait - 1);
  expect(call).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2);
  expect(call).toHaveBeenCalledOnce();
});

it('asks once for ten returns in a row, and nothing goes on by itself', () => {
  for (let time = 0; time < 10; time++) {
    cut();
    vi.advanceTimersByTime(100);
    back();
    vi.advanceTimersByTime(100);
  }
  expect(call).not.toHaveBeenCalled();
  vi.advanceTimersByTime(AGAIN.most);
  expect(call).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(3_600_000);
  expect(call).toHaveBeenCalledOnce();
});

it('spaces the tries of a connection that comes and goes, and is quick again later', () => {
  chance(0);
  const times: number[] = [];
  call.mockImplementation(() => times.push(performance.now()));
  for (let time = 0; time < 10; time++) {
    cut();
    back();
    vi.advanceTimersByTime(2000);
  }
  expect(times.length).toBeGreaterThan(1);
  for (const [index, time] of times.slice(1).entries()) expect(time - times[index]).toBeGreaterThanOrEqual(AGAIN.apart);
  vi.advanceTimersByTime(60_000);
  const before = times.length;
  back();
  vi.advanceTimersByTime(AGAIN.least);
  expect(times).toHaveLength(before + 1);
});

it('asks nothing without the connection, nor once it is stopped', () => {
  back();
  cut();
  vi.advanceTimersByTime(60_000);
  back();
  stop();
  vi.advanceTimersByTime(60_000);
  expect(call).not.toHaveBeenCalled();
});

it('does not ask when the player has asked first, and asks again after another return', () => {
  back();
  vi.advanceTimersByTime(AGAIN.least - 1);
  asked();
  vi.advanceTimersByTime(60_000);
  expect(call).not.toHaveBeenCalled();
  cut();
  back();
  vi.advanceTimersByTime(AGAIN.most);
  expect(call).toHaveBeenCalledOnce();
});

it('spaces the next try from the moment when a try that had to wait has really begun', () => {
  chance(0);
  const times: number[] = [];
  let begin = () => {};
  call.mockImplementation((begun: () => void) => {
    times.push(performance.now());
    begin = begun;
  });
  back();
  vi.advanceTimersByTime(AGAIN.least);
  cut();
  back(); // its wait is already running when the first try really begins
  vi.advanceTimersByTime(4000);
  begin();
  const began = performance.now();
  vi.advanceTimersByTime(AGAIN.apart - 1);
  expect(times).toHaveLength(1);
  vi.advanceTimersByTime(AGAIN.most);
  expect(times).toHaveLength(2);
  expect(times[1] - began).toBeGreaterThanOrEqual(AGAIN.apart);
});
