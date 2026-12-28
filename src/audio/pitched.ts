import type { PitchedEffect } from '../core/contract';
import { INSTRUMENTS } from './instruments';
import { RATE } from './synthesis';

const VOICES = {
  'piano-note': {
    directory: 'headroom',
    rich: [42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87],
    light: [42, 48, 54, 60, 66, 72, 78, 84],
    wave: INSTRUMENTS.piano, pitch: 64, fallbackLevel: 0.27, level: 0.43, release: 0.24,
  },
} as const;
const FADE = 0.035;
const POLYPHONY = 8;
const DOWNLOAD_BATCH = 4;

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

export function createPitchedEffects(context: BaseAudioContext, connectEffect: (source: AudioNode) => void) {
  const samplePath = (tier: SampleTier, directory: string, root: number) =>
    `instrument-samples/${directory}/${tier}/${root}.${tier === 'rich' ? 'flac' : 'mp3'}`;
  const fallback = new Map<PitchedEffect, AudioBuffer>();
  const samples = new Map<string, AudioBuffer>();
  const loading = new Map<PitchedEffect, Promise<void>>();
  const voices = new Map<AudioBufferSourceNode, { gain: GainNode; time: number; released: boolean }>();
  let bank: { controller: AbortController; tier: SampleTier } | undefined;
  let output: GainNode | undefined;
  let room: ConvolverNode | undefined;
  let muted = false;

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

  const stop = (cut = false) => {
    cut ||= context.state !== 'running';
    if (cut) {
      output?.disconnect();
      room?.disconnect();
      output = room = undefined;
    }
    for (const [source, { gain }] of voices) {
      const now = context.currentTime;
      if (!cut) gain.gain.setTargetAtTime(0, now, FADE / 4);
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
    },
    get voices() { return voices.size; },
    setMuted(silent: boolean) {
      muted = silent;
      if (silent) stop();
    },
    stop,
    strike(effect: PitchedEffect, pitch: number, after: number): (() => void) | undefined {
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
      if (!output) {
        output = context.createGain();
        room = createRoom(context);
        output.connect(room);
        connectEffect(output);
        connectEffect(room);
      }
      const previous = voices.entries().next().value;
      if (previous && voices.size >= POLYPHONY) {
        const [source, { gain }] = previous;
        gain.gain.setTargetAtTime(0, context.currentTime, FADE / 4);
        source.stop(context.currentTime + FADE);
        voices.delete(source);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      const time = context.currentTime + Math.max(0, after);
      const voice = { gain, time, released: false };
      source.buffer = buffer;
      source.playbackRate.value = 2 ** ((note - (sample ? nearest : instrument.pitch)) / 12);
      gain.gain.value = sample ? instrument.level : instrument.fallbackLevel;
      source.connect(gain);
      gain.connect(output);
      voices.set(source, voice);
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(time);
      return () => {
        if (!voices.has(source) || voice.released) return;
        voice.released = true;
        const now = context.currentTime;
        if (now < voice.time) {
          source.stop(now);
          return;
        }
        gain.gain.setTargetAtTime(0, now, instrument.release / 5);
        source.stop(now + instrument.release);
      };
    },
  };
}
