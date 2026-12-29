import { afterEach, expect, it, vi } from 'vitest';
import { CEILING, createTestAudio, measure } from '@sentropic/sound/testing';
import { createEngine } from './door';
import { createPitchedEffects } from './pitched';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fast = { type: 'wifi', effectiveType: '4g', saveData: false };
const cellular = { ...fast, type: 'cellular' };
const unreported = { effectiveType: '4g', saveData: false };

/** The fake context has no convolver, filters or `detune`, and its `connect` does not chain: stand gains in for the amp. */
function withAmp({ audio, context }: ReturnType<typeof createTestAudio>) {
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const chainable = <T,>(node: T): T => {
    const fake = node as { connect: (to: unknown) => unknown };
    const connect = fake.connect.bind(fake);
    fake.connect = (to: unknown) => { connect(to); return to; };
    return node;
  };
  const waveShaper = context.createWaveShaper.bind(context);
  audio.createWaveShaper = () => chainable(waveShaper()) as unknown as WaveShaperNode;
  audio.createBiquadFilter = () => Object.assign(chainable(audio.createGain()), {
    type: 'lowpass', frequency: { value: 0 }, Q: { value: 0 },
  }) as unknown as BiquadFilterNode;
  const bufferSource = context.createBufferSource.bind(context);
  audio.createBufferSource = () => Object.assign(bufferSource(), {
    detune: { setValueCurveAtTime: () => {} },
  }) as unknown as AudioBufferSourceNode;
  return { audio, context };
}

const KINDS = ['piano-note', 'guitar-note', 'electric-guitar-note'] as const;
const pitchOf = (kind: (typeof KINDS)[number]) => kind === 'piano-note' ? 64 : 55;

/** Routes to one sink, counting every call of each detach function returned: a route dropped without that call fails here. */
function countingRoutes(audio: ReturnType<typeof createTestAudio>['audio'], hear = false) {
  const sink = audio.createGain();
  if (hear) sink.connect(audio.destination);
  const routes = new Map<AudioNode, () => void>();
  const detachCalls = new Map<AudioNode, number>();
  const connectEffect = (source: AudioNode) => {
    source.connect(sink);
    const detach = () => {
      detachCalls.set(source, (detachCalls.get(source) ?? 0) + 1);
      if (routes.get(source) !== detach) return;
      routes.delete(source);
      try { source.disconnect(sink); } catch { /* already disconnected */ }
    };
    routes.set(source, detach);
    detachCalls.set(source, 0);
    return detach;
  };
  return { routes, detachCalls, connectEffect };
}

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
  const effects = createPitchedEffects(audio, () => () => {});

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
  const effects = createPitchedEffects(audio, () => () => {});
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
  const effects = createPitchedEffects(audio, () => () => {});
  expect(fetchSample).not.toHaveBeenCalled();

  await effects.prepare('electric-guitar-note');
  const paths = fetchSample.mock.calls.map(([url]) => url.pathname);
  expect(paths).toHaveLength(count);
  expect(paths.every((path) => path.startsWith(`/arcade/instrument-samples/geoffs-guitar-di/${tier}/`) && path.endsWith(`.${format}`))).toBe(true);
  expect(paths[0]).toMatch(`/40.${format}`);
  expect(paths.at(-1)).toMatch(`/72.${format}`);
});

it('hears piano and guitar notes again after a pause and a cut, and nothing while paused', () => {
  const { audio, context } = withAmp(createTestAudio());
  const engine = createEngine(audio);
  const note = (kind: (typeof KINDS)[number]) => {
    engine.effect(kind, 0, pitchOf(kind));
    return measure(context.run(0.3)[0]).peak;
  };
  for (const kind of KINDS) expect(note(kind), kind).toBeGreaterThan(0.1);

  engine.pause();
  context.run(0.5);
  expect(measure(context.run(0.2)[0]).peak).toBe(0);
  engine.play();
  for (const kind of KINDS) expect(note(kind), kind).toBeGreaterThan(0.1);

  engine.pause(true);
  expect(measure(context.run(0.2)[0]).peak).toBe(0);
  engine.play();
  for (const kind of KINDS) expect(note(kind), kind).toBeGreaterThan(0.1);
  engine.note?.('piano-note', 64);
  expect(measure(context.run(0.3)[0]).peak).toBeGreaterThan(0.1);
});

