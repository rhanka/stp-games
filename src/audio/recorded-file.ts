import { RECORDED_LOOPS, type RecordedId } from './recorded-loops';

/** MP3 frames include the encoder padding. Allow a few samples for context resampling. */
const LENGTH_TOLERANCE = 3;

type Decode = (file: string, signal: AbortSignal) => Promise<AudioBuffer>;

export async function loadRecording(
  context: Pick<BaseAudioContext, 'decodeAudioData'>, id: RecordedId, signal: AbortSignal, load?: Decode,
): Promise<AudioBuffer> {
  const entry = RECORDED_LOOPS[id];
  const check = (buffer: AudioBuffer) => {
    const expected = entry.samples / entry.rate;
    if (Math.abs(buffer.duration - expected) > LENGTH_TOLERANCE / entry.rate) {
      throw new Error(`Music decoded at ${buffer.duration}s, expected ${expected}s`);
    }
    return buffer;
  };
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
