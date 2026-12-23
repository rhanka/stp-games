import { describe, expect, it } from 'vitest';
import { FluidMeter, keyOf, STEPS } from './fluidMeter';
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

  it('forgives one long frame', () => {
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.begin();
    for (let n = 0; n < 600; n++) expect(meter.add(n % 40 === 0 ? 90 : 16.7)).toBe(false);
  });

  it('is kept for each game, and starts from what the other games know', () => {
    const store = storeOf({ [QUALITY_KEY]: { level: 'low' } });
    expect(new FluidMeter('a', undefined, store).level).toBe('low');
    play(new FluidMeter('b', undefined, store), 120);
    expect(JSON.parse(store.map.get(keyOf('b'))!).step).toBe(LAST);
    expect(new FluidMeter('b', undefined, store).step).toBe(LAST);
    expect(new FluidMeter('a', undefined, store).level).toBe('low');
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

  it('does what the player asks for', () => {
    const meter = new FluidMeter('a', undefined, storeOf());
    meter.image = 'belle';
    expect(play(meter, 200).steps).toEqual([0]);
    meter.image = 'fluide';
    expect(meter.level).toBe('low');
    expect(play(meter, 20).steps).toEqual([3]);
    meter.image = 'auto';
    expect(meter.step).toBe(0);
  });
});
