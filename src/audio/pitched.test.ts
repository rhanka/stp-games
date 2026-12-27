import { afterEach, expect, it, vi } from 'vitest';
import { createPitchedEffects } from './pitched';
import { createTestAudio } from './testing';

afterEach(() => vi.unstubAllGlobals());

it.each([
  { device: { hardwareConcurrency: 8, deviceMemory: 8 }, tier: 'rich', file: '60.flac', count: 16 },
  { device: { hardwareConcurrency: 8, deviceMemory: 4 }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, connection: { saveData: true } }, tier: 'light', file: '60.mp3', count: 8 },
])('requests only the $tier Headroom bank on demand', async ({ device, tier, file, count }) => {
  const { audio, context } = createTestAudio();
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const decoded = audio.createBuffer(1, 4, audio.sampleRate);
  audio.decodeAudioData = vi.fn(async () => decoded);
  const fetchSample = vi.fn(async (url: URL) => new Response(
    url.pathname.endsWith(file) ? new ArrayBuffer(4) : null,
    { status: url.pathname.endsWith(file) ? 200 : 404 },
  ));
  vi.stubGlobal('navigator', device);
  vi.stubGlobal('document', { baseURI: 'https://example.test/arcade/' });
  vi.stubGlobal('fetch', fetchSample);
  const effects = createPitchedEffects(audio);

  effects.strike('piano-note', 60, 0);
  expect(fetchSample).not.toHaveBeenCalled();
  const request = effects.prepare('piano-note');
  expect(effects.prepare('piano-note')).toBe(request);
  expect(fetchSample).toHaveBeenCalledTimes(4);
  await request;
  expect(fetchSample).toHaveBeenCalledTimes(count);
  expect(fetchSample.mock.calls.every(([url]) => url.pathname.startsWith(`/arcade/instrument-samples/headroom/${tier}/`))).toBe(true);

  effects.strike('piano-note', 60, 0);
  effects.strike('piano-note', 81, 0);
  expect([...context.sources].map((source) => source.buffer)).toEqual([
    expect.not.objectContaining({ length: 4 }), decoded, expect.not.objectContaining({ length: 4 }),
  ]);
});
