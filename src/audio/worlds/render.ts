/** Test helper: plays a world through the whole engine and measures what comes out, second after second. */
import { expect, vi } from 'vitest';
import { createEngine } from '../engine';
import { CEILING } from '../mixer';
import { createTestAudio, decibels, measure } from '../testing';
import { barsOf } from '../score';
import { chooseWorld } from '.';

export interface Levels {
  /** Decibels under full scale, over the whole time. */
  level: number;
  quietest: number;
  loudest: number;
  peak: number;
  beforeCeiling: number;
  busiest: number;
}

export async function renderWorld(id: string, tension: number, seconds: number): Promise<Levels> {
  vi.useFakeTimers();
  try {
    const { context, audio } = createTestAudio();
    const engine = createEngine(audio);
    const { mood, id: found } = chooseWorld({ mood: 'calm', world: id });
    expect(found).toBe(id);
    engine.setVolumes(1, 1);
    engine.setScene({ tension, paused: false });
    engine.open({ mood, world: id });
    await vi.advanceTimersByTimeAsync(3000); // the samples are made
    const powers: number[] = [];
    let peak = 0;
    for (let second = 0; second < seconds; second++) {
      let power = 0;
      for (let part = 0; part < 20; part++) {
        for (const side of context.run(0.05)) {
          const { peak: high, level } = measure(side);
          peak = Math.max(peak, high);
          power += 10 ** (level / 10) / 40;
        }
        vi.advanceTimersByTime(50);
      }
      powers.push(power);
    }
    const { beforeCeiling, busiest } = context;
    const toLevel = (power: number) => decibels(Math.sqrt(power));
    engine.silence();
    expect(engine.voices).toBe(0);
    context.run(0.05);
    expect(context.sources.size).toBe(0);
    return {
      level: toLevel(powers.reduce((sum, power) => sum + power, 0) / seconds),
      quietest: toLevel(Math.min(...powers)), loudest: toLevel(Math.max(...powers)), peak, beforeCeiling, busiest,
    };
  } finally {
    vi.useRealTimers();
  }
}

/** One world, calm then tense, with both volumes at their highest. */
export async function checkLevels(id: string) {
  const world = chooseWorld({ mood: 'calm', world: id });
  const bars = [world.opening, ...world.form].reduce((sum, { section }) => sum + barsOf(world.sections[section]), 0);
  // Tense, every section is played once: that is where it could be too loud, or leave a hole.
  const whole = Math.ceil((bars * world.beats * 60) / (world.tempo * (1 + (world.rush ?? 0))));
  const results = [await renderWorld(id, 0, 25), await renderWorld(id, 1, whole)];
  for (const levels of results) {
    const said = `${id}: ${JSON.stringify(levels)}`;
    // Every world has about the same loudness, and none has a hole or a burst.
    expect(levels.level, said).toBeGreaterThan(-26);
    expect(levels.level, said).toBeLessThan(-19);
    expect(levels.quietest, said).toBeGreaterThan(-40);
    expect(levels.loudest - levels.level, said).toBeLessThan(6);
    expect(levels.peak, said).toBeLessThanOrEqual(CEILING);
    // Above 1, the ceiling would cut the waves instead of rounding them.
    expect(levels.beforeCeiling, said).toBeLessThan(1);
    expect(levels.busiest, said).toBeLessThanOrEqual(24);
  }
  expect(results[1].level).toBeGreaterThan(results[0].level - 0.5);
  return results;
}
