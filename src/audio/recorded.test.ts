import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTestAudio, measure } from '@sentropic/sound/testing';
import { createEngine } from './door';
import { createRecorded } from './recorded';
import * as recordedPlayer from './recorded-file';
import { stampFingerprint } from './recorded-fixture';
import { isRecorded, RECORDED_IDS, type RecordedId } from './recorded-ids';
import { RECORDED_LOOPS } from './recorded-loops';
import { scoreOf, WORLDS } from './worlds/testing';

/** A source of the test context, with the times its start and stop were given. */
type TestSource = AudioBufferSourceNode & { startsAt: number; stopsAt: number };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

const IDS = Object.keys(RECORDED_LOOPS) as RecordedId[];
const FIRST = IDS[0];
const entry = RECORDED_LOOPS[FIRST];

/** A decoded buffer of the length the data file says, filled with `value`, as the loader would give it. */
function fakeBuffer(audio: AudioContext, value = 0, id: RecordedId = FIRST) {
  const one = RECORDED_LOOPS[id];
  const buffer = audio.createBuffer(1, one.samples, one.rate);
  buffer.getChannelData(0).fill(value);
  stampFingerprint(buffer, id, one.loopStart);
  return buffer;
}

/** The loader that gives `buffer`, and the files it was asked for. */
function loaderOf(buffer: AudioBuffer, asked: string[] = []) {
  return Object.assign(async (file: string) => { asked.push(file); return buffer; }, { asked });
}

/** Starts a piece and lets its load finish. */
function loopOf(buffer: AudioBuffer) {
  return { buffer, loopStart: entry.loopStart / entry.rate, loopEnd: entry.loopEnd / entry.rate, gain: entry.gain };
}

async function opened(audio: AudioContext) {
  const recorded = createRecorded(audio);
  recorded.open(loopOf(fakeBuffer(audio)));
  await vi.advanceTimersByTimeAsync(0);
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  return recorded;
}

/** The calls of `start` on every source the context made, as [when, offset]. */
function startsOf(audio: AudioContext) {
  const starts: [number, number?][] = [];
  const create = audio.createBufferSource.bind(audio);
  vi.spyOn(audio, 'createBufferSource').mockImplementation(() => {
    const source = create();
    const start = source.start.bind(source);
    source.start = (when?: number, offset?: number) => { starts.push([when ?? 0, offset]); return start(when); };
    return source;
  });
  return starts;
}

it('names only recorded ids, and them all', () => {
  expect([...RECORDED_IDS].sort()).toEqual([...IDS].sort());
  for (const id of IDS) expect(isRecorded(id)).toBe(true);
  expect(isRecorded('fanfare')).toBe(false);
  expect(isRecorded('')).toBe(false);
});

it('loops the decoded buffer between the measured points', async () => {
  const { context, audio } = createTestAudio();
  const starts = startsOf(audio);
  const recorded = await opened(audio);
  expect(starts.length).toBe(1);
  const [when, offset] = starts[0];
  expect(when).toBeGreaterThanOrEqual(context.currentTime);
  // The lead-in silence of the encoder is never played: the source starts at the loop start.
  expect(offset).toBeCloseTo(entry.loopStart / entry.rate, 6);
  const source = [...context.sources][0] as unknown as TestSource;
  expect(source.loop).toBe(true);
  expect(source.loopStart).toBeCloseTo(entry.loopStart / entry.rate, 6);
  expect(source.loopEnd).toBeCloseTo(entry.loopEnd / entry.rate, 6);
  expect(recorded.playing).toBe(true);
  expect(recorded.voices).toBe(1);
});

it('refuses a file without the start fingerprint, and says so', async () => {
  const { audio } = createTestAudio();
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const wrong = audio.createBuffer(1, entry.samples + 4096, entry.rate);
  const engine = createEngine(audio, scoreOf, async () => wrong);
  engine.open(FIRST);
  engine.play();
  await vi.advanceTimersByTimeAsync(0);
  expect(warned).toHaveBeenCalledWith('The music cannot be loaded.', expect.any(Error));
  expect(engine.voices).toBe(0);
});

