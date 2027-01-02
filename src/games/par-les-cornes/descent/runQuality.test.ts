import { expect, it } from 'vitest';
import { testTheme } from '../../../core/testing';
import { fakeContext } from '../../../gl3d/testContext';
import { RaceRenderer } from './render';
import { RunMeter, RunQuality } from './runQuality';

const init = { view: { width: 624, height: 390 }, name: 'par-les-cornes', theme: testTheme, reducedMotion: false };
const saved = (step: number) => ({
  key: 'test', store: {
    getItem: (key: string) => key === 'test.par-les-cornes' ? JSON.stringify({ step, wait: 9, next: 2, room: false }) : null,
    setItem() {},
  },
});

class Trial extends RaceRenderer {
  get timing() { return this.meter; }
  lines(w = 1280, h = 800, dpr = 1.5) { return Math.round(Math.min(w, h) * this.pixelRatioFor(w, h, dpr)); }
}
const trial = (step: number) => new Trial(fakeContext().gl as unknown as WebGL2RenderingContext, { ...init, memory: saved(step) });

it('reads the original per-device hints without reinterpreting reduced medium as full low', () => {
  for (const [step, level, ratio] of [[0, 'medium', 1], [1, 'medium', .84], [2, 'low', .95], [3, 'low', .8], [4, 'low', .375]] as const) {
    const meter = new RunMeter({ ...init, memory: saved(step) });
    meter.begin();
    expect([meter.level, meter.ratio]).toEqual([level, ratio]);
  }
});

it.each([30, 50, 60, 90, 120])('uses whole refresh intervals on a %i Hz display, including jitter', hz => {
  const race = trial(0), turn = 1000 / hz, turns = Math.floor(hz / 30);
  for (let i = 0; i < 80; i++) race.readyToDraw(i * turn + (i % 2 ? 1 : 0));
  expect(race.timing.refreshHz).toBe(hz);
  expect(race.timing.budget).toBeCloseTo(turn * turns);
  for (let i = 0; i < 350; i++) race.timing.add(turn * turns + (i % 3 ? 3.1 : -1));
  expect(race.timing.step).toBe(0);
  race.dispose();
});

it.each([2, 4])('settles in under four seconds at %i times the 720-line budget without oscillating', factor => {
  for (const initial of [0, 4]) {
    const race = trial(initial);
    const seen = [race.lines()];
    let now = 0, last = 0;
    while (now < 12_000) {
      const work = factor * (1000 / 30) * (race.lines() / 720) ** 2;
      const elapsed = Math.ceil(work / (1000 / 60) - 1e-6) * (1000 / 60);
      now += elapsed;
      race.timing.add(elapsed, work);
      if (race.lines() !== seen.at(-1)) { seen.push(race.lines()); last = now; }
    }
    expect(seen.slice(-3)).toEqual([720, 600, 480]);
    expect(last).toBeLessThan(4000);
    expect(race.lines(600, 1000, 2)).toBe(480);
    expect(race.lines(390, 800, 2)).toBe(480);
    race.dispose();
  }
});

it('relearns a 30 Hz battery-saving display before dropping pixels for its jitter', () => {
  const race = trial(4);
  for (let i = 0; i < 30; i++) race.readyToDraw(20 * i);
  expect(race.timing.refreshHz).toBe(50);
  race.newRound();
  let now = 1200;
  for (let i = 0; i < 120; i++) {
    const dt = 1000 / 30 + (i % 2 ? 3 : -3);
    now += dt;
    race.readyToDraw(now);
    race.timing.add(dt);
    expect(race.lines()).toBe(720);
  }
  expect(race.timing.refreshHz).toBe(30);
  race.dispose();
});

it('keeps at least 480 lines on the short side in all three image modes', () => {
  const race = trial(4);
  for (const mode of ['auto', 'fluide', 'belle'] as const) {
    race.setImage(mode);
    expect(race.lines(800, 390, 1)).toBeGreaterThanOrEqual(480);
  }
  race.dispose();
});

it('holds 600 on sustained load without fences, then climbs with headroom and ignores a pause', () => {
  const race = trial(4);
  race.timing.add(5500);
  expect(race.lines()).toBe(720);
  for (let i = 0; i < 15; i++) race.timing.add(race.lines() > 600 ? 50 : 33);
  expect(race.lines()).toBe(600);
  for (let i = 0; i < 120; i++) race.timing.add(33, 29);
  expect(race.lines()).toBe(600);
  for (let i = 0; i < 160; i++) race.timing.add(33, 12);
  expect(race.lines()).toBe(720);
  for (let i = 0; i < 30; i++) race.timing.add(66, 60);
  expect(race.lines()).toBe(480);
  race.setImage('belle');
  expect(race.lines()).toBeGreaterThan(720);
  race.dispose();
});

it.each([0, 4])('stops climbing after a reversal until the next race, starting at step %i', step => {
  const race = trial(step), meter = race.timing;
  const draw = (n: number, ms: number) => {
    for (let i = 0; i < n; i++) meter.add(ms, ms);
    return race.lines();
  };
  expect(draw(40, 70)).toBe(480);
  meter.busy = true;
  expect(draw(600, 10)).toBe(480);
  meter.busy = false;
  expect(draw(500, 10)).toBe(600);
  expect(draw(499, 10)).toBe(600);
  expect(draw(1, 10)).toBe(720);
  expect(draw(10, 70)).toBe(480);
  meter.rewarm();
  expect(draw(2000, 10)).toBe(480);
  race.newRound();
  expect(draw(40, 70)).toBe(480);
  expect(draw(500, 10)).toBe(600);
  race.dispose();
});

