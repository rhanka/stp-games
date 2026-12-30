import type { RecordedLoop } from './recorded';
import { FINGERPRINT_STRIDE, LOOP_ROLL, RECORDED_LOOPS, type RecordedId } from './recorded-loops';

type Decode = (file: string, signal: AbortSignal) => Promise<AudioBuffer>;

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
  // The page can keep a loop even before the worker first controls it. Use the same site scope as sw.js.
  const cache = await globalThis.caches?.open(`stp-games ${base.href} music`).catch(() => undefined);
  const key = new URL(url);
  key.searchParams.set('integrity', entry.integrity);
  const saved = await cache?.match(key).catch(() => undefined);
  signal.throwIfAborted();
  if (saved) {
    try {
      const buffer = check(await context.decodeAudioData(await saved.arrayBuffer()));
      if (!signal.aborted) return buffer;
    } catch {
      await cache?.delete(key).catch(() => {});
    }
  }

  signal.throwIfAborted();
  const response = await fetch(url, { signal, integrity: entry.integrity });
  if (!response.ok || response.redirected) throw new Error(`Music unavailable: ${response.status}`);
  const copy = cache && response.clone();
  const buffer = check(await context.decodeAudioData(await response.arrayBuffer()));
  signal.throwIfAborted();
  if (cache && copy) await cache.put(key, copy).catch(() => {});
  return buffer;
}