it('keeps the place in the loop over a pause, and starts from the loop start after a close', async () => {
  const { context, audio } = createTestAudio();
  const starts = startsOf(audio);
  const recorded = await opened(audio);
  const loopStart = entry.loopStart / entry.rate;
  const loopSeconds = (entry.loopEnd - entry.loopStart) / entry.rate;
  const [firstAt, firstOffset] = starts[0];
  expect(firstOffset).toBeCloseTo(loopStart, 6);
  context.run(2);
  const paused = context.currentTime;
  recorded.pause();
  expect(recorded.playing).toBe(false);
  // The pause fades over 0.24 s and stops the source then, as the package's mixer does.
  const stopped = [...context.sources].at(-1) as unknown as TestSource;
  expect(stopped.stopsAt).toBeCloseTo(paused + 0.24, 6);
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  expect(starts.length).toBe(2);
  // The place is where the source had reached when the pause came.
  expect(starts[1][1]).toBeCloseTo(firstOffset! + (paused - firstAt), 3);
  // Round and round: past the end of the loop, the place wraps into it, counted from the resume.
  context.run(loopSeconds);
  const again = context.currentTime;
  recorded.pause();
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  const [resumedAt, resumedOffset] = starts[1];
  const into = (resumedOffset! - loopStart + (again - resumedAt)) % loopSeconds;
  expect(starts[2][1]).toBeCloseTo(loopStart + into, 3);
  // A close releases the buffer: play alone restarts nothing, and the next open starts from the loop start.
  recorded.close();
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  expect(starts.length).toBe(3);
  expect(recorded.voices).toBe(1);
  recorded.open(loopOf(fakeBuffer(audio)));
  await vi.advanceTimersByTimeAsync(0);
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  expect(starts[3][1]).toBeCloseTo(loopStart, 6);
});

it('cuts at once when the page is leaving, and stops at once when the context is not running', async () => {
  const { context, audio } = createTestAudio();
  const recorded = await opened(audio);
  context.run(0.05);
  recorded.pause(true);
  const source = [...context.sources].at(-1) as unknown as TestSource;
  expect(source.stopsAt).toBeCloseTo(context.currentTime + 0.012, 6);
  recorded.play();
  await vi.advanceTimersByTimeAsync(0);
  context.state = 'suspended';
  const now = context.currentTime;
  recorded.pause();
  expect(source.stopsAt).toBeCloseTo(now, 6);
  expect(recorded.voices).toBe(0);
});

it('lowers the music under an effect that ducks, with the same share and time, and not under the others', async () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, scoreOf, loaderOf(fakeBuffer(audio, 0.05)));
  engine.open(FIRST);
  await vi.advanceTimersByTimeAsync(0);
  engine.setVolumes(1, 1);
  engine.play();
  context.run(0.5); // the fade in and the volumes are settled
  const heard = () => measure(context.run(0.1)[0]).level;
  const plain = heard();
  expect(plain).toBeGreaterThan(-60);
  engine.effect('flip'); // no duck in effects.ts
  expect(heard()).toBeCloseTo(plain, 1);
  engine.effect('pickup'); // duck: 0.6
  const under = heard();
  expect(under).toBeLessThan(plain - 3);
  expect(under).toBeGreaterThan(plain - 6); // the share is 0.6, about -4.4 dB
  context.run(1); // and the music comes back
  expect(heard()).toBeCloseTo(plain, 1);
  engine.effect('pickup', 0, undefined, 0); // a touch: force 0 leaves the whole share
  expect(heard()).toBeCloseTo(plain, 1);
  engine.setVolumes(1, 0);
  engine.effect('pickup', Infinity);
  expect(heard()).toBeCloseTo(plain, 1);
});

it('follows the music volume, and is silent when it is at zero', async () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, scoreOf, loaderOf(fakeBuffer(audio, 0.05)));
  engine.open(FIRST);
  await vi.advanceTimersByTimeAsync(0);
  engine.setVolumes(1, 1);
  engine.play();
  context.run(0.5);
  const full = measure(context.run(0.1)[0]).level;
  engine.setVolumes(0.5, 1);
  context.run(0.2);
  const half = measure(context.run(0.1)[0]).level;
  expect(half).toBeLessThan(full - 5);
  expect(half).toBeGreaterThan(full - 8);
  engine.setVolumes(0, 1);
  context.run(0.2);
  expect(measure(context.run(0.1)[0]).peak).toBeLessThan(1e-4);
});

