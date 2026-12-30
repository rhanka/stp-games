// SPDX-License-Identifier: Apache-2.0
/** The sample downloads of pitched effects. The synthesized voices are ready before this is loaded. */
import type { PitchedEffect } from '../core/contract';

const BANKS = {
  'piano-note': {
    directory: 'headroom',
    rich: [42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87],
    light: [42, 48, 54, 60, 66, 72, 78, 84],
  },
  'guitar-note': {
    directory: 'guitarset',
    rich: [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72],
    light: [45, 49, 53, 57, 61, 65, 69, 72],
  },
  'electric-guitar-note': {
    directory: 'geoffs-guitar-di',
    rich: [40, 41, 44, 45, 46, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 72],
    light: [40, 44, 49, 52, 56, 60, 64, 68, 72],
  },
} as const;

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

export function createSampleBank(context: BaseAudioContext, signal: AbortSignal) {
  const tier = sampleTier(globalThis.navigator);
  const cache = new Map<PitchedEffect, Map<number, AudioBuffer>>();

  return {
    async prepare(effect: PitchedEffect) {
      const { directory, [tier]: roots } = BANKS[effect];
      const samples = cache.get(effect) ?? new Map<number, AudioBuffer>();
      cache.set(effect, samples);

      const download = async (root: number) => {
        if (samples.has(root)) return;
        const path = `instrument-samples/${directory}/${tier}/${root}.${tier === 'rich' ? 'flac' : 'mp3'}`;
        try {
          const response = await fetch(new URL(path, document.baseURI), { signal });
          if (!response.ok) return;
          const data = await response.arrayBuffer();
          if (signal.aborted) return;
          const buffer = await context.decodeAudioData(data);
          if (!signal.aborted) samples.set(root, buffer);
        } catch {
          // Offline, missing or undecodable: the synthesizer plays while the round goes on.
        }
      };
      for (let i = 0; i < roots.length && !signal.aborted; i += DOWNLOAD_BATCH) {
        await Promise.all(roots.slice(i, i + DOWNLOAD_BATCH).map(download));
      }
    },
    nearest(effect: PitchedEffect, note: number) {
      const samples = cache.get(effect);
      if (!samples) return;
      const roots: readonly number[] = BANKS[effect][tier];
      const root = roots.reduce((best, key) => Math.abs(key - note) < Math.abs(best - note) ? key : best);
      const buffer = samples.get(root);
      return buffer && { buffer, root };
    },
  };
}
