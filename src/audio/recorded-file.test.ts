import { execFileSync } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { createTestAudio } from '@sentropic/sound/testing';
import { loadRecording } from './recorded-file';
import { stampFingerprint } from './recorded-fixture';
import { LOOP_ROLL, RECORDED_LOOPS } from './recorded-loops';

afterEach(() => vi.unstubAllGlobals());

it('keeps a decoded loop offline on the first visit and fetches other tables only on demand', async () => {
  const { audio } = createTestAudio();
  const id = 'ile-au-tresor';
  const entry = RECORDED_LOOPS[id];
  const buffer = audio.createBuffer(1, entry.samples, entry.rate);
  stampFingerprint(buffer, id, entry.loopStart);
  const decode = vi.fn().mockResolvedValue(buffer);
  const context = { decodeAudioData: decode };
  const responses = new Map<string, Response>();
  const cache = {
    match: async (key: URL) => responses.get(key.href)?.clone(),
    put: async (key: URL, response: Response) => { responses.set(key.href, response); },
  };
  vi.stubGlobal('document', { baseURI: 'https://family.example/arcade/' });
  vi.stubGlobal('caches', { open: vi.fn().mockResolvedValue(cache) });
  const fetchFile = vi.fn()
    .mockResolvedValueOnce(new Response('loop'))
    .mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetchFile);
  const { signal } = new AbortController();

  expect(fetchFile).not.toHaveBeenCalled();
  expect(responses.size).toBe(0);
  await expect(loadRecording(context, id, signal)).resolves.toMatchObject({ buffer });
  expect(fetchFile).toHaveBeenCalledWith(new URL(`https://family.example/arcade/${entry.file}`), { signal, integrity: entry.integrity });
  expect([...responses.keys()]).toHaveLength(1);
  expect([...responses.keys()][0]).toContain('integrity=sha256-');
  await expect(loadRecording(context, id, signal)).resolves.toMatchObject({ buffer });
  expect(fetchFile).toHaveBeenCalledTimes(1);
  expect(decode).toHaveBeenCalledTimes(2);
  await expect(loadRecording(context, 'odyssee', signal)).rejects.toThrow('offline');
});

it('leaves a failed decode out of the offline cache', async () => {
  const context = { decodeAudioData: vi.fn().mockRejectedValue(new Error('decode')) };
  const put = vi.fn();
  vi.stubGlobal('document', { baseURI: 'https://family.example/' });
  vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put }) });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad')));
  await expect(loadRecording(context, 'odyssee', new AbortController().signal)).rejects.toThrow('decode');
  expect(put).not.toHaveBeenCalled();
});

it.each([44100, 48000])('locates shifted and trimmed decodes at %i Hz', async (rate) => {
  const { audio } = createTestAudio();
  const id = 'ile-au-tresor';
  const entry = RECORDED_LOOPS[id];
  const signal = new AbortController().signal;
  for (const shift of [0, 529, 1105, -1536]) {
    const start = Math.round((LOOP_ROLL + shift) * rate / entry.rate);
    const duration = (entry.loopEnd - entry.loopStart) / entry.rate;
    const length = start + Math.ceil(duration * rate) + 3000;
    const buffer = audio.createBuffer(1, length, rate);
    stampFingerprint(buffer, id, start);
    const loop = await loadRecording(audio, id, signal, async () => buffer);
    expect(loop.loopStart * rate).toBeCloseTo(start, 6);
    expect(loop.loopEnd - loop.loopStart).toBeCloseTo(duration, 9);
    expect(loop.loopEnd).toBeLessThan(buffer.duration);
  }
});

it.runIf(process.env.AUDIO_MASTERS).each([44100, 48000])('locates all shipped MP3s decoded by FFmpeg at %i Hz', async (rate) => {
  const { audio } = createTestAudio();
  const signal = new AbortController().signal;
  for (const id of Object.keys(RECORDED_LOOPS) as (keyof typeof RECORDED_LOOPS)[]) {
    const entry = RECORDED_LOOPS[id];
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', `public/${entry.file}`, '-ar', String(rate),
      '-ac', '1', '-f', 'f32le', 'pipe:1'], { maxBuffer: 16 * 1024 * 1024 });
    const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
    for (const delay of [0, 529, 1105, -1536]) {
      const shift = Math.round(delay * rate / entry.rate);
      const buffer = audio.createBuffer(1, samples.length + shift - 211, rate);
      const kept = samples.subarray(Math.max(0, -shift), samples.length - 211);
      buffer.getChannelData(0).set(kept, Math.max(0, shift));
      const loop = await loadRecording(audio, id, signal, async () => buffer);
      expect(Math.abs(loop.loopStart * rate - entry.loopStart * rate / entry.rate - shift), id).toBeLessThan(2);
    }
  }
});
