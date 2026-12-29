/** Test helper: plays a world through the whole engine and measures what comes out, second after second. */
import { expect, vi } from 'vitest';
import { barsOf } from '@sentropic/sound/score';
import { CEILING, createTestAudio, decibels, measure } from '@sentropic/sound/testing';
import { createEngine } from '../door';
import type { WorldId } from '.';
import { scoreOf, WORLDS } from './testing';

export interface Levels {
  /** Decibels under full scale, over the whole time. */
  level: number;
  quietest: number;
  loudest: number;
  peak: number;
  beforeCeiling: number;
  busiest: number;
}

export async function renderWorld(id: WorldId, tension: number, seconds: number): Promise<Levels> {
  vi.useFakeTimers();
  try {
    const { context, audio } = createTestAudio();
    const engine = createEngine(audio, scoreOf);
    engine.setVolumes(1, 1);
    engine.open(id);
    engine.setTension(tension);
    engine.play();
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
    engine.pause(true);
    context.run(0.05);
    expect(engine.voices).toBe(0);
    expect(context.sources.size).toBe(0);
    return {
      level: toLevel(powers.reduce((sum, power) => sum + power, 0) / seconds),
      quietest: toLevel(Math.min(...powers)), loudest: toLevel(Math.max(...powers)), peak, beforeCeiling, busiest,
    };
  } finally {
    vi.useRealTimers();
  }
}

/** What the loudspeakers would receive, with the tension that the game gives at each moment, then the end of a round won. */
export async function record(id: WorldId, seconds: number, tensionAt: (second: number) => number, end = Infinity): Promise<[Float32Array, Float32Array]> {
  vi.useFakeTimers();
  try {
    const { context, audio } = createTestAudio();
    const engine = createEngine(audio, scoreOf);
    engine.setVolumes(1, 1);
    context.run(0.5, true); // the volumes are there
    engine.open(id);
    await vi.advanceTimersByTimeAsync(6000);
    engine.setTension(tensionAt(0));
    engine.play();
    const parts: Float32Array[][] = [];
    for (let i = 0; i < seconds * 20; i++) {
      engine.setTension(tensionAt(i / 20));
      if (i === Math.round(end * 20)) engine.end('won');
      parts.push(context.run(0.05));
      vi.advanceTimersByTime(50);
    }
    const side = (index: number) => {
      const out = new Float32Array(parts.reduce((sum, part) => sum + part[index].length, 0));
      let at = 0;
      for (const part of parts) {
        out.set(part[index], at);
        at += part[index].length;
      }
      return out;
    };
    return [side(0), side(1)];
  } finally {
    vi.useRealTimers();
  }
}

/** One world, calm then tense, with both volumes at their highest. */
export async function checkLevels(id: WorldId) {
  const world = WORLDS[id];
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
