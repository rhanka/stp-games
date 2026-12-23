import { afterEach, describe, expect, it, vi } from 'vitest';
import { costOf, pixelRatioFor, QUALITIES, QUALITY_KEY, QualityMeter, WorkClock } from './quality';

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
  expect(run(meter, 1000, 33)).toBe(0); // 30 images per second are worth the lights
  expect(run(meter, 1000, 50)).toBe(1);
  expect(meter.level).toBe('plain');
  expect(run(meter, 1000, 50)).toBe(0); // nothing lower
  expect(run(meter, 1000, 500)).toBe(0);
});

/** Plays frames of these milliseconds. Returns those that were shown and the time they took until the level went down, or null when it did not. */
const untilLower = (meter: QualityMeter, frames: readonly number[], work?: number) => {
  let time = 0;
  for (const [i, milliseconds] of frames.entries()) {
    time += milliseconds;
    if (meter.add(milliseconds, work)) return { frames: i + 1, seconds: time / 1000 };
  }
  return null;
};
const times = (count: number, milliseconds: number) => Array.from({ length: count }, () => milliseconds);

describe('a device far too slow, such as a computer that draws without a graphics card', () => {
  it.each([
    { each: 4000, frames: 2, seconds: 8 },
    { each: 2000, frames: 2, seconds: 4 },
    { each: 1000, frames: 3, seconds: 3 },
    { each: 300, frames: 6, seconds: 1.8 },
  ])('has the plain colours after $frames frames of $each ms, and keeps them once they are slow too', ({ each, frames, seconds }) => {
    const computer = device();
    const meter = computer.open();
    expect(untilLower(meter, times(50, each))).toEqual({ frames, seconds });
    expect(meter.level).toBe('plain');
    expect(run(meter, 29, 200)).toBe(0);
    expect(computer.open().level).toBe('high');
    expect(run(meter, 1, 200)).toBe(0);
    meter.end();
    computer.wait(DAY);
    expect(computer.open().level).toBe('plain');
  });

  it('goes down by two levels when its frames are only long, and keeps that one: no start has so many', () => {
    const phone = device();
    const meter = phone.open();
    expect(untilLower(meter, times(50, 120))).toEqual({ frames: 14, seconds: 1.68 });
    expect(meter.level).toBe('low');
    expect(phone.open().level).toBe('low');
  });

  it('keeps a third level that shows 30 images per second', () => {
    const phone = device();
    const meter = phone.open();
    expect(untilLower(meter, times(9, 240))).toEqual({ frames: 8, seconds: 1.92 });
    expect(run(meter, 1000, 33.3)).toBe(0);
    expect(phone.open().level).toBe('low');
  });
});

