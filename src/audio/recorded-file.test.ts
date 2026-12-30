import { afterEach, expect, it, vi } from 'vitest';
import { createTestAudio } from '@sentropic/sound/testing';
import { loadRecording } from './recorded-file';
import { RECORDED_LOOPS } from './recorded-loops';

afterEach(() => vi.unstubAllGlobals());

it('keeps a decoded loop offline on the first visit and fetches other tables only on demand', async () => {
  const { audio } = createTestAudio();
  const id = 'ile-au-tresor';
  const entry = RECORDED_LOOPS[id];
  const buffer = audio.createBuffer(1, entry.samples, entry.rate);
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
  await expect(loadRecording(context, id, signal)).resolves.toBe(buffer);
  expect(fetchFile).toHaveBeenCalledWith(new URL(`https://family.example/arcade/${entry.file}`), { signal, integrity: entry.integrity });
  expect([...responses.keys()]).toHaveLength(1);
  expect([...responses.keys()][0]).toContain('integrity=sha256-');
  await expect(loadRecording(context, id, signal)).resolves.toBe(buffer);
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
