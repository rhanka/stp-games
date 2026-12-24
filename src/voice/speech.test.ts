// A recorded sentence, and the device in its place: what plays, what is asked for, and what stops.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSpeech, LATE, type Recordings, type Sentence } from './speech';

const A = 'a'.repeat(16);
const B = 'b'.repeat(16);
const LIST: Recordings = { version: 1, voices: { douce: { 'Regarde.': A }, claire: { 'Regarde.': B } } };
const FRENCH = { lang: 'fr-FR', localService: true } as SpeechSynthesisVoice;

class Utterance { onstart?: () => void; onend?: () => void; onerror?: () => void; constructor(readonly text: string) {} }
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open({ list = async () => LIST, file, wanted, state = 'running', device = true }: {
  list?: () => Promise<Recordings>; file?: (name: string, signal: AbortSignal) => Promise<ArrayBuffer>; wanted?: string; state?: string; device?: boolean;
} = {}) {
  const log: string[] = [];
  const said: Utterance[] = [];
  const asked: { name: string; signal: AbortSignal }[] = [];
  const source = { buffer: null, onended: null as (() => void) | null, connect() {}, disconnect() {}, start: () => log.push('play'), stop: () => log.push('stop') };
  const context = { state, destination: {}, decodeAudioData: async () => ({}), createBufferSource: () => source } as unknown as AudioContext;
  const speech = createSpeech({
    lang: 'fr',
    device: device ? { speaking: false, pending: false, getVoices: () => [FRENCH], speak: (one: Utterance) => { said.push(one); log.push('device'); }, cancel: () => log.push('device stop') } as unknown as SpeechSynthesis : undefined,
    recorded: {
      list, wanted, place: { hold: () => { log.push('hold'); return context; }, release: () => { log.push('release'); } },
      file: (name, signal) => { asked.push({ name, signal }); return file ? file(name, signal) : Promise.resolve(new ArrayBuffer(1)); },
    },
  })!;
  const changed = vi.fn();
  speech.addEventListener('voiceschanged', changed);
  await vi.advanceTimersByTimeAsync(0);
  const say = (text: string) => {
    const tell = (what: string) => () => { log.push(what); };
    const sentence: Sentence = { text, rate: 1, voice: speech.getVoices()[0], onstart: tell('start'), onend: tell('end'), onerror: tell('error') };
    speech.speak(sentence);
  };
  return { speech, log, said, asked, source, changed, say };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

it('asks for a recorded sentence when it is said, and not before, and plays it in the sound of the page', async () => {
  const { speech, log, said, asked, source, say } = await open();
  expect(asked).toEqual([]);
  say('Regarde.');
  expect(log).toEqual(['hold']); // inside the gesture
  expect(speech.speaking).toBe(true);
  await settle();
  expect([asked.map(({ name }) => name), log, said]).toEqual([[A], ['hold', 'play', 'start'], []]);
  source.onended!();
  expect(log.slice(3)).toEqual(['release', 'end']);
  expect(speech.speaking).toBe(false);
  await vi.advanceTimersByTimeAsync(LATE * 2);
  expect(said).toEqual([]);
});

it('plays the voice that is wanted', async () => {
  const { asked, say } = await open({ wanted: 'claire' });
  say('Regarde.');
  expect(asked[0].name).toBe(B);
});

it('leaves the other sentences to the device, at once', async () => {
  const { log, asked, say } = await open();
  say('Touche.');
  expect([log, asked]).toEqual([['device'], []]);
});

it.each([
  ['the file is missing', { file: async () => { throw new Error('404'); } }, 0],
  ['the file is late', { file: () => new Promise<ArrayBuffer>(() => {}) }, LATE],
  ['the sound of the page does not run', { state: 'suspended' }, 0],
])('lets the device speak once when %s', async (_, init, wait) => {
  const { log, said, asked, say } = await open(init);
  say('Regarde.');
  await vi.advanceTimersByTimeAsync(wait);
  await settle();
  expect(log).toEqual(['hold', 'release', 'device']);
  expect(asked[0].signal.aborted).toBe(true);
  said[0].onstart!();
  said[0].onend!();
  await vi.advanceTimersByTimeAsync(LATE * 2);
  expect(log.slice(3)).toEqual(['start', 'end']);
});

it('stops a recording that plays, and one that is still on its way, and tells nothing more', async () => {
  const playing = await open();
  playing.say('Regarde.');
  await settle();
  playing.speech.cancel();
  expect(playing.log.slice(3)).toEqual(['release', 'stop']);
  expect([playing.source.onended, playing.speech.speaking]).toEqual([null, false]);

  const waiting = await open();
  waiting.say('Regarde.');
  waiting.speech.cancel();
  await vi.advanceTimersByTimeAsync(LATE * 2);
  expect(waiting.log).toEqual(['hold', 'release']);
});

it('speaks where the device has no voice at all, once the list is there', async () => {
  const { speech, log, changed, say } = await open({ device: false });
  expect([changed.mock.calls.length, speech.getVoices().map(({ lang }) => lang)]).toEqual([1, ['fr']]);
  say('Regarde.');
  await settle();
  expect(log).toEqual(['hold', 'play', 'start']);
  speech.cancel();
  log.length = 0;
  say('Touche.');
  expect(log).toEqual(['error']);
});

it('takes no list that is missing, damaged or strange', async () => {
  for (const list of [async () => { throw new Error('404'); }, async () => ({}) as Recordings, async () => ({ version: 2 }) as unknown as Recordings, async () => ({ version: 1, voices: { a: { 'Regarde.': '../x' } } }) as Recordings]) {
    const { log, changed, say } = await open({ list });
    say('Regarde.');
    expect([log, changed.mock.calls.length]).toEqual([['device'], 0]);
  }
  expect(createSpeech({ lang: 'fr', device: undefined })).toBeUndefined();
});
