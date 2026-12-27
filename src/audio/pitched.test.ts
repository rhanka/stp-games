import { afterEach, expect, it, vi } from 'vitest';
import { createEngine } from './door';
import { createPitchedEffects } from './pitched';
import { CEILING, createTestAudio, measure } from './testing';

afterEach(() => vi.unstubAllGlobals());

const fast = { type: 'wifi', effectiveType: '4g', saveData: false };
const cellular = { ...fast, type: 'cellular' };
const unreported = { effectiveType: '4g', saveData: false };

it.each([
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: fast }, tier: 'rich', file: '60.flac', count: 16 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: { ...fast, type: 'ethernet' } }, tier: 'rich', file: '60.flac', count: 16 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: cellular }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: unreported }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: unreported }, desktop: true, tier: 'rich', file: '60.flac', count: 16 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: { ...unreported, saveData: true } }, desktop: true, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8 }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8 }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, connection: fast }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 4 }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, connection: { saveData: true } }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: { ...fast, saveData: true } }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: { ...fast, effectiveType: '3g' } }, tier: 'light', file: '60.mp3', count: 8 },
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: { effectiveType: '4g' } }, tier: 'light', file: '60.mp3', count: 8 },
])('requests only the $tier Headroom bank on demand ($device.connection, desktop $desktop)', async ({ device, desktop, tier, file, count }) => {
  const { audio, context } = createTestAudio();
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const decoded = audio.createBuffer(1, 4, audio.sampleRate);
  audio.decodeAudioData = vi.fn(async () => decoded);
  const fetchSample = vi.fn(async (url: URL) => new Response(
    url.pathname.endsWith(file) ? new ArrayBuffer(4) : null,
    { status: url.pathname.endsWith(file) ? 200 : 404 },
  ));
  vi.stubGlobal('navigator', device);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: desktop === true && query === '(hover: hover) and (pointer: fine)' }));
  vi.stubGlobal('document', { baseURI: 'https://example.test/arcade/' });
  vi.stubGlobal('fetch', fetchSample);
  const effects = createPitchedEffects(audio, () => {});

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
  fetchSample.mockClear();
  effects.stop();
  await effects.prepare('piano-note');
  expect(fetchSample).toHaveBeenCalledTimes(count - 1);
  expect(audio.decodeAudioData).toHaveBeenCalledTimes(1);
  effects.strike('piano-note', 60, 0);
  expect([...context.sources].at(-1)?.buffer).toBe(decoded);

  effects.unload();
  effects.strike('piano-note', 60, 0);
  expect([...context.sources].at(-1)?.buffer).not.toBe(decoded);
});

it('cancels pending downloads and discards a decode that finishes after disposal', async () => {
  const { audio, context } = createTestAudio();
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const decoded = audio.createBuffer(1, 4, audio.sampleRate);
  let finishDecode!: (buffer: AudioBuffer) => void;
  const decode = vi.fn(() => new Promise<AudioBuffer>((resolve) => { finishDecode = resolve; }));
  audio.decodeAudioData = decode;
  const fetchSample = vi.fn(async (url: URL, _options: RequestInit) => {
    const available = /\/60\.(mp3|flac)$/.test(url.pathname);
    return new Response(available ? new ArrayBuffer(4) : null, { status: available ? 200 : 404 });
  });
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
  vi.stubGlobal('document', { baseURI: 'https://example.test/arcade/' });
  vi.stubGlobal('fetch', fetchSample);
  const effects = createPitchedEffects(audio, () => {});
  const old = effects.prepare('piano-note');
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1));
  effects.unload();
  expect(fetchSample.mock.calls).toHaveLength(4);
  for (const [, options] of fetchSample.mock.calls) expect(options.signal?.aborted).toBe(true);

  finishDecode(decoded);
  await old;
  expect(fetchSample.mock.calls).toHaveLength(4);
  effects.strike('piano-note', 60, 0);
  expect([...context.sources].at(-1)?.buffer).not.toBe(decoded);

  audio.decodeAudioData = async () => decoded;
  vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8, connection: fast });
  await effects.prepare('piano-note');
  expect(fetchSample.mock.calls).toHaveLength(20);
  expect(fetchSample.mock.calls.slice(4).every(([url]) => url.pathname.endsWith('.flac'))).toBe(true);
  effects.strike('piano-note', 60, 0);
  expect([...context.sources].at(-1)?.buffer).toBe(decoded);
});

it('mixes the dry and room piano through the effects volume and ceiling, and silences it on pause and mute', () => {
  const { audio, context } = createTestAudio();
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const engine = createEngine(audio);
  const chord = () => {
    for (let note = 0; note < 8; note++) engine.note?.('piano-note', 64);
    return measure(context.run(0.12)[0]);
  };
  const full = chord();
  expect(context.destination.inputs.size).toBe(1);
  expect(context.beforeCeiling).toBeGreaterThan(0);
  expect(full.peak).toBeGreaterThan(0.1);
  expect(full.peak).toBeLessThanOrEqual(CEILING + 1e-6);
  engine.pause();
  context.run(0.3);
  expect(measure(context.run(0.1)[0]).peak).toBe(0);

  engine.play();
  engine.setVolumes(1, 0.25);
  context.run(0.5);
  const soft = chord();
  expect(soft.peak).toBeGreaterThan(0);
  expect(soft.level).toBeLessThan(full.level);
  engine.setVolumes(1, 0);
  context.run(0.3);
  expect(engine.note?.('piano-note', 64)).toBeUndefined();
  expect(measure(context.run(0.1)[0]).peak).toBe(0);
});

it.each([
  { device: { hardwareConcurrency: 8, deviceMemory: 8, connection: fast }, tier: 'rich', format: 'flac', count: 29 },
  { device: { hardwareConcurrency: 4 }, tier: 'light', format: 'mp3', count: 9 },
])('prepares only the selected $tier electric bank', async ({ device, tier, format, count }) => {
  const { audio } = createTestAudio();
  const fetchSample = vi.fn(async (_url: URL) => new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetchSample);
  vi.stubGlobal('navigator', device);
  vi.stubGlobal('document', { baseURI: 'https://example.test/arcade/' });
  const effects = createPitchedEffects(audio, () => {});
  expect(fetchSample).not.toHaveBeenCalled();

  await effects.prepare('electric-guitar-note');
  const paths = fetchSample.mock.calls.map(([url]) => url.pathname);
  expect(paths).toHaveLength(count);
  expect(paths.every((path) => path.startsWith(`/arcade/instrument-samples/geoffs-guitar-di/${tier}/`) && path.endsWith(`.${format}`))).toBe(true);
  expect(paths[0]).toMatch(`/40.${format}`);
  expect(paths.at(-1)).toMatch(`/72.${format}`);
});
