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
import type { RecordedId } from './recorded-ids';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { CEILING, createTestAudio, measure, type TestContext } from '@sentropic/sound/testing';
import { createEngine } from './door';
import { createRecorded } from './recorded';
import { RECORDED_LOOPS } from './recorded-loops';
import { LEVELS } from '../shell/sound/sound';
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
      // The test context plays one channel. Fold the uncompressed master for the loudness comparison.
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

it.runIf(masters)('keeps peak-aligned recordings and a full-force pinball effects burst below the ceiling', async () => {
  vi.useFakeTimers();
  try {
    let effects = 0;
    // Play the story-step sequence with flippers, a simultaneous table-specific sound,
    // followed by a rapid run of full-strength impacts. Sweep the possible impact sounds.
    for (const hit of ['pickup', 'error', 'dive', 'splash', 'whistle', 'bell', 'gust',
      'spring', 'crank', 'brass', 'glass', 'rubber', 'wood'] as const) {
      const { context, audio } = createTestAudio();
      const engine = createEngine(audio, scoreOf);
      engine.setVolumes(0, LEVELS.effects);
      engine.hold('rolling', 1);
      await vi.advanceTimersByTimeAsync(3000);
      for (let frame = 0; frame < 20; frame++) {
        engine.hold('rolling', frame < 10 ? 1 : 0, 1.4);
        engine.hold('rail', frame < 10 ? 0 : 1, 1.4);
        if (frame % 2 === 0) {
          engine.effect('flip');
          engine.effect('flip');
        }
        if (frame === 0) {
          engine.effect('step');
          engine.effect('bell', 0.12);
          engine.effect('bell', 0.24);
          engine.effect(hit);
        } else {
          engine.effect(hit);
        }
        effects = Math.max(effects, ...context.run(0.025).map((channel) => measure(channel).peak));
      }
      effects = Math.max(effects, ...context.run(2).map((channel) => measure(channel).peak));
    }

    let music = 0;
    for (const entry of Object.values(RECORDED_LOOPS)) {
      const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', `public/${entry.file}`, '-f', 'f32le', 'pipe:1'],
        { maxBuffer: 16 * 1024 * 1024 });
      const decoded = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
      // Render both channels independently because the test context's buffers are mono.
      for (const channel of [0, 1]) {
        const { context: own, audio: device } = createTestAudio();
        const buffer = device.createBuffer(1, entry.samples, entry.rate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = decoded[2 * i + channel];
        const player = createRecorded(device);
        player.setVolume(LEVELS.music);
        player.open({ buffer, loopStart: entry.loopStart / entry.rate, loopEnd: entry.loopEnd / entry.rate, gain: entry.gain });
        player.play();
        const duration = (entry.loopEnd - entry.loopStart) / entry.rate;
        for (let elapsed = 0; elapsed < duration + 1; elapsed++) {
          music = Math.max(music, measure(own.run(1)[0]).peak);
        }
        player.dispose();
      }
    }
    console.log(`Pinball peaks: music ${music.toFixed(4)}, effects ${effects.toFixed(4)}, worst-phase sum ${(music + effects).toFixed(4)} (ceiling ${CEILING})`);
    expect(music + effects).toBeLessThan(CEILING);
  } finally {
    vi.useRealTimers();
  }
}, 120_000);
