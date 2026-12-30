// Apache-2.0 for the code. CC BY-NC 4.0 for the sound-defining data. See SPLIT.md.
import { INSTRUMENTS } from '@sentropic/sound/instruments';
import { frequencyOf } from '@sentropic/sound/notes';
import { RATE } from '@sentropic/sound/synthesis';
import type { PitchedEffect } from '../core/contract';
import { connectGuitarAmp, guitarVibrato } from './guitar-amp';
import type { createSampleBank } from './pitched-samples';

const VOICES = {
  'piano-note': {
    wave: INSTRUMENTS.piano, pitch: 64, fallbackLevel: 0.27, level: 0.43, release: 0.24,
  },
  'guitar-note': {
    wave: INSTRUMENTS.pluck, pitch: 55, fallbackLevel: 0.26, level: 0.41, release: 0.17,
  },
  'electric-guitar-note': {
    wave: INSTRUMENTS.pluck, pitch: 55, fallbackLevel: 0.45, level: 0.6, release: 0.15,
  },
} as const;
const FADE = 0.035;
const POLYPHONY = 8;
const SUSTAIN_DECAY = 1.2;

function pluckLoop(context: BaseAudioContext, sample: AudioBuffer, root: number) {
  const { sampleRate: rate, duration } = sample;
  const start = Math.floor(Math.min(0.26, duration * 0.35) * rate);
  const fade = Math.floor(Math.min(0.065, duration * 0.1) * rate);
  const splice = Math.floor(Math.min(0.52, duration * 0.75) * rate);
  const period = Math.ceil(rate / frequencyOf(root));
  if (splice - period <= start + fade || splice + period + fade >= sample.length) return;

  // Match the waveform phase before crossfading so the overlap keeps the string's tone.
  const data = sample.getChannelData(0);
  let best = -Infinity;
  let join = splice;
  for (let offset = splice - period; offset <= splice + period; offset++) {
    let dot = 0;
    let power = 0;
    for (let i = 0; i < fade; i += 4) {
      dot += data[start + i] * data[offset + i];
      power += data[offset + i] ** 2;
    }
    const match = power > 0 ? dot / Math.sqrt(power) : 0;
    if (match > best) {
      best = match;
      join = offset;
    }
  }
  const buffer = context.createBuffer(sample.numberOfChannels, join + fade, rate);
  for (let channel = 0; channel < sample.numberOfChannels; channel++) {
    const from = sample.getChannelData(channel);
    const to = buffer.getChannelData(channel);
    to.set(from.subarray(0, join));
    for (let i = 0; i < fade; i++) {
      const blend = 0.5 - 0.5 * Math.cos(Math.PI * i / fade);
      to[join + i] = from[join + i] * (1 - blend) + from[start + i] * blend;
    }
  }
  return { buffer, start: (start + fade) / rate };
}

function createRoom(context: BaseAudioContext) {
  const reflections = context.createBuffer(2, Math.ceil(context.sampleRate * 0.11), context.sampleRate);
  const taps = [[0.013, 0.32], [0.027, 0.23], [0.043, 0.14], [0.061, 0.09], [0.087, 0.05]];
  for (let channel = 0; channel < 2; channel++) {
    const response = reflections.getChannelData(channel);
    for (const [i, [time, level]] of taps.entries()) {
      response[Math.round((time + channel * (i % 2 ? -0.006 : 0.007)) * context.sampleRate)] = level;
    }
  }
  const room = context.createConvolver();
  room.normalize = false;
  room.buffer = reflections;
  return room;
}

