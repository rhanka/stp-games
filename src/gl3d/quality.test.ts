import { expect, it } from 'vitest';
import { pixelRatioFor, QUALITIES, QUALITY_KEY, QualityMeter } from './quality';

const DAY = 24 * 3600 * 1000;

function device(kept?: unknown) {
  const values = new Map<string, string>(kept === undefined ? [] : [[QUALITY_KEY, typeof kept === 'string' ? kept : JSON.stringify(kept)]]);
  const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
  let now = 1e12;
  return {
    store,
    open: () => new QualityMeter(store, () => now),
    wait: (milliseconds: number) => { now += milliseconds; },
    kept: () => JSON.parse(values.get(QUALITY_KEY) ?? 'null') as { level: string } | null,
  };
}
const run = (meter: QualityMeter, frames: number, milliseconds: number) =>
  Array.from({ length: frames }, () => meter.add(milliseconds)).filter(Boolean).length;

it('starts high and stays there on a fast device', () => {
  const meter = device().open();
  expect(meter.level).toBe('high');
  expect(run(meter, 2000, 16.7)).toBe(0);
  expect(meter.level).toBe('high');
});

it('goes down one level after a slow start, tries again, and keeps the level for the next round', () => {
  const phone = device();
  const meter = phone.open();
  expect(run(meter, 39, 19.5)).toBe(0);
  expect(meter.add(19.5)).toBe(true);
  expect(meter.level).toBe('medium');
  expect(run(meter, 1000, 16.7)).toBe(0);
  expect(phone.open().level).toBe('medium');
  expect(run(meter, 1000, 33)).toBe(1);
  expect(meter.level).toBe('low');
  expect(run(meter, 1000, 50)).toBe(0); // nothing lower
});

it('ignores the first frames and the pauses', () => {
  const meter = device().open();
  expect(run(meter, 10, 90)).toBe(0);
  for (let i = 0; i < 200; i++) expect(meter.add(i % 20 ? 16 : 5000)).toBe(false);
  expect(meter.level).toBe('high');
});

it('goes down later only after 45 slow frames in a row', () => {
  const meter = device().open();
  run(meter, 100, 16);
  for (let i = 0; i < 20; i++) {
    expect(run(meter, 44, 25)).toBe(0);
    meter.add(16);
  }
  expect(run(meter, 45, 25)).toBe(1);
});

it('goes up by one level a day at most, after a fast round, and never during one', () => {
  const phone = device({ level: 'low', since: 1e12, last: null });
  const first = phone.open();
  expect(run(first, 1000, 16)).toBe(0);
  expect(first.level).toBe('low');
  first.end();
  expect(phone.open().level).toBe('low');
  phone.wait(DAY);
  const second = phone.open();
  expect(second.level).toBe('medium');
  run(second, 1000, 16);
  second.end();
  expect(phone.open().level).toBe('medium');
  phone.wait(DAY);
  expect(phone.open().level).toBe('high');
});

it('stays where it is after a round that was not fast, or too short to tell', () => {
  const phone = device({ level: 'low', since: 0, last: null });
  const slow = phone.open();
  run(slow, 1000, 18.5);
  slow.end();
  expect(phone.open().level).toBe('low');
  const short = device({ level: 'low', since: 0, last: null });
  const meter = short.open();
  run(meter, 100, 16);
  meter.end();
  expect(short.open().level).toBe('low');
});

it.each(['{', '[]', '{"level":"best","since":1}', '{"level":"low"}'])('starts high from an unreadable record: %s', (kept) => {
  expect(device(kept).open().level).toBe('high');
});

it('works without a storage', () => {
  const refuse = () => { throw new Error('refused'); };
  const meter = new QualityMeter({ getItem: refuse, setItem: refuse });
  expect(run(meter, 40, 30)).toBe(1);
  meter.end();
  expect(new QualityMeter(null).level).toBe('high');
});

it('limits the pixels of the canvas, but never below a plain screen', () => {
  expect(pixelRatioFor(QUALITIES.high, 300, 400, 3)).toBe(2);
  expect(pixelRatioFor(QUALITIES.high, 412, 915, 3)).toBeCloseTo(1.708, 3);
  expect(pixelRatioFor(QUALITIES.medium, 412, 915, 3)).toBe(1.5);
  expect(pixelRatioFor(QUALITIES.low, 412, 915, 3)).toBe(1.25);
  expect(pixelRatioFor(QUALITIES.high, 1920, 1080, 2)).toBe(1);
  expect(pixelRatioFor(QUALITIES.low, 1920, 1080, 0.8)).toBe(0.8);
});
