import { afterEach, describe, expect, it, vi } from 'vitest';
import { costOf, pixelRatioFor, QUALITIES, QUALITY_KEY, QualityMeter, WorkClock } from './quality';

const DAY = 24 * 3600 * 1000;

function device(kept?: unknown) {
  const values = new Map<string, string>(kept === undefined ? [] : [[QUALITY_KEY, typeof kept === 'string' ? kept : JSON.stringify(kept)]]);
  const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
  let now = 1e12;
  return {
    store,
    /** A new round. */
    open() {
      const meter = new QualityMeter(store, () => now);
      meter.begin();
      return meter;
    },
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
  expect(phone.kept()?.level).toBe('medium');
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

it('stays where it is after a round that was not fluid, or too short to tell', () => {
  const phone = device(kept07('low'));
  const slow = phone.open();
  run(slow, 1000, 18.5);
  slow.end();
  expect(phone.open().level).toBe('low');
  const short = device(kept07('low'));
  const meter = short.open();
  run(meter, 100, 16);
  meter.end();
  expect(short.open().level).toBe('low');
});

type Level = QualityMeter['level'];
/** What 0.6.0 to 0.9.0 stored. */
const kept07 = (level: Level, last: number | null = null, since = 1e12) => ({ level, since, last });

describe('rounds one after the other', () => {
  const FRAMES = 1800;
  /** Milliseconds of a frame at each level. */
  type Speed = Readonly<Record<Level, number>>;
  const all = (each: number): Speed => ({ plain: each, low: each, medium: each, high: each });
  const FREE = all(16.7);
  /** A card with lights is out of reach, the plain colours are not. */
  const SLOW_PHONE: Speed = { plain: 16.7, low: 16.7, medium: 28, high: 45 };

  /**
   * Plays a round of `frames`, then waits a minute. Returns the level at its start and at its end, how many times it went down, and the
   * seconds that the player spent at a level that did not last.
   */
  function round(phone: ReturnType<typeof device>, speed: Speed | ((frame: number) => Speed), frames = FRAMES, work?: number) {
    const meter = phone.open();
    const start = meter.level;
    let [falls, time, lost] = [0, 0, 0];
    for (let i = 0; i < frames; i++) {
      const before = meter.level;
      const each = (typeof speed === 'function' ? speed(i) : speed)[before];
      time += each;
      if (meter.add(each, work)) {
        falls++;
        lost = time / 1000;
      }
      expect(levels.indexOf(meter.level), 'never up during a round').toBeLessThanOrEqual(levels.indexOf(before));
    }
    meter.end();
    phone.wait(60_000);
    return { start, end: meter.level, falls, lost };
  }
  const levels: readonly Level[] = ['plain', 'low', 'medium', 'high'];
  const rounds = (phone: ReturnType<typeof device>, speed: Speed, count: number, work?: number) =>
    Array.from({ length: count }, () => round(phone, speed, FRAMES, work));
  /** Numbers of the rounds that the player saw go down, from 1. */
  const disturbed = (played: readonly { falls: number }[]) => played.flatMap(({ falls }, i) => (falls > 0 ? [i + 1] : []));

  it('a busy computer comes straight back to its best level at the first round after a fluid one', () => {
    const computer = device();
    expect(round(computer, all(300))).toMatchObject({ start: 'high', end: 'plain' });
    expect(round(computer, all(60))).toMatchObject({ start: 'plain', end: 'plain' });
    expect(round(computer, FREE)).toMatchObject({ start: 'plain', end: 'plain', falls: 0 });
    for (let i = 0; i < 5; i++) expect(round(computer, FREE)).toMatchObject({ start: 'high', end: 'high', falls: 0 });
    expect(computer.kept()).toMatchObject({ level: 'high', falls: 0 });
  });

  it('a computer that gets free in the middle of a round is at its best level in the next one', () => {
    const computer = device();
    const busyThenFree = (frame: number) => (frame < 600 ? all(60) : FREE);
    expect(round(computer, busyThenFree)).toMatchObject({ start: 'high', end: 'plain' });
    expect(round(computer, FREE)).toMatchObject({ start: 'high', end: 'high', falls: 0 });
  });

  it('a phone that is slow at every level with lights but the last one is disturbed three times in twenty rounds', () => {
    const phone = device();
    const played = rounds(phone, SLOW_PHONE, 20);
    expect(disturbed(played)).toEqual([1, 2, 8]);
    expect(played.every(({ end }) => end === 'low')).toBe(true);
    // Two trials, of less than two seconds each.
    for (const i of [1, 7]) expect(played[i].lost).toBeLessThan(2);
    expect([played[1].start, played[7].start]).toEqual(['high', 'medium']);
    phone.wait(DAY);
    expect(disturbed(rounds(phone, SLOW_PHONE, 20))).toEqual([1]);
  });

  it('a phone that can do the second level finds it, and tries the first one once more only', () => {
    const phone = device();
    const played = rounds(phone, { ...SLOW_PHONE, medium: 16.7, high: 120 }, 20);
    expect(disturbed(played)).toEqual([1, 2, 9]);
    expect(played.map(({ end }) => end)).toEqual([...Array<Level>(7).fill('low'), ...Array<Level>(13).fill('medium')]);
  });

  it('a phone that gets hot after a minute of its best level does not go up and down at each round', () => {
    const phone = device();
    const hot = (from: number) => (frame: number) => (frame < from ? FREE : { ...FREE, high: 30 });
    const played = Array.from({ length: 20 }, () => round(phone, hot(3600), 5400));
    expect(disturbed(played)).toEqual([1, 2, 8]);
    expect(played.at(-1)).toMatchObject({ start: 'medium', end: 'medium' });
  });

  it('a phone that gets hot every other round neither', () => {
    const phone = device();
    const played = Array.from({ length: 20 }, (_, i) => round(phone, i % 2 ? FREE : { ...FREE, high: 30 }));
    expect(disturbed(played).length).toBeLessThanOrEqual(4);
  });

  it('a computer that draws without a graphics card keeps the plain colours', () => {
    const slow = device();
    expect(disturbed(rounds(slow, { plain: 40, low: 900, medium: 1500, high: 2000 }, 20))).toEqual([1]);
    expect(slow.open().level).toBe('plain');
    // Even when its plain colours are fluid.
    const quick = device();
    const played = rounds(quick, { plain: 15, low: 900, medium: 1500, high: 2000 }, 20);
    expect(disturbed(played)).toEqual([1, 2, 8]);
    expect(played.slice(8).every(({ start }) => start === 'plain')).toBe(true);
  });

  it('a trial of a level far too slow lasts two frames, or a second and a half', () => {
    for (const [each, frames] of [[4000, 2], [1000, 2], [300, 5], [150, 8]]) {
      const phone = device({ ...kept07('plain', 16.7) });
      const meter = phone.open();
      expect(meter.level).toBe('high');
      expect(untilLower(meter, times(50, each))?.frames).toBe(frames);
      expect(meter.level).toBe('plain');
    }
    for (const each of [22, 33.3, 60, 90]) {
      const meter = device({ ...kept07('low', 16.7) }).open();
      expect(untilLower(meter, times(500, each))!.seconds).toBeLessThanOrEqual(2);
      expect(meter.level).toBe('low');
    }
  });

  it('30 images per second: the third level stays, without a trial, until the phone shows 60 again', () => {
    const phone = device();
    const played = rounds(phone, all(33.3), 20);
    expect(disturbed(played)).toEqual([1]);
    expect(played.at(-1)).toMatchObject({ start: 'low', end: 'low' });
    expect(round(phone, FREE)).toMatchObject({ start: 'low', falls: 0 });
    expect(round(phone, FREE)).toMatchObject({ start: 'high', end: 'high', falls: 0 });
    // The work is light: only the battery is saved.
    const saving = device(kept07('low'));
    expect(rounds(saving, all(33.3), 3, 9).map(({ start }) => start)).toEqual(['low', 'high', 'high']);
  });

  it.each<[Level, number | null]>([['plain', 16.7], ['low', 16.7], ['medium', 16.7], ['plain', null], ['low', 30]])(
    'an entry %s of 0.6.0 to 0.9.0, with %s ms at the last round, is freed', (level, last) => {
      for (const since of [1e12, 1e12 - 40 * DAY]) {
        const phone = device(kept07(level, last, since));
        const played = rounds(phone, FREE, 3);
        expect(played.map(({ start }) => start)).toEqual(last === 16.7 ? ['high', 'high', 'high'] : [level, 'high', 'high']);
        expect(disturbed(played)).toEqual([]);
      }
    });

  it('an entry of 0.9.0 on a phone truly slow costs two trials, then a day of peace', () => {
    expect(disturbed(rounds(device(kept07('low', 16.7)), SLOW_PHONE, 20))).toEqual([1, 7]);
  });

  it('goes up one level at a time once the fall is old', () => {
    const phone = device();
    round(phone, all(300));
    phone.wait(DAY);
    expect(rounds(phone, FREE, 4).map(({ start }) => start)).toEqual(['plain', 'low', 'medium', 'high']);
  });

  it('a trial too short to tell is done again, and one that a closed page has cut is not', () => {
    const phone = device(kept07('low', 16.7));
    expect(round(phone, FREE, 60)).toMatchObject({ start: 'high' });
    expect(round(phone, FREE, 60)).toMatchObject({ start: 'high' });
    phone.open().add(3000); // never ended
    expect(phone.open().level).toBe('low');
    // The page is closed after two seconds of a trial that goes well.
    const good = device(kept07('low', 16.7));
    run(good.open(), 200, 16.7);
    expect(good.open().level).toBe('high');
  });

  it('a view opened again in the same round starts no higher than the last one', () => {
    const phone = device();
    const meter = phone.open();
    expect(untilLower(meter, times(3, 900))).not.toBeNull();
    expect(meter.level).toBe('plain');
    meter.end();
    const again = new QualityMeter(phone.store, () => 1e12, meter.level);
    expect(again.level).toBe('plain');
    expect(again.begin()).toBe(true);
    expect(again.level).toBe('high');
  });

  it('goes up between two rounds of the same view, also without a storage', () => {
    const meter = new QualityMeter(null, () => 1e12);
    meter.begin();
    expect(run(meter, 100, 30)).toBeGreaterThan(0);
    run(meter, 600, 16.7);
    expect(meter.level).not.toBe('high');
    expect(meter.begin()).toBe(true);
    expect(meter.level).toBe('high');
  });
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

it('reads and writes the record of today, by bare store and by memory', () => {
  const phone = device({ level: 'low', since: 1e12 - DAY, last: 32, best: 'high', falls: 2, wait: 0, held: 0 });
  expect(phone.open().level).toBe('low');
  const meter = new QualityMeter({ key: QUALITY_KEY, store: phone.store }, () => 1e12);
  expect(meter.level).toBe('low');
  meter.begin();
  run(meter, 200, 16.7);
  meter.end();
  expect(Object.keys(phone.kept()!).sort()).toEqual(['best', 'falls', 'held', 'last', 'level', 'since', 'wait']);
});

it('finds no store when the page refuses it', () => {
  vi.stubGlobal('localStorage', undefined);
  try {
    expect(new QualityMeter(undefined, () => 1e12).level).toBe('high');
  } finally {
    vi.unstubAllGlobals();
  }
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
