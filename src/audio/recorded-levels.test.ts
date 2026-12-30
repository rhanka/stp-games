/**
 * The level of the recorded pieces against the worlds, measured with the package's test context — the same
 * instrument that checks the worlds (src/audio/worlds/render.ts), and the same meter on both sides: the power
 * of the mono fold of what the loudspeakers would receive. Run by hand, with the masters of the compose
 * pipeline, which are not in the repository:
 *
 *   AUDIO_MASTERS=.h2a/music-scratch/compose/flipper/opus npx vitest run src/audio/recorded-levels
 *
 * Without AUDIO_MASTERS the test is skipped. It prints, for each piece, the gain that brings it to the level
 * of the fanfare through the engine; that number goes into GAINS in scripts/music/loops.mjs, which writes it
 * into src/audio/recorded-loops.ts. The masters come out of the compose pipeline at the same loudness, so one
 * number serves all five; each is still measured. The test context follows the Web Audio specification with a
 * simpler detector, so its levels are close to those of a browser, not equal: no ear, no browser here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { createTestAudio, type TestContext } from '@sentropic/sound/testing';
import { createEngine } from './door';
import { createRecorded } from './recorded';
import { RECORDED_LOOPS, type RecordedId } from './recorded-loops';
import { scoreOf } from './worlds/testing';

const masters = process.env.AUDIO_MASTERS;
const SECONDS = 20;

/** The samples of a wav master (16-bit stereo), from its data chunk, as interleaved floats. */
function wav(file: string) {
  const data = readFileSync(file);
  let at = 12;
  while (at + 8 <= data.length) {
    const name = data.toString('latin1', at, at + 4);
    const size = data.readUInt32LE(at + 4);
    if (name === 'data') {
      const out = new Float32Array(size / 2);
      for (let i = 0; i < out.length; i++) out[i] = data.readInt16LE(at + 8 + i * 2) / 32768;
      return out;
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`no data chunk in ${file}`);
}

/** The level of what the loudspeakers would receive over the next seconds, in dB, as the mono fold power.
 *  The clock of the test context and the timers of the page advance together: the player of the engine
 *  writes its notes on a timer, as in engine.test.ts. */
async function levelOf(context: TestContext, seconds: number) {
  let power = 0;
  const parts = Math.round(seconds / 0.05);
  for (let i = 0; i < parts; i++) {
    const [left, right] = context.run(0.05);
    for (let i = 0; i < left.length; i++) {
      const fold = (left[i] + right[i]) / 2;
      power += fold * fold;
    }
    await vi.advanceTimersByTimeAsync(50);
  }
  return 10 * Math.log10(power / (parts * 0.05 * context.sampleRate) + 1e-15);
}

it.runIf(masters)('brings each recorded piece to the level of the fanfare', async () => {
  vi.useFakeTimers();
  try {
    // The fanfare through the engine, at the volumes of a round, as render.ts measures the worlds.
    const { context, audio } = createTestAudio();
    const engine = createEngine(audio, scoreOf);
    engine.setVolumes(1, 1);
    engine.open('fanfare');
    await vi.advanceTimersByTimeAsync(3000); // the samples of the piece are made
    engine.play();
    context.run(0.5); // the volumes are settled
    const world = await levelOf(context, SECONDS);
    console.log(`fanfare through the engine: ${world.toFixed(2)} dB`);

    const gaps: [string, number, number][] = [];
    for (const id of Object.keys(RECORDED_LOOPS) as RecordedId[]) {
      const one = RECORDED_LOOPS[id];
      const { context: own, audio: device } = createTestAudio();
      const samples = wav(join(masters!, one.master));
      // The decoded file is the master plus the encoder's lead-in and tail padding; the buffer is given at
      // the length the data file measures, filled with the master, so that the length guard of recorded.ts
      // passes. The fold of the master goes in, as the test context plays one channel.
      const buffer = device.createBuffer(1, one.samples, one.rate);
      const fold = buffer.getChannelData(0);
      for (let i = 0; i < samples.length / 2 && i + one.loopStart < fold.length; i++) fold[i + one.loopStart] = (samples[2 * i] + samples[2 * i + 1]) / 2;
      const recorded = createRecorded(device);
      recorded.open({ buffer: buffer as unknown as AudioBuffer, loopStart: one.loopStart / one.rate, loopEnd: one.loopEnd / one.rate, gain: one.gain });
      await vi.advanceTimersByTimeAsync(0);
      recorded.setVolume(1);
      recorded.play();
      own.run(0.5);
      const piece = await levelOf(own, SECONDS);
      const suggested = one.gain * 10 ** ((world - piece) / 20);
      console.log(`${id}: piece ${piece.toFixed(2)} dB at gain ${one.gain}, world ${world.toFixed(2)} dB, suggested gain ${suggested.toFixed(4)}`);
      gaps.push([id, world - piece, suggested]);
    }
    for (const [id, gap, suggested] of gaps) {
      expect(Math.abs(gap), `${id} (suggested gain ${suggested.toFixed(4)})`).toBeLessThanOrEqual(1.5);
    }
  } finally {
    vi.useRealTimers();
  }
}, 120_000);