it('detects repeated missed refreshes even when each late frame is followed by an on-time one', () => {
  const race = trial(4);
  for (let i = 0; i < 24; i++) race.timing.add(race.lines() > 600 && i % 2 ? 50 : 33);
  expect(race.lines()).toBe(600);
  race.dispose();
});

it('keeps the measured descent from raising resolution on an already slow low step', () => {
  const race = trial(3);
  let lines = race.lines();
  for (let i = 0; i < 80; i++) {
    race.timing.add(67, 63);
    expect(race.lines()).toBeLessThanOrEqual(lines);
    lines = race.lines();
  }
  expect(lines).toBe(480);
  race.dispose();
});

it('keeps 720 lines on a tablet even with a saved bottom step, in either orientation', () => {
  const { gl } = fakeContext();
  const renderer = new RaceRenderer(gl as unknown as WebGL2RenderingContext, {
    view: { width: 624, height: 390 }, name: 'par-les-cornes', theme: testTheme, reducedMotion: false,
    memory: { key: 'test', store: { getItem: () => '{"step":4,"wait":9}', setItem() {} } },
  });
  for (const [width, height, dpr] of [[1280, 800, 1.5], [1000, 600, 2], [600, 1000, 2], [1920, 1080, 1]]) {
    expect(Math.round(Math.min(width, height) * renderer.pixelRatioFor(width, height, dpr))).toBe(720);
  }
  renderer.setImage('belle');
  expect(renderer.pixelRatioFor(1280, 800, 1.5)).toBeGreaterThan(1);
  renderer.dispose();
});

it('keeps the original low step when every other display refresh is met', () => {
  const meter = new RunMeter({ view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: false, level: 'low' });
  for (let i = 0; i < 150; i++) meter.add(1000 / 30, 25);
  expect([meter.level, meter.ratio]).toEqual(['low', .95]);
});

it('drops detail on a prolonged stall and admits the next 30 Hz picture after 25 ms of work', () => {
  const meter = new RunMeter({ view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: false });
  for (let i = 0; i < 5; i++) meter.add(300);
  expect([meter.level, meter.atFloor]).toEqual(['low', true]);
  for (let i = 0; i < 60; i++) {
    meter.add(1000 / 30, 25);
    expect(meter.spacing).toBeGreaterThan(1000 / 60);
    expect(meter.spacing).toBeLessThan(1000 / 30);
  }
});

it('starts software drawing light, respects belle and retries after quick pictures', () => {
  const init = { view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: false };
  const meter = new RunMeter(init, true);
  meter.image = 'auto';
  meter.begin();
  expect([meter.level, meter.ratio, meter.spacing]).toEqual(['low', 0.375, 250]);
  for (let i = 0; i < 5; i++) meter.add(1500);
  expect(meter.atFloor).toBe(true);
  for (let i = 0; i < 303; i++) meter.add(33, 12);
  expect([meter.lines, meter.atFloor]).toEqual([600, true]);
  for (let i = 0; i < 153; i++) meter.add(33, 12);
  expect([meter.level, meter.ratio]).toEqual(['medium', 1]);
  expect(meter.begin()).toBe(true);
  expect(meter.atFloor).toBe(true);
  meter.image = 'belle';
  expect([meter.level, meter.ratio]).toEqual(['medium', 1]);
  expect(new RunMeter(init).ratio).toBe(1);
});

it('ignores startup hitches and hitches after a quality change on a good phone', () => {
  const quality = new RunQuality();
  for (const change of [() => quality.newRound(), () => quality.warmUp()]) {
    change();
    for (const interval of [220, 110, 95, ...Array<number>(27).fill(17)]) {
      expect(quality.add(interval)).toBeUndefined();
    }
    expect(quality.add(17)).toBe('measure');
    expect(quality.limited).toBe(false);
  }
});

it('bounds the warm-up by slow drawing time on a machine taking 300 ms per frame', () => {
  const quality = new RunQuality();
  for (let i = 0; i < 4; i++) expect(quality.add(300)).toBeUndefined();
  expect(quality.add(300)).toBe('resize');
  expect(quality.limited).toBe(true);
});

it('resets the slow streak after a pause and requires consecutive long frames', () => {
  const quality = new RunQuality();
  for (let i = 0; i < 30; i++) quality.add(17);
  expect(quality.add(90)).toBe('measure');
  expect(quality.add(3500)).toBeUndefined();
  expect(quality.add(100)).toBe('measure');
  expect(quality.add(17)).toBe('measure');
  expect(quality.limited).toBe(false);
  expect(quality.add(80)).toBe('measure');
  expect(quality.add(80)).toBe('resize');
});

it('tries the meter ratio only once per round after five seconds of quick pictures', () => {
  const quality = new RunQuality();
  const slow = () => { for (let i = 0; i < 5; i++) quality.add(300); };
  slow();
  for (let i = 0; i < 151; i++) expect(quality.add(33)).toBeUndefined();
  expect(quality.add(33)).toBe('resize');
  expect(quality.limited).toBe(false);
  slow();
  for (let i = 0; i < 160; i++) expect(quality.add(33)).toBeUndefined();
  expect(quality.limited).toBe(true);
});