export function createPitchedEffects(context: BaseAudioContext, connectEffect: (source: AudioNode) => () => void) {
  const fallback = new Map<PitchedEffect, AudioBuffer>();
  const loading = new Map<PitchedEffect, Promise<void>>();
  const pluckLoops = new WeakMap<AudioBuffer, ReturnType<typeof pluckLoop>>();
  const voices = new Map<AudioBufferSourceNode, { gain: GainNode; time: number; released: boolean }>();
  let bank: { controller: AbortController; samples?: ReturnType<typeof createSampleBank> } | undefined;
  let output: GainNode | undefined;
  let room: ConvolverNode | undefined;
  let electric: { input: GainNode; output: GainNode } | undefined;
  let detachOutput: (() => void) | undefined;
  let detachRoom: (() => void) | undefined;
  let detachElectric: (() => void) | undefined;
  let fadedAt = -Infinity;
  let muted = false;

  const route = (effect: PitchedEffect) => {
    if (effect === 'electric-guitar-note') {
      if (!electric) {
        const ampOutput = context.createGain();
        ampOutput.gain.value = 0.15;
        electric = { input: connectGuitarAmp(context, ampOutput), output: ampOutput };
        detachElectric = connectEffect(ampOutput);
      }
      return electric.input;
    }
    if (!output) {
      output = context.createGain();
      room = createRoom(context);
      output.connect(room);
      detachOutput = connectEffect(output);
      detachRoom = connectEffect(room);
    }
    return output;
  };

  const prepare = (effect: PitchedEffect) => {
    const pending = loading.get(effect);
    if (pending) return pending;
    const current = (bank ??= { controller: new AbortController() });
    const { signal } = current.controller;
    const request = import('./pitched-samples').then(({ createSampleBank }) => {
      if (signal.aborted) return;
      const samples = (current.samples ??= createSampleBank(context, signal));
      return samples.prepare(effect);
    }).catch(() => {
      // The synthesized instrument is available even if the sample loader is offline.
    }).finally(() => {
      if (!signal.aborted) loading.delete(effect);
    });
    loading.set(effect, request);
    return request;
  };

  const fadeOut = (gain: GainNode, now: number, timeConstant: number) => {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, timeConstant);
  };

  /** Takes the shared outputs out of the variables at once, so a note asked next builds fresh ones. */
  const takeOutputs = () => {
    const retired = { output, room, electric, detachOutput, detachRoom, detachElectric };
    detachOutput = detachRoom = detachElectric = undefined;
    output = room = undefined;
    electric = undefined;
    return retired;
  };

  /** Retires shared outputs: detaches their routes first, then takes them out of the graph. They never fire `ended`. */
  const retireOutputs = (retired: ReturnType<typeof takeOutputs>) => {
    retired.detachOutput?.();
    retired.detachRoom?.();
    retired.detachElectric?.();
    retired.output?.disconnect();
    retired.room?.disconnect();
    retired.electric?.output.disconnect();
  };

  const dropOutputs = () => retireOutputs(takeOutputs());

  const stop = (cut = false) => {
    cut ||= context.state !== 'running';
    if (cut) dropOutputs();
    else if (voices.size > 0) fadedAt = context.currentTime + FADE;
    for (const [source, { gain }] of voices) {
      const now = context.currentTime;
      if (!cut) fadeOut(gain, now, FADE / 4);
      source.stop(now + (cut ? 0 : FADE));
      if (cut) {
        source.onended = null;
        source.disconnect();
        gain.disconnect();
      }
    }
    voices.clear();
  };

  return {
    prepare,
    unload() {
      bank?.controller.abort();
      bank = undefined;
      loading.clear();
      fallback.clear();
      // A plain fade may still ring through these outputs: leave them wired until it is done, in case the page is left in the same turn.
      const retired = takeOutputs();
      if ((retired.output || retired.room || retired.electric) && context.state === 'running' && context.currentTime < fadedAt) {
        setTimeout(() => retireOutputs(retired), FADE * 1000 + 20);
      } else {
        retireOutputs(retired);
      }
    },
    get voices() { return voices.size; },
    setMuted(silent: boolean) {
      muted = silent;
      if (silent) stop();
    },
    stop,
    strike(effect: PitchedEffect, pitch: number, after: number, sustain = false): (() => void) | undefined {
      if (!Number.isFinite(pitch) || muted) return;
      const instrument = VOICES[effect];
      const note = Math.min(91, Math.max(36, Math.round(pitch)));
      const sample = bank?.samples?.nearest(effect, note);
      let buffer = sample?.buffer ?? fallback.get(effect);
      if (!buffer) {
        const data = instrument.wave.make(instrument.pitch);
        buffer = context.createBuffer(1, data.length, RATE);
        buffer.getChannelData(0).set(data);
        fallback.set(effect, buffer);
      }
      const input = route(effect);
      const previous = voices.entries().next().value;
      if (previous && voices.size >= POLYPHONY) {
        const [source, { gain }] = previous;
        fadeOut(gain, context.currentTime, FADE / 4);
        source.stop(context.currentTime + FADE);
        voices.delete(source);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      const time = context.currentTime + Math.max(0, after);
      const voice = { gain, time, released: false };
      const root = sample?.root ?? instrument.pitch;
      if (sustain && effect === 'guitar-note' && !pluckLoops.has(buffer)) {
        pluckLoops.set(buffer, pluckLoop(context, buffer, root));
      }
      const loop = sustain && effect === 'guitar-note' ? pluckLoops.get(buffer) : undefined;
      source.buffer = loop?.buffer ?? buffer;
      source.playbackRate.value = 2 ** ((note - root) / 12);
      gain.gain.value = sample ? instrument.level : instrument.fallbackLevel;
      if (loop) {
        source.loop = true;
        source.loopStart = loop.start;
        gain.gain.setTargetAtTime(0, time + loop.buffer.duration / source.playbackRate.value, SUSTAIN_DECAY);
      }
      if (effect === 'electric-guitar-note') guitarVibrato(source.detune, time);
      source.connect(gain);
      gain.connect(input);
      voices.set(source, voice);
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(time);
      if (loop) source.stop(time + 8);
      return () => {
        if (!voices.has(source) || voice.released) return;
        voice.released = true;
        const now = context.currentTime;
        if (now < voice.time) {
          source.stop(now);
          return;
        }
        fadeOut(gain, now, instrument.release / 5);
        source.stop(now + instrument.release);
      };
    },
  };
}