it('ends with a short fade and lets the engine play the effect of a round without music', async () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, scoreOf, loaderOf(fakeBuffer(audio, 0.05)));
  engine.open(FIRST);
  await vi.advanceTimersByTimeAsync(3000); // the effects of the engine are made, as in a round that has begun
  engine.play();
  context.run(0.5);
  const source = [...context.sources].at(-1) as unknown as TestSource; // the recorded source, alone yet
  engine.end('won');
  // The engine's win effect follows the recording fade on the audio clock.
  expect(source.stopsAt).toBeCloseTo(context.currentTime + 0.4, 6);
  const ending = [...context.sources].at(-1) as unknown as TestSource;
  expect(ending.startsAt).toBeCloseTo(source.stopsAt, 6);
  expect(engine.voices).toBeGreaterThanOrEqual(1);
  const heard = measure(context.run(0.3)[0]).level;
  expect(heard).toBeGreaterThan(-60);
  context.run(3);
  expect(engine.voices).toBe(0);
  expect([...context.sources].length).toBe(0);
});

it('goes from a recorded loop to a score world and back', async () => {
  const { context, audio } = createTestAudio();
  const starts = startsOf(audio);
  const engine = createEngine(audio, scoreOf, loaderOf(fakeBuffer(audio, 0.05)));
  engine.open(FIRST);
  await vi.advanceTimersByTimeAsync(0);
  engine.play();
  context.run(0.5);
  engine.open('fanfare');
  await vi.advanceTimersByTimeAsync(3000); // the score is made
  context.run(0.5);
  // The recorded source was released with the 0.4 s hush of a change of music.
  const first = starts[0][0];
  expect(first).toBeLessThan(context.currentTime);
  engine.open(FIRST);
  await vi.advanceTimersByTimeAsync(0);
  engine.play();
  await vi.advanceTimersByTimeAsync(0);
  // Back to the loop, from its start: a change of music does not keep the place.
  const offsets = starts.map(([, offset]) => offset).filter((offset) => offset !== undefined);
  expect(offsets.at(-1)).toBeCloseTo(entry.loopStart / entry.rate, 6);
  engine.close();
  context.run(1);
  expect([...context.sources].length).toBe(0);
});

it('fades the previous table and starts the next table at its own loop start', async () => {
  const { context, audio } = createTestAudio();
  const entries = [FIRST, 'odyssee'] as const;
  const buffers = new Map<string, AudioBuffer>(entries.map((id) => [RECORDED_LOOPS[id].file, fakeBuffer(audio, 0.05, id)]));
  const engine = createEngine(audio, scoreOf, async (file) => buffers.get(file)!);
  engine.open(FIRST);
  engine.play();
  await vi.advanceTimersByTimeAsync(0);
  context.run(0.5);
  const first = [...context.sources][0] as unknown as TestSource;

  engine.open('odyssee');
  await vi.advanceTimersByTimeAsync(0);
  expect(first.stopsAt).toBeCloseTo(context.currentTime + 0.4, 6);
  context.run(0.45);
  const remaining = [...context.sources] as unknown as TestSource[];
  expect(remaining).toHaveLength(1);
  expect(remaining[0].buffer).toBe(buffers.get(RECORDED_LOOPS.odyssee.file));
  expect(remaining[0].loopStart).toBeCloseTo(RECORDED_LOOPS.odyssee.loopStart / RECORDED_LOOPS.odyssee.rate, 6);
});

it('plays the fallback world when the file does not come, and tells no beat for a loop that plays', async () => {
  const { context, audio } = createTestAudio();
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const run = async (seconds: number) => {
    for (let i = 0; i < seconds / 0.05; i++) { context.run(0.05); await vi.advanceTimersByTimeAsync(50); }
  };
  // The file does not come: the fanfare of the data file plays instead, with its beat.
  let fail!: (error: Error) => void;
  const offline = createEngine(audio, scoreOf, () => new Promise((_resolve, reject) => { fail = reject; }));
  offline.open(FIRST);
  offline.play();
  await vi.dynamicImportSettled();
  fail(new Error('offline'));
  await vi.advanceTimersByTimeAsync(3000);
  await run(1);
  expect(warned).toHaveBeenCalled();
  expect(offline.beat).not.toBeNull();
  expect(offline.voices).toBeGreaterThan(0);
  // A loop that plays tells no beat: it has no bar grid, and the game keeps its own clock.
  const { context: other, audio: device } = createTestAudio();
  const playing = createEngine(device, scoreOf, loaderOf(fakeBuffer(device)));
  playing.open(FIRST);
  await vi.advanceTimersByTimeAsync(0);
  playing.play();
  await vi.advanceTimersByTimeAsync(0);
  for (let i = 0; i < 20; i++) { other.run(0.05); await vi.advanceTimersByTimeAsync(50); }
  expect(playing.beat).toBeNull();
  expect(playing.voices).toBeGreaterThanOrEqual(1);
});