it('leaves no route behind after 200 notes, nor after releaseInstrument', () => {
  const { audio, context } = withAmp(createTestAudio());
  const engine = createEngine(audio);
  const bare = context.nodes;
  for (const kind of KINDS) engine.effect(kind, 0, pitchOf(kind));
  context.run(6, true);
  const shared = context.nodes;
  expect(shared).toBeGreaterThan(bare);
  expect(context.sources.size).toBe(0);

  for (let i = 0; i < 200; i++) {
    const kind = KINDS[i % KINDS.length];
    engine.effect(kind, 0, pitchOf(kind));
    if (i % 8 === 7) context.run(0.05);
  }
  context.run(6, true);
  expect(engine.voices).toBe(0);
  expect(context.sources.size).toBe(0);
  expect(context.nodes).toBe(shared);

  engine.releaseInstrument?.();
  expect(context.nodes).toBe(bare);
  engine.effect('piano-note', 0, 64);
  expect(measure(context.run(0.3)[0]).peak).toBeGreaterThan(0.1);
  context.run(6, true);
  engine.releaseInstrument?.();
  expect(context.nodes).toBe(bare);
});

it('makes a second engine on the same context play, once the first instrument is released', () => {
  const { audio, context } = withAmp(createTestAudio());
  const first = createEngine(audio);
  const bare = context.nodes;
  first.effect('piano-note', 0, 64);
  expect(measure(context.run(0.3)[0]).peak).toBeGreaterThan(0.1);
  context.run(6, true);
  first.releaseInstrument?.();
  expect(context.nodes).toBe(bare);

  const second = createEngine(audio);
  const twoEngines = context.nodes;
  expect(twoEngines).toBeGreaterThan(bare);
  for (const kind of KINDS) {
    second.effect(kind, 0, pitchOf(kind));
    const peak = measure(context.run(0.3)[0]).peak;
    expect(peak, kind).toBeGreaterThan(0.1);
    expect(peak, kind).toBeLessThanOrEqual(CEILING + 1e-6);
  }
  context.run(6, true);
  expect(context.sources.size).toBe(0);
  second.releaseInstrument?.();
  expect(context.nodes).toBe(twoEngines);
});

it('detaches each shared output it drops, on a cut and on unload, and makes none per note', () => {
  const { audio, context } = withAmp(createTestAudio());
  const { routes, detachCalls, connectEffect } = countingRoutes(audio);
  const effects = createPitchedEffects(audio, connectEffect);
  effects.strike('piano-note', 60, 0);
  effects.strike('guitar-note', 55, 0);
  expect(routes.size).toBe(2);
  effects.strike('electric-guitar-note', 55, 0);
  expect(routes.size).toBe(3);
  expect([...detachCalls.values()].every((calls) => calls === 0)).toBe(true);
  for (let i = 0; i < 200; i++) effects.strike('piano-note', 60, 0);
  expect(routes.size).toBe(3);
  expect(detachCalls.size).toBe(3);

  effects.stop(true);
  expect(routes.size).toBe(0);
  expect([...detachCalls.values()].every((calls) => calls === 1)).toBe(true);
  effects.strike('piano-note', 60, 0);
  expect(routes.size).toBe(2);
  expect([...detachCalls.values()].slice(3).every((calls) => calls === 0)).toBe(true);
  effects.unload();
  expect(routes.size).toBe(0);
  expect([...detachCalls.values()].every((calls) => calls === 1)).toBe(true);
  effects.strike('guitar-note', 55, 0);
  effects.strike('electric-guitar-note', 55, 0);
  expect(routes.size).toBe(3);
  expect(detachCalls.size).toBe(8);
  expect([...detachCalls.values()].slice(5).every((calls) => calls === 0)).toBe(true);
  context.run(6, true);
});

