import { afterEach, describe, expect, it, vi } from 'vitest';
import { FluidMeter, keyOf, STEPS, watchScreen } from './fluidMeter';
import { QUALITY_KEY } from './quality';

function storeOf(entries: Record<string, unknown> = {}) {
  const map = new Map(Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]));
  return { map, getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
}
const LAST = STEPS.length - 1;
/** Plays a round on a device where a frame of the first step takes `slowest` ms, on a screen of 60 Hz. Returns the steps it went through, and when. */
function play(meter: FluidMeter, slowest: number, frames = 600, screen = 1000 / 60) {
  meter.begin();
  const steps = [meter.step];
  const at = [0];
  let time = 0;
  for (let n = 0; n < frames; n++) {
    const work = slowest * STEPS[meter.step].cost;
    const interval = Math.max(1, Math.ceil(work / screen - 1e-6)) * screen;
    time += interval;
    if (meter.add(interval, work)) {
      steps.push(meter.step);
      at.push(time);
    }
  }
  meter.end();
  return { steps, at };
}

/** A page at rest on a screen that turns every `screen` ms: a turn in three comes late. */
function rest(screen: number) {
  const waiting: ((now: number) => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (call: (now: number) => void) => waiting.push(call));
  watchScreen();
  let now = 1000;
  for (let i = 0; i < 60; i++) waiting.splice(0).forEach((call) => call((now += (i % 3 ? 1 : 2) * screen)));
}
afterEach(() => {
  rest(1000 / 60);
  vi.unstubAllGlobals();
});