it('only asks for the current table and ignores loads rejected after a change or end', async () => {
  const { audio } = createTestAudio();
  const worlds = vi.fn(scoreOf);
  const pending: { file: string; signal: AbortSignal; fail: (error: Error) => void }[] = [];
  const engine = createEngine(audio, worlds, (file, signal) => new Promise((_resolve, fail) => {
    pending.push({ file, signal, fail });
  }));
  expect(pending).toEqual([]);
  engine.open('fanfare');
  await vi.advanceTimersByTimeAsync(0);
  expect(pending).toEqual([]);
  engine.open(FIRST);
  engine.play();
  await vi.dynamicImportSettled();
  engine.open('odyssee');
  await vi.dynamicImportSettled();
  expect(pending.map(({ file }) => file)).toEqual([entry.file, RECORDED_LOOPS.odyssee.file]);
  expect(pending[0].signal.aborted).toBe(true);
  expect(pending[1].signal.aborted).toBe(false);
  pending[0].fail(new Error('stale'));
  await vi.advanceTimersByTimeAsync(0);
  engine.end('lost');
  expect(pending[1].signal.aborted).toBe(true);
  pending[1].fail(new Error('ended'));
  await vi.advanceTimersByTimeAsync(3000);
  expect(worlds.mock.calls).toEqual([['fanfare']]);
  expect(engine.beat).toBeNull();
});

function pendingPlayer() {
  let resolve!: (player: typeof recordedPlayer) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<typeof recordedPlayer>((yes, no) => { resolve = yes; reject = no; });
  return { load: vi.fn(() => promise), resolve, reject };
}

