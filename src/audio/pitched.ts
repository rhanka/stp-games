import { INSTRUMENTS } from '@sentropic/sound/instruments';
import { frequencyOf } from '@sentropic/sound/notes';
import { RATE } from '@sentropic/sound/synthesis';
import type { PitchedEffect } from '../core/contract';
import { connectGuitarAmp, guitarVibrato } from './guitar-amp';

const VOICES = {
  'piano-note': {
    directory: 'headroom',
    rich: [42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87],
    light: [42, 48, 54, 60, 66, 72, 78, 84],
    wave: INSTRUMENTS.piano, pitch: 64, fallbackLevel: 0.27, level: 0.43, release: 0.24,
  },
  'guitar-note': {
    directory: 'guitarset',
    rich: [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72],
    light: [45, 49, 53, 57, 61, 65, 69, 72],
    wave: INSTRUMENTS.pluck, pitch: 55, fallbackLevel: 0.26, level: 0.41, release: 0.17,
  },
  'electric-guitar-note': {
    directory: 'geoffs-guitar-di',
    rich: [40, 41, 44, 45, 46, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 72],
    light: [40, 44, 49, 52, 56, 60, 64, 68, 72],
    wave: INSTRUMENTS.pluck, pitch: 55, fallbackLevel: 0.45, level: 0.6, release: 0.15,
  },
} as const;
const FADE = 0.035;
const POLYPHONY = 8;
const DOWNLOAD_BATCH = 4;
const SUSTAIN_DECAY = 1.2;

type SampleDevice = Pick<Navigator, 'hardwareConcurrency'> & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string; type?: string };
};

function sampleTier(device?: SampleDevice) {
  const network = device?.connection;
  if ((device?.hardwareConcurrency ?? 0) <= 4 || (device?.deviceMemory ?? 0) <= 4
    || network?.effectiveType !== '4g' || network.saveData !== false) return 'light';
  const desktopPointer = globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  return network.type === 'wifi' || network.type === 'ethernet' || desktopPointer ? 'rich' : 'light';
}
type SampleTier = ReturnType<typeof sampleTier>;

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
  const samplePath = (tier: SampleTier, directory: string, root: number) =>
    `instrument-samples/${directory}/${tier}/${root}.${tier === 'rich' ? 'flac' : 'mp3'}`;
  const fallback = new Map<PitchedEffect, AudioBuffer>();
  const samples = new Map<string, AudioBuffer>();
  const loading = new Map<PitchedEffect, Promise<void>>();
  const pluckLoops = new WeakMap<AudioBuffer, ReturnType<typeof pluckLoop>>();
  const voices = new Map<AudioBufferSourceNode, { gain: GainNode; time: number; released: boolean }>();
  let bank: { controller: AbortController; tier: SampleTier } | undefined;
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

  const download = async (path: string, signal: AbortSignal) => {
    if (samples.has(path)) return;
    try {
      const response = await fetch(new URL(path, document.baseURI), { signal });
      if (!response.ok) throw new Error(`Sample unavailable: ${response.status}`);
      const data = await response.arrayBuffer();
      if (signal.aborted) return;
      const buffer = await context.decodeAudioData(data);
      if (!signal.aborted) samples.set(path, buffer);
    } catch {
      // Offline, missing or undecodable: the synthesizer plays while the round goes on.
    }
  };

  const downloadBank = async (effect: PitchedEffect, tier: SampleTier, signal: AbortSignal) => {
    const instrument = VOICES[effect];
    const roots: readonly number[] = instrument[tier];
    for (let i = 0; i < roots.length && !signal.aborted; i += DOWNLOAD_BATCH) {
      await Promise.all(roots.slice(i, i + DOWNLOAD_BATCH).map((root) => download(samplePath(tier, instrument.directory, root), signal)));
    }
  };

  const prepare = (effect: PitchedEffect) => {
    const pending = loading.get(effect);
    if (pending) return pending;
    const { controller, tier } = (bank ??= { controller: new AbortController(), tier: sampleTier(globalThis.navigator) });
    const { signal } = controller;
    const request = downloadBank(effect, tier, signal).finally(() => {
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
      samples.clear();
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
      const tier = bank?.tier ?? 'light';
      const note = Math.min(91, Math.max(36, Math.round(pitch)));
      const roots: readonly number[] = instrument[tier];
      const nearest = roots.reduce((best, root) => Math.abs(root - note) < Math.abs(best - note) ? root : best);
      const sample = samples.get(samplePath(tier, instrument.directory, nearest));
      let buffer = sample ?? fallback.get(effect);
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
      const root = sample ? nearest : instrument.pitch;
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
