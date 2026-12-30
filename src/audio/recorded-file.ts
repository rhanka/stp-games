// SPDX-License-Identifier: Apache-2.0
import { createRecorded, type RecordedLoop, type RecordedMusic } from './recorded';
import type { RecordedId } from './recorded-ids';
import { FINGERPRINT_STRIDE, LOOP_ROLL, RECORDED_LOOPS } from './recorded-loops';

type Decode = (file: string, signal: AbortSignal) => Promise<AudioBuffer>;

export interface RecordingState {
  going: boolean;
  volume: number;
  player?: RecordedMusic;
}

export async function openRecording(
  context: BaseAudioContext, id: RecordedId, signal: AbortSignal, load: Decode | undefined, state: RecordingState,
): Promise<void> {
  signal.throwIfAborted();
  const loop = await loadRecording(context, id, signal, load);
  signal.throwIfAborted();
  const player = state.player ??= createRecorded(context);
  player.setVolume(state.volume);
  player.open(loop);
  if (state.going) player.play();
}

/** Find the master start in a short decode window, independently of decoder padding and output rate. */
function locate(buffer: AudioBuffer, entry: (typeof RECORDED_LOOPS)[RecordedId]): RecordedLoop {
  const ratio = buffer.sampleRate / entry.rate;
  const duration = (entry.loopEnd - entry.loopStart) / entry.rate;
  const offsets = entry.fingerprint.map((_, i) => Math.round(i * FINGERPRINT_STRIDE * ratio));
  const last = Math.floor(Math.min(2 * LOOP_ROLL * ratio, buffer.length - duration * buffer.sampleRate,
    buffer.length - 1 - offsets[offsets.length - 1]));
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const referencePower = entry.fingerprint.reduce((sum: number, value) => sum + value ** 2, 0);
  let best = 0.8;
  let start = -1;
  for (let at = 0; at <= last; at++) {
    let dot = 0;
    let power = 0;
    for (let i = 0; i < offsets.length; i++) {
      const frame = at + offsets[i];
      const sample = left[frame] + right[frame];
      dot += sample * entry.fingerprint[i];
      power += sample ** 2;
    }
    const match = dot / Math.sqrt(power * referencePower);
    if (match > best) {
      best = match;
      start = at;
    }
  }
  if (start < 0) throw new Error('Music loop start could not be located inside the decoded file');
  const loopStart = start / buffer.sampleRate;
  return { buffer, loopStart, loopEnd: loopStart + duration, gain: entry.gain };
}

export async function loadRecording(
  context: Pick<BaseAudioContext, 'decodeAudioData'>, id: RecordedId, signal: AbortSignal, load?: Decode,
): Promise<RecordedLoop> {
  const entry = RECORDED_LOOPS[id];
  const check = (buffer: AudioBuffer) => locate(buffer, entry);
  if (load) return check(await load(entry.file, signal));

  const base = new URL('./', document.baseURI);
  const url = new URL(entry.file, base);
  const cacheName = `stp-games ${base.href}`;
  const storage = globalThis.caches;
  const cache = await storage?.open(`${cacheName} games`).catch(() => undefined);
  const saved = await cache?.match(url.href, { ignoreVary: true }).catch(() => undefined);
  signal.throwIfAborted();
  if (saved) {
    try {
      const bytes = await saved.arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      if (entry.integrity === `sha256-${btoa(String.fromCharCode(...digest))}`) {
        const loop = check(await context.decodeAudioData(bytes));
        signal.throwIfAborted();
        return loop;
      }
    } catch {
      // Try the server.
    }
    signal.throwIfAborted();
    // The service worker answers from this cache first: an old or broken copy would refuse the new file for ever.
    await cache?.delete(url.href, { ignoreVary: true }).catch(() => false);
  }

  signal.throwIfAborted();
  const response = await fetch(url, { signal, integrity: entry.integrity });
  if (!response.ok || response.redirected) throw new Error(`Music unavailable: ${response.status}`);
  const copy = cache && response.clone();
  const loop = check(await context.decodeAudioData(await response.arrayBuffer()));
  signal.throwIfAborted();
  if (cache && copy) {
    try {
      // A stable key replaces the previous revision. Remove keys left by the dedicated music cache.
      await cache.put(url.href, copy);
      const legacyName = `${cacheName} music`;
      if (await storage.has(legacyName)) {
        const legacy = await storage.open(legacyName);
        const old = (await legacy.keys()).filter((key) => {
          const address = new URL(key.url);
          return address.origin === url.origin && address.pathname === url.pathname;
        });
        await Promise.all(old.map((key) => legacy.delete(key, { ignoreVary: true })));
      }
    } catch {
      // Storage can be unavailable or full. The decoded piece can still be played.
    }
  }
  signal.throwIfAborted();
  return loop;
}