it('keeps the latest volumes and cut while the player is loading, without replaying ducks', async () => {
  const { audio, context } = createTestAudio();
  const player = pendingPlayer();
  const buffer = fakeBuffer(audio, 0.05);
  const load = loaderOf(buffer);
  const recorded = createRecorded(audio);
  const duck = vi.spyOn(recorded, 'duck');
  const engine = createEngine(audio, scoreOf, load, player.load);
  engine.open('fanfare');
  expect(player.load).not.toHaveBeenCalled();
  engine.setVolumes(0.5, 1);
  engine.open(FIRST);
  engine.play();
  engine.effect('pickup', 0.5);
  engine.setVolumes(0, 0);
  engine.pause(true);
  expect(player.load).toHaveBeenCalledOnce();
  expect(load.asked).toEqual([]);
  player.resolve({
    ...recordedPlayer,
    openRecording(context, id, signal, load, state) {
      state.player = recorded;
      return recordedPlayer.openRecording(context, id, signal, load, state);
    },
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(load.asked).toEqual([entry.file]);
  expect(recorded.voices).toBe(0);
  engine.play();
  expect(recorded.playing).toBe(true);
  expect(measure(context.run(0.2)[0]).peak).toBeLessThan(1e-4);
  engine.effect('pickup');
  expect(duck).not.toHaveBeenCalled();
  engine.setVolumes(1, 1);
  engine.effect('pickup');
  expect(duck).toHaveBeenCalledOnce();
});

it('opens only the last table selected while the player is loading', async () => {
  const { audio, context } = createTestAudio();
  const player = pendingPlayer();
  const load = loaderOf(fakeBuffer(audio, 0.05, 'odyssee'));
  const engine = createEngine(audio, scoreOf, load, player.load);
  engine.open(FIRST);
  engine.play();
  engine.pause();
  engine.open('odyssee');
  engine.play();
  player.resolve(recordedPlayer);
  await vi.advanceTimersByTimeAsync(0);
  expect(load.asked).toEqual([RECORDED_LOOPS.odyssee.file]);
  expect([...context.sources]).toHaveLength(1);
  expect(engine.voices).toBe(1);
});

it.each(['end', 'close', 'score'] as const)('cancels a pending player on %s', async (action) => {
  const { audio } = createTestAudio();
  const player = pendingPlayer();
  const worlds = vi.fn(scoreOf);
  const load = vi.fn();
  const engine = createEngine(audio, worlds, load, player.load);
  engine.open(FIRST);
  engine.play();
  if (action === 'end') engine.end('won');
  else if (action === 'close') engine.close();
  else engine.open('horloge');
  if (action === 'end') player.reject(new Error('stale import'));
  else player.resolve(recordedPlayer);
  await vi.advanceTimersByTimeAsync(0);
  expect(load).not.toHaveBeenCalled();
  expect(worlds.mock.calls).toEqual(action === 'score' ? [['horloge']] : []);
});

it('plays the fanfare when the player module does not load', async () => {
  const { audio, context } = createTestAudio();
  const player = pendingPlayer();
  const worlds = vi.fn(scoreOf);
  const load = vi.fn();
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const engine = createEngine(audio, worlds, load, player.load);
  engine.open(FIRST);
  engine.play();
  player.reject(new Error('missing player chunk'));
  await vi.advanceTimersByTimeAsync(3000);
  context.run(0.5);
  expect(warned).toHaveBeenCalledOnce();
  expect(load).not.toHaveBeenCalled();
  expect(worlds.mock.calls).toEqual([['fanfare']]);
  expect(engine.beat).not.toBeNull();
});

it('pauses before a recording starts and resumes from the first sample of the loop', async () => {
  const { audio } = createTestAudio();
  const starts = startsOf(audio);
  const recorded = await opened(audio);
  recorded.pause(true);
  recorded.play();
  expect(starts[1][1]).toBeCloseTo(loopOf(fakeBuffer(audio)).loopStart, 6);
});

// The data file against the shipped files, without a browser: an MP3 frame walk counts the samples
// carried by the MP3 frames. The runtime independently aligns the decoded buffer.
const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];

function framesOf(data: Buffer) {
  let at = 0;
  if (data.toString('latin1', 0, 3) === 'ID3') {
    const size = ((data[6] & 0x7f) << 21) | ((data[7] & 0x7f) << 14) | ((data[8] & 0x7f) << 7) | (data[9] & 0x7f);
    at = 10 + size;
  }
  let frames = 0, rate = 0, kbps = 0;
  while (at + 4 <= data.length) {
    const head = data.readUInt32BE(at);
    expect(head >>> 21, `frame sync at ${at}`).toBe(0x7ff);
    expect((head >>> 19) & 3, 'MPEG version').toBe(3);
    expect((head >>> 17) & 3, 'layer').toBe(1);
    kbps = BITRATES[(head >>> 12) & 15];
    rate = RATES[(head >>> 10) & 3];
    at += Math.floor((144 * kbps * 1000) / rate) + ((head >>> 9) & 1);
    frames++;
  }
  expect(at, 'trailing bytes').toBe(data.length);
  return { samples: frames * 1152, rate, kbps };
}

it('gives loop points that match the shipped files, sample for sample', () => {
  for (const id of IDS) {
    const one = RECORDED_LOOPS[id];
    const data = readFileSync(join(import.meta.dirname, '../../public', one.file));
    const counted = framesOf(data);
    expect(one.integrity).toBe(`sha256-${createHash('sha256').update(data).digest('base64')}`);
    expect(counted.samples, `${id} decoded samples`).toBe(one.samples);
    expect(counted.rate, `${id} rate`).toBe(one.rate);
    expect(counted.kbps, `${id} bitrate`).toBe(112);
    expect(one.loopStart).toBeGreaterThanOrEqual(0);
    expect(one.loopEnd).toBeGreaterThan(one.loopStart);
    expect(one.loopEnd).toBeLessThanOrEqual(one.samples);
    expect(one.gain).toBeGreaterThan(0);
    expect(one.gain).toBeLessThanOrEqual(1);
    expect(one.lufs).toBeGreaterThan(-16);
    expect(one.lufs).toBeLessThan(-13);
    expect(Object.hasOwn(WORLDS, one.fallback), `${id} fallback`).toBe(true);
  }
});

it('counts retiring sources and cuts them before their scheduled stops', async () => {
  const { context, audio } = createTestAudio();
  const recorded = await opened(audio);
  context.run(0.05);
  const old = [...context.sources][0] as unknown as TestSource;
  recorded.pause();
  expect(recorded.voices).toBe(1);
  recorded.play();
  expect(recorded.voices).toBe(2);
  recorded.pause(true);
  expect(old.stopsAt).toBe(context.currentTime);
  expect(recorded.voices).toBe(0);
  recorded.play();
  context.run(0.05);
  recorded.close(0.4);
  expect(recorded.voices).toBe(1);
  recorded.close(0);
  expect(recorded.voices).toBe(0);
});

it('routes to the supplied node and disconnects its chain on disposal', async () => {
  const { context, audio } = createTestAudio();
  const output = audio.createGain();
  const ceiling = audio.createWaveShaper();
  vi.spyOn(audio, 'createWaveShaper').mockReturnValue(ceiling);
  const connect = vi.spyOn(ceiling, 'connect');
  const disconnect = vi.spyOn(ceiling, 'disconnect');
  const recorded = createRecorded(audio, output);
  recorded.open(loopOf(fakeBuffer(audio, 0.05)));
  recorded.play();
  expect(connect).toHaveBeenCalledWith(output);
  expect(measure(context.run(0.1)[0]).peak).toBe(0);
  recorded.dispose();
  recorded.dispose();
  recorded.play();
  expect(recorded.voices).toBe(0);
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('normalizes default and oversized bounds and rejects invalid ones', () => {
  const { context, audio } = createTestAudio();
  const recorded = createRecorded(audio);
  const buffer = audio.createBuffer(1, 4410, 44100);
  const loop = { buffer, gain: 1, loopStart: -1, loopEnd: 0 };
  const starts = startsOf(audio);
  recorded.open(loop);
  recorded.play();
  expect(starts[0][1]).toBe(0);
  expect(([...context.sources][0] as unknown as TestSource).loopEnd).toBe(buffer.duration);
  context.run(0.2);
  recorded.pause();
  recorded.play();
  expect(starts[1][1]).toBeCloseTo(0.08);
  recorded.open({ ...loop, loopEnd: 10 });
  recorded.play();
  expect(([...context.sources].at(-1) as unknown as TestSource).loopEnd).toBe(buffer.duration);
  for (const end of [-1, NaN, Infinity, 0.02]) {
    expect(() => recorded.open({ ...loop, loopStart: 0.03, loopEnd: end })).toThrow(RangeError);
  }
});

it('applies a suspended mute before playback resumes', async () => {
  const { context, audio } = createTestAudio();
  const recorded = await opened(audio);
  context.run(0.05);
  recorded.pause();
  context.state = 'suspended';
  recorded.setVolume(0);
  context.state = 'running';
  recorded.setVolume(0);
  recorded.play();
  expect(measure(context.run(0.1)[0]).peak).toBe(0);
});

it('holds the fade-in gain when pausing during the ramp', async () => {
  const { context, audio } = createTestAudio();
  const create = audio.createGain.bind(audio);
  const gains: GainNode[] = [];
  vi.spyOn(audio, 'createGain').mockImplementation(() => {
    const gain = create();
    gains.push(gain);
    return gain;
  });
  const recorded = await opened(audio);
  const param = gains.at(-1)!.gain;
  const anchor = vi.spyOn(param, 'setValueAtTime');
  context.run(0.025);
  recorded.pause();
  expect(anchor.mock.calls[0][0]).toBeCloseTo(entry.gain * (context.currentTime - 0.02) / 0.015, 6);
});

it('extends a deep duck through a softer overlapping hit and sorts delayed hits', () => {
  const { context, audio } = createTestAudio();
  const create = audio.createGain.bind(audio);
  const gains: GainNode[] = [];
  vi.spyOn(audio, 'createGain').mockImplementation(() => {
    const gain = create();
    gains.push(gain);
    return gain;
  });
  const recorded = createRecorded(audio);
  recorded.open(loopOf(fakeBuffer(audio, 0.05)));
  recorded.play();
  context.run(0.1);
  const duck = gains[1].gain;
  const target = vi.spyOn(duck, 'setTargetAtTime');
  recorded.duck(0.14, 0.8);
  recorded.duck(0.12, 0.35);
  expect(target.mock.calls.slice(2)).toEqual([[0.35, 0.12, 0.006], [1, 0.14 + 0.035, 0.18]]);
  context.run(0.041);
  target.mockClear();
  recorded.duck(-1, 0.6);
  expect(target.mock.calls.every(([share]) => share === 0.35 || share === 1)).toBe(true);
  expect(target.mock.calls.at(-1)?.[1]).toBeCloseTo(context.currentTime + 0.035);
});
