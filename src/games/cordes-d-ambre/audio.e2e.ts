import { expect, test, type Page } from '@playwright/test';
import { CEILING } from '@sentropic/sound/testing';
import { build, type Rolldown } from 'vite';
import type { createPitchedEffects as createEffects } from '../../audio/pitched';
import type { PitchedEffect } from '../../core/contract';
import { LEVELS } from '../../note-highway/rules';
import { tunes } from '../../note-highway/scores';
import { FIFTH_END_HOLD, fretChart } from './guitar';

export async function expectGuitarAudio(page: Page) {
  await test.step('renders both sample banks and checks guitar levels, vibrato and hold tails', () => renderGuitar(page));
}

async function renderGuitar(page: Page) {
  const result = await build({
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry: 'src/audio/pitched.ts', formats: ['iife'], name: 'guitarAudio' },
    },
  }) as Rolldown.RolldownOutput | Rolldown.RolldownOutput[];
  const bundle = Array.isArray(result) ? result[0] : result;
  const script = bundle.output.find((file) => file.type === 'chunk')!.code;
  const url = new URL('__guitar-audio.js', page.url()).href;
  await page.route(url, (route) => route.fulfill({ contentType: 'text/javascript', body: script }));
  await page.addScriptTag({ url });

  const level = LEVELS[0];
  const holds = (['largo', 'fifth'] as const).map((piece) => {
    const { tones, bpm } = tunes[piece];
    const i = tones.findIndex(({ beats }) => beats >= 2);
    return { piece, pitch: fretChart(tones)[i].pitch, until: tones[i].beats * 60 / (bpm * level.speed) * 0.76 + level.early };
  });
  const closingPitch = fretChart(tunes.fifth.tones).at(-1)!.pitch;
  for (const tier of ['light', 'rich'] as const) {
    const sound = await page.evaluate(async ({ tier, holds, closingPitch }) => {
      const { createPitchedEffects } = (window as unknown as {
        guitarAudio: { createPitchedEffects: typeof createEffects };
      }).guitarAudio;
      Object.defineProperties(navigator, {
        hardwareConcurrency: { configurable: true, value: tier === 'rich' ? 8 : 4 },
        deviceMemory: { configurable: true, value: 8 },
        connection: { configurable: true, value: { type: 'wifi', effectiveType: '4g', saveData: false } },
      });
      const rate = 44_100;
      const render = async (effect: PitchedEffect, pitch = 56, hold = 0, vibrato = true) => {
        const context = new OfflineAudioContext(1, Math.ceil((hold ? hold + 0.4 : 1) * rate), rate);
        const decoded = new Set<AudioBuffer>();
        const decode = context.decodeAudioData.bind(context);
        context.decodeAudioData = async (bytes) => {
          const buffer = await decode(bytes);
          decoded.add(buffer);
          return buffer;
        };
        const createSource = context.createBufferSource.bind(context);
        let struck: AudioBufferSourceNode | undefined;
        context.createBufferSource = () => {
          const source = (struck = createSource());
          if (!vibrato) source.detune.setValueCurveAtTime = () => source.detune;
          return source;
        };
        const effects = createPitchedEffects(context, (output) => {
          output.connect(context.destination);
          return () => { try { output.disconnect(context.destination); } catch { /* already disconnected */ } };
        });
        await effects.prepare(effect);
        const release = effects.strike(effect, pitch, 0, hold > 0);
        const released = hold ? context.suspend(hold).then(() => {
          release?.();
          return context.resume();
        }) : undefined;
        const buffer = await context.startRendering();
        await released;
        return { usedSample: !!struck?.buffer && decoded.has(struck.buffer), frames: buffer.getChannelData(0) };
      };
      const measure = (frames: Float32Array) => {
        let peak = 0;
        let power = 0;
        let jump = 0;
        let previous = frames[0];
        for (const frame of frames) {
          peak = Math.max(peak, Math.abs(frame));
          power += frame ** 2;
          jump = Math.max(jump, Math.abs(frame - previous));
          previous = frame;
        }
        return { peak, rms: 10 * Math.log10(power / frames.length), jump };
      };
      const [electric, dryPitch, acoustic, piano] = await Promise.all([
        render('electric-guitar-note'), render('electric-guitar-note', 56, 0, false), render('guitar-note'), render('piano-note'),
      ]);
      let difference = 0;
      for (const [i, frame] of electric.frames.entries()) difference = Math.max(difference, Math.abs(frame - dryPitch.frames[i]));
      const tails = await Promise.all(holds.map(async ({ piece, pitch, until }) => {
        const { frames } = await render('guitar-note', pitch, until);
        return {
          piece,
          end: measure(frames.subarray((until - 0.10) * rate, until * rate)),
          sustain: measure(frames.subarray(0.35 * rate, until * rate)),
          stopped: measure(frames.subarray((until + 0.30) * rate)).peak,
        };
      }));
      const path = tier === 'light' ? 'light/49.mp3' : 'rich/50.flac';
      const response = await fetch(new URL(`instrument-samples/geoffs-guitar-di/${path}`, document.baseURI));
      const decoder = new OfflineAudioContext(1, rate, rate);
      const closing = await decoder.decodeAudioData(await response.arrayBuffer());
      const closingLength = closing.duration / 2 ** ((closingPitch - (tier === 'light' ? 49 : 50) + 0.21) / 12);
      return {
        usedSamples: [electric, dryPitch, acoustic, piano].every(({ usedSample }) => usedSample),
        electric: measure(electric.frames), acoustic: measure(acoustic.frames), piano: measure(piano.frames),
        difference, tails, closingLength,
      };
    }, { tier, holds, closingPitch });
    const rms = [sound.electric, sound.acoustic, sound.piano].map(({ rms }) => rms.toFixed(1)).join(', ');
    const peak = (20 * Math.log10(sound.electric.peak)).toFixed(1);
    const tails = sound.tails.map(({ piece, end }) => `${piece} ${end.rms.toFixed(1)}`).join(', ');
    console.log(`${tier} electric, acoustic, piano RMS ${rms} dBFS. Electric peak ${peak} dBFS. Hold tails ${tails} dBFS RMS.`);
    expect(sound.usedSamples).toBe(true);
    expect(sound.electric.peak).toBeGreaterThan(0.01);
    expect(sound.electric.peak).toBeLessThan(CEILING);
    expect(Math.abs(sound.electric.rms - sound.acoustic.rms)).toBeLessThanOrEqual(3);
    expect(sound.difference).toBeGreaterThan(0.001);
    expect(sound.closingLength).toBeGreaterThan(FIFTH_END_HOLD + level.early);
    for (const { piece, end, sustain, stopped } of sound.tails) {
      expect(end.rms, `${tier} ${piece} end of hold`).toBeGreaterThan(-50);
      expect(sustain.jump, `${tier} ${piece} largest step during sustain`).toBeLessThan(sustain.peak * 0.25);
      expect(stopped, `${tier} ${piece} after release`).toBeLessThan(0.0001);
    }
  }
}