it.each([...KINDS])('keeps the plain fade when leaving during a %s note, and leaves no route after it', (kind) => {
  vi.useFakeTimers();
  const { audio, context } = withAmp(createTestAudio());
  const { routes, detachCalls, connectEffect } = countingRoutes(audio, true);
  const effects = createPitchedEffects(audio, connectEffect);
  effects.strike(kind, pitchOf(kind), 0);
  expect(measure(context.run(0.12)[0]).peak).toBeGreaterThan(0.1);
  const shared = routes.size;
  expect(shared).toBe(kind === 'electric-guitar-note' ? 1 : 2);

  effects.stop();
  effects.unload();
  expect(routes.size).toBe(shared);
  expect([...detachCalls.values()].every((calls) => calls === 0)).toBe(true);
  const tail = context.run(0.05)[0];
  expect(measure(tail).peak).toBeGreaterThan(0.05);
  const half = tail.length / 2;
  expect(measure(tail.slice(half)).peak).toBeLessThan(measure(tail.slice(0, half)).peak);

  vi.advanceTimersByTime(60);
  expect(routes.size).toBe(0);
  expect([...detachCalls.values()].every((calls) => calls === 1)).toBe(true);
  expect(measure(context.run(0.1)[0]).peak).toBe(0);
});

it('hears a new note asked during the delay after leaving, and does not detach its new outputs', () => {
  vi.useFakeTimers();
  const { audio, context } = withAmp(createTestAudio());
  const { routes, detachCalls, connectEffect } = countingRoutes(audio, true);
  const effects = createPitchedEffects(audio, connectEffect);
  effects.strike('piano-note', 64, 0);
  expect(measure(context.run(0.12)[0]).peak).toBeGreaterThan(0.1);
  effects.stop();
  effects.unload();
  const old = [...routes.keys()];
  expect(old).toHaveLength(2);

  effects.strike('piano-note', 64, 0);
  const fresh = [...routes.keys()].filter((node) => !old.includes(node));
  expect(fresh).toHaveLength(2);
  expect(routes.size).toBe(4);
  context.run(0.05);
  expect(measure(context.run(0.12)[0]).peak).toBeGreaterThan(0.1);

  vi.advanceTimersByTime(60);
  expect(old.map((node) => detachCalls.get(node))).toEqual([1, 1]);
  expect(fresh.map((node) => detachCalls.get(node))).toEqual([0, 0]);
  expect(routes.size).toBe(2);
  expect(measure(context.run(0.12)[0]).peak).toBeGreaterThan(0.1);

  effects.unload();
  expect(routes.size).toBe(0);
  expect(fresh.map((node) => detachCalls.get(node))).toEqual([1, 1]);
  expect(old.map((node) => detachCalls.get(node))).toEqual([1, 1]);
});

it('detaches after the delay without error when the context closes during it', () => {
  vi.useFakeTimers();
  const { audio, context } = withAmp(createTestAudio());
  const { routes, detachCalls, connectEffect } = countingRoutes(audio, true);
  const effects = createPitchedEffects(audio, connectEffect);
  effects.strike('piano-note', 64, 0);
  context.run(0.12);
  effects.stop();
  effects.unload();
  expect(routes.size).toBe(2);
  expect([...detachCalls.values()].every((calls) => calls === 0)).toBe(true);

  context.state = 'closed';
  expect(() => vi.advanceTimersByTime(60)).not.toThrow();
  expect(routes.size).toBe(0);
  expect([...detachCalls.values()].every((calls) => calls === 1)).toBe(true);
});