describe('a good device', () => {
  /** The rest of its round, then its next one a minute later. */
  const next = (phone: ReturnType<typeof device>, meter: QualityMeter) => {
    expect(run(meter, 1000, 16.7)).toBe(0);
    meter.end();
    phone.wait(60_000);
    return phone.open().level;
  };

  it.each([
    { long: 2, each: 900, lowered: null },
    { long: 3, each: 300, lowered: null },
    { long: 5, each: 300, lowered: null },
    { long: 3, each: 900, lowered: { frames: 3, seconds: 2.7 } },
    { long: 5, each: 900, lowered: { frames: 3, seconds: 2.7 } },
  ])('that starts with $long frames of $each ms is at its best level in the next round', ({ long, each, lowered }) => {
    const phone = device();
    const meter = phone.open();
    expect(untilLower(meter, times(long, each))).toEqual(lowered);
    expect(meter.level).toBe(lowered ? 'plain' : 'high');
    expect(next(phone, meter)).toBe('high');
  });

  it.each([{ work: 16, name: 'with' }, { work: undefined, name: 'without' }])('comes back from hidden pages at the same level, $name a measure of the work', ({ work }) => {
    const phone = device();
    const meter = phone.open();
    for (let i = 0; i < 20; i++) {
      expect(run(meter, 50, 16.7)).toBe(0);
      expect(meter.add(60_000, work)).toBe(false);
      expect(meter.add(900)).toBe(false); // the first frame after it
    }
    expect(meter.level).toBe('high');
    expect(next(phone, meter)).toBe('high');
  });

  it('comes back many times in a row: its work was short', () => {
    const meter = device().open();
    for (let i = 0; i < 20; i++) expect(meter.add(3000, 16)).toBe(false);
    expect(untilLower(meter, times(5, 3000), 2500)).toEqual({ frames: 2, seconds: 6 });
  });

  it('may stumble in the middle of a round', () => {
    const phone = device();
    const meter = phone.open();
    run(meter, 300, 16.7);
    expect(untilLower(meter, [1200, 1200])).toBeNull();
    for (let i = 0; i < 300; i++) expect(meter.add(i % 10 < 2 ? 110 : 12)).toBe(false);
    expect(meter.level).toBe('high');
    expect(untilLower(meter, times(4, 800))).toEqual({ frames: 3, seconds: 2.4 });
    expect(next(phone, meter)).toBe('high');
  });

  it('that shows 30 images per second ends at the third level, one after the other, and starts there', () => {
    const phone = device();
    const meter = phone.open();
    expect(untilLower(meter, times(100, 33.3))?.frames).toBe(40);
    expect(untilLower(meter, times(100, 33.3))?.frames).toBe(40);
    expect(run(meter, 1000, 33.3)).toBe(0);
    meter.end();
    expect(phone.open().level).toBe('low');
  });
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

describe('a device that holds its frames at 30 per second', () => {
  const held = (meter: QualityMeter, work: number | undefined, frames = 2000) =>
    Array.from({ length: frames }, () => meter.add(33.3, work)).filter(Boolean).length;

  it('stays high when the work of a frame is light, and is a fast one for the next round', () => {
    const phone = device();
    const meter = phone.open();
    expect(held(meter, 9)).toBe(0);
    expect(meter.level).toBe('high');
    meter.end();
    expect(phone.kept()).toMatchObject({ level: 'high', last: 9 });
  });

  it('goes down when the work is heavy, or unknown', () => {
    for (const work of [25, 33.3, undefined]) {
      const meter = device().open();
      expect(held(meter, work, 40)).toBe(1);
      expect(meter.level).toBe('medium');
    }
  });

  it('starts to save its battery in the middle of a round without a loss, and gets slow later', () => {
    const meter = device().open();
    expect(run(meter, 300, 16.7)).toBe(0);
    expect(held(meter, 10, 300)).toBe(0);
    expect(held(meter, 28, 45)).toBe(1);
  });

  it('counts the longer of the two when the work says nothing', () => {
    expect([costOf(33, 8), costOf(33, 20), costOf(33, undefined), costOf(16, 30)]).toEqual([8, 33, 33, 16]);
  });
});

describe('the work of a frame', () => {
  afterEach(() => void vi.useRealTimers());

  /** A graphics card that ends its work `cost` milliseconds after it got it. */
  const card = (cost: number) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const fences = new Set<{ end: number }>();
    const gl = {
      SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_FLUSH_COMMANDS_BIT: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4,
      fenceSync() {
        const fence = { end: performance.now() + cost };
        fences.add(fence);
        return fence;
      },
      clientWaitSync: (fence: { end: number }) => (performance.now() >= fence.end ? 3 : 2),
      deleteSync: (fence: { end: number }) => void fences.delete(fence),
    };
    const clock = new WorkClock(gl as unknown as WebGL2RenderingContext);
    /** One frame whose page needs 2 ms, then the wait for the next one. Returns what the next one reads. */
    const frame = (interval: number) => {
      clock.begin(performance.now());
      vi.advanceTimersByTime(2);
      clock.end(interval);
      vi.advanceTimersByTime((interval || 33) - 2);
      return clock.last;
    };
    return { clock, fences, frame };
  };

  it('is that of the page and of the card, not the time until the next frame', () => {
    const { fences, frame } = card(6);
    const work = frame(33)!;
    expect(work).toBeGreaterThanOrEqual(8);
    expect(work).toBeLessThanOrEqual(11); // it is looked at every 3 ms
    expect(fences.size).toBe(0);
  });

  it('is known from the first frame after a still picture', () => {
    expect(card(6).frame(0)).toBeLessThanOrEqual(11);
  });

  it('is unknown when the card is still at work at the next frame', () => {
    const { clock, fences, frame } = card(60);
    expect(frame(33)).toBeUndefined();
    clock.begin(performance.now());
    expect(fences.size).toBe(0);
  });

  it('is not watched while the frames come fast, and leaves nothing behind', () => {
    const { clock, fences, frame } = card(60);
    expect(frame(16)).toBeUndefined();
    expect(fences.size).toBe(0);
    clock.begin(performance.now());
    clock.end(33);
    expect(fences.size).toBe(1);
    clock.forget();
    expect(fences.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
