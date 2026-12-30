import type { RecordedId } from './recorded-ids';
import { FINGERPRINT_STRIDE, RECORDED_LOOPS } from './recorded-loops';

export function stampFingerprint(buffer: AudioBuffer, id: RecordedId, start: number) {
  const entry = RECORDED_LOOPS[id];
  const samples = buffer.getChannelData(0);
  for (const [i, point] of entry.fingerprint.entries()) {
    const frame = start + Math.round(i * FINGERPRINT_STRIDE * buffer.sampleRate / entry.rate);
    samples[frame] = point / 32767;
  }
}
