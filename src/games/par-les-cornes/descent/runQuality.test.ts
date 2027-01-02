import { expect, it } from 'vitest';
import { testTheme } from '../../../core/testing';
import { RunMeter, RunQuality } from './runQuality';

it('starts software drawing light, respects belle and retries after quick pictures', () => {
  const init = { view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: false };
  const meter = new RunMeter(init, true);
  meter.image = 'auto';
  meter.begin();
  expect([meter.level, meter.ratio, meter.spacing]).toEqual(['low', 0.375, 250]);
  for (let i = 0; i < 5; i++) meter.add(1500);
  expect(meter.atFloor).toBe(true);
  for (let i = 0; i < 91; i++) meter.add(33, 12);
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

it('tries the meter ratio only once per round after three seconds of quick pictures', () => {
  const quality = new RunQuality();
  const slow = () => { for (let i = 0; i < 5; i++) quality.add(300); };
  slow();
  for (let i = 0; i < 90; i++) expect(quality.add(33)).toBeUndefined();
  expect(quality.add(33)).toBe('resize');
  expect(quality.limited).toBe(false);
  slow();
  for (let i = 0; i < 100; i++) expect(quality.add(33)).toBeUndefined();
  expect(quality.limited).toBe(true);
});