describe('the step of a game that needs 60 pictures per second', () => {
  it('stays the best one on a good device', () => {
    expect(play(new FluidMeter('a', undefined, storeOf()), 12).steps).toEqual([0]);
  });

  it.each([[30, 1], [40, 2], [55, 3], [80, 4], [120, 5]])('goes at once to the one that can do, for frames of %i ms', (slowest, step) => {
    const { steps, at } = play(new FluidMeter('a', undefined, storeOf()), slowest);
    expect(steps).toEqual([0, step]);
    expect(at[1], 'in milliseconds').toBeLessThan(1600);
    expect(slowest * STEPS[step].cost).toBeLessThan(1000 / 60);
  });

  it('never takes 30 pictures per second as good enough while there is a lighter step', () => {
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.begin();
    for (let n = 0; n < 400; n++) meter.add(33.3);
    expect(meter.step).toBe(LAST);
  });

  it('keeps its picture on a screen that shows only 30 per second to save the battery', () => {
    expect(play(new FluidMeter('a', undefined, storeOf()), 10, 600, 1000 / 30).steps).toEqual([0]);
  });

  it.each([[50, 19], [50, 17], [30, 32], [30, 20], [30, 10]])('keeps its picture on a screen of %i Hz that it follows, with %i ms of work', (hertz, work) => {
    rest(1000 / hertz);
    const store = storeOf();
    for (let round = 0; round < 5; round++) expect(play(new FluidMeter('a', undefined, store), work, 600, 1000 / hertz).steps).toEqual([0]);
  });

  it('goes down on such a screen too when it cannot follow it', () => {
    rest(20);
    expect(play(new FluidMeter('a', undefined, storeOf()), 40, 600, 20).steps).toEqual([0, 1]);
    rest(1000 / 30);
    expect(play(new FluidMeter('a', undefined, storeOf()), 60, 600, 1000 / 30).steps).toEqual([0, 1]);
  });

  it('believes the screen no more once frames come sooner, and never learns from the frames of a round', () => {
    rest(1000 / 30);
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.begin();
    for (let n = 0; n < 30; n++) expect(meter.add(1000 / 60, 12)).toBe(false);
    for (let n = 0; n < 60; n++) meter.add(1000 / 30, 25);
    expect(meter.step).toBeGreaterThan(0);

    const calls: ((now: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (call: (now: number) => void) => calls.push(call));
    watchScreen();
    const other = new FluidMeter('b', undefined, storeOf());
    other.image = 'belle';
    other.begin();
    other.add(1000 / 30, 25);
    other.image = 'auto';
    for (let n = 0; n < 60; n++) {
      calls.splice(0).forEach((call) => call(1000 + (n * 1000) / 30));
      other.add(1000 / 30, 25);
    }
    expect(other.step).toBeGreaterThan(0);
  });

  it('forgives two long frames at the start, whenever they come', () => {
    for (let first = 0; first < 14; first++) for (let second = first + 1; second < 14; second++) {
      const meter = new FluidMeter('a', undefined, storeOf());
      meter.begin();
      for (let n = 0; n < 120; n++) expect(meter.add(n === first ? 600 : n === second ? 350 : 16.7), `${first}, ${second}`).toBe(false);
    }
  });

  it('forgets a step that came from a bad moment in a few short rounds', () => {
    const store = storeOf();
    expect(play(new FluidMeter('a', undefined, store), 120).steps.at(-1)).toBe(LAST); // the device was busy
    const steps = Array.from({ length: 6 }, () => play(new FluidMeter('a', undefined, store), 12, 90).steps.at(-1));
    expect(steps).toEqual([LAST, 2, 1, 0, 0, 0]);
  });

  it('keeps for the next round a try that was too short to tell', () => {
    const store = storeOf({ [keyOf('a')]: { step: 3, wait: 0, next: 1, room: true } });
    for (let round = 0; round < 3; round++) expect(play(new FluidMeter('a', undefined, store), 12, 20).steps).toEqual([1]);
    expect(play(new FluidMeter('a', undefined, store), 12, 90).steps).toEqual([1]);
    expect(JSON.parse(store.map.get(keyOf('a'))!).step).toBe(1);
  });

  it('forgives one long frame', () => {
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.begin();
    for (let n = 0; n < 600; n++) expect(meter.add(n % 40 === 0 ? 90 : 16.7)).toBe(false);
  });

  it('is kept for each game, and takes nothing from the others', () => {
    const store = storeOf();
    expect(new FluidMeter('a', undefined, store).step).toBe(0);
    play(new FluidMeter('b', undefined, store), 120);
    expect(JSON.parse(store.map.get(keyOf('b'))!).step).toBe(LAST);
    expect(new FluidMeter('b', undefined, store).step).toBe(LAST);
    expect(new FluidMeter('a', undefined, store).step).toBe(0);
  });

  it('tries the step above after a fluid round, and waits longer each time that it fails', () => {
    const store = storeOf({ [keyOf('a')]: { step: 3, wait: 0, next: 1, room: false } });
    const rounds = Array.from({ length: 14 }, () => play(new FluidMeter('a', undefined, store), 55).steps[0]);
    const tries = rounds.flatMap((step, n) => (step < 3 ? [n] : []));
    expect(tries[0]).toBe(1);
    expect(tries.length).toBeGreaterThan(1);
    for (let i = 2; i < tries.length; i++) expect(tries[i] - tries[i - 1]).toBeGreaterThan(tries[i - 1] - tries[i - 2]);
    // The device was only busy: it finds its best picture again.
    const steps = Array.from({ length: 60 }, () => play(new FluidMeter('a', undefined, store), 10).steps.at(-1));
    expect(steps.at(-1)).toBe(0);
  });

  const known = (level: string) => ({ [QUALITY_KEY]: { level, since: 0, last: 30, best: null, falls: 1, wait: 0, held: 0 } });
  it.each([['high', 0], ['medium', 1], ['low', 3], ['plain', 5]])('starts at %s on a device where the other games in 3D are there', (level, step) => {
    const store = storeOf(known(level));
    expect(new FluidMeter('a', undefined, store).step).toBe(step);
    // The device was only busy that day: the best picture comes back.
    const steps = Array.from({ length: 6 }, () => play(new FluidMeter('a', undefined, store), 12).steps.at(-1));
    expect(steps.at(-1)).toBe(0);
    expect(store.map.get(QUALITY_KEY)).toBe(JSON.stringify(known(level)[QUALITY_KEY]));
  });

  /** Frames of `slowest` ms at the first step until the round may go on, in milliseconds. */
  const settle = (meter: FluidMeter, slowest: number) => {
    meter.begin();
    let time = 0;
    while (!meter.settled && time < 9000) {
      const work = Math.max(1000 / 60, slowest * STEPS[meter.step].cost);
      time += work;
      meter.add(work, work);
    }
    return time;
  };
  it.each([[10, 0], [40, 2], [80, 4], [130, 5], [300, 5], [700, 5], [2000, 5]])('is known in two seconds, or in four frames, for frames of %i ms', (slowest, step) => {
    const meter = new FluidMeter('a', undefined, storeOf());
    expect(settle(meter, slowest)).toBeLessThanOrEqual(Math.max(2200, 4 * slowest));
    expect(meter.step).toBe(step);
  });

  it.each([['nothing', {}], ['a slow device in the other games', known('plain')]])('is still a guess at the next visit when a round was left before the first look, with %s', (_, map) => {
    const store = storeOf(map);
    for (let visit = 0; visit < 4; visit++) {
      const meter = new FluidMeter('a', undefined, store);
      meter.begin();
      for (let n = 0; n < 3; n++) meter.add(16, 16);
      expect(meter.settled, `visit ${visit}`).toBe(false);
      meter.end();
    }
    // A whole round then says what the device can do, and the best picture comes back.
    const steps = Array.from({ length: 6 }, () => play(new FluidMeter('a', undefined, store), 12).steps.at(-1));
    expect(steps.at(-1)).toBe(0);
    const last = new FluidMeter('a', undefined, store);
    last.begin();
    expect(last.settled).toBe(true);
  });

  it('is known at once in the next rounds, but for a try', () => {
    const store = storeOf();
    settle(new FluidMeter('a', undefined, store), 60);
    const meter = new FluidMeter('a', undefined, store);
    meter.begin();
    expect(meter.settled).toBe(true);
    const tries = new FluidMeter('b', undefined, storeOf({ [keyOf('b')]: { step: 3, wait: 0, next: 1, room: true } }));
    expect(settle(tries, 120)).toBeGreaterThan(0);
    expect(tries.step).toBe(3);
  });

  it('never changes while something is on its way, then at once', () => {
    const store = storeOf({ [keyOf('a')]: { step: 0, wait: 0, next: 1, room: false } });
    const meter = new FluidMeter('a', undefined, store);
    meter.begin();
    meter.busy = true;
    for (let n = 0; n < 200; n++) expect(meter.add(120, 120)).toBe(false);
    meter.busy = false;
    expect(meter.add(120, 120)).toBe(true);
    expect(meter.step).toBe(LAST);
  });

  it('starts the next round lighter when the slow one had no moment for it', () => {
    const store = storeOf({ [keyOf('a')]: { step: 0, wait: 0, next: 1, room: false } });
    const meter = new FluidMeter('a', undefined, store);
    meter.begin();
    meter.busy = true;
    for (let n = 0; n < 200; n++) meter.add(120, 120);
    expect(meter.begin()).toBe(true);
    expect(meter.step).toBe(LAST);
    expect(Object.keys(JSON.parse(store.map.get(keyOf('a'))!))).toEqual(['step', 'wait', 'next', 'room']);
  });

  it('forgets a slow moment that has passed before the change', () => {
    const meter = new FluidMeter('a', undefined, storeOf({ [keyOf('a')]: { step: 0, wait: 0, next: 1, room: false } }));
    meter.begin();
    meter.busy = true;
    for (let n = 0; n < 60; n++) meter.add(60, 60);
    for (let n = 0; n < 90; n++) meter.add(16.7, 10);
    meter.busy = false;
    expect(meter.add(16.7, 10)).toBe(false);
    expect(meter.step).toBe(0);
  });

  it('does what the player asks for', () => {
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.image = 'belle';
    expect(play(meter, 200).steps).toEqual([0]);
    meter.image = 'fluide';
    expect(meter.level).toBe('low');
    for (let round = 0; round < 4; round++) expect(play(meter, 20).steps).toEqual([3]);
    meter.image = 'auto';
    expect(meter.step).toBe(0);
  });
});
