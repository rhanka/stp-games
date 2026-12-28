// The voice with a speech that is made up: when it speaks, what it says, and all that makes it stop.
import { signal } from '@preact/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, InputEvent, Outcome } from '../core/contract';
import { speak as speakLanguage } from '../core/i18n';
import { createSession } from '../core/session';
import { createRecordingPlayer } from '../shell/voice/recorded';
import { spokenFaults } from './check';
import { voicePreferences } from './preferences';
import { type Lang, texts } from './texts';
import { createVoice, NO_LIST, pickVoice, ROUNDS, type Spoken, STORAGE_KEY, type Voice } from './voice';

const START: Spoken = { fr: ['Regarde.', 'Touche.'], en: ['Look.', 'Touch.'] };
const TASK: Spoken = { fr: ['Continue le mot.'], en: ['Go on.'] };
const voiceOf = (lang: string, more: Partial<SpeechSynthesisVoice> = {}) =>
  ({ lang, localService: true, default: false, name: lang, voiceURI: lang, ...more }) as SpeechSynthesisVoice;

class Utterance {
  text: string;
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) { this.text = text; }
}

/** As a browser: one queue for the page, and what is cut tells its end later. */
class FakeSpeech extends EventTarget {
  voices: SpeechSynthesisVoice[] = [];
  queue: Utterance[] = [];
  said: string[] = [];
  /** The most sentences that were ever there at the same time. */
  most = 0;
  /** An iPhone outside a gesture: nothing happens, and nothing is told. */
  deaf = false;
  get speaking() { return this.queue.length > 0; }
  get pending() { return this.queue.length > 1; }
  getVoices = () => this.voices;
  speak(utterance: Utterance) {
    if (this.deaf) return;
    this.queue.push(utterance);
    this.said.push(utterance.text);
    this.most = Math.max(this.most, this.queue.length);
    utterance.onstart?.();
  }
  cancel = vi.fn(() => {
    for (const { onerror } of this.queue.splice(0)) setTimeout(() => onerror?.(), 0);
  });
  pause = vi.fn();
  /** The sentence of now has been said. */
  end() { this.queue.shift()?.onend?.(); }
  give(...voices: SpeechSynthesisVoice[]) {
    this.voices = voices;
    this.dispatchEvent(new Event('voiceschanged'));
  }
}

let speech: FakeSpeech;
let entries: Map<string, string>;
let opened: Voice[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  speech = new FakeSpeech();
  speech.voices = [voiceOf('fr-FR'), voiceOf('en-US')];
  entries = new Map();
});
afterEach(() => {
  opened.forEach((voice) => voice.dispose());
  opened = [];
  voicePreferences.set('voice', 'julien');
  voicePreferences.set('speed', 1);
  speakLanguage('fr');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open({ lang = 'fr' as Lang, api = true, storage = true, task = true, tasks = TASK, recording = undefined as Parameters<typeof createRecordingPlayer>[0] | undefined } = {}) {
  const localStorage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value) };
  const window = Object.assign(new EventTarget(), { speechSynthesis: api ? speech : undefined });
  Object.defineProperty(window, 'localStorage', { get: () => { if (!storage) throw new Error('No storage'); return localStorage; } });
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  speakLanguage(lang);
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  const outcome = signal<Outcome | null>(null);
  const module: GameModule = {
    meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, energy: 'calm', view: { width: 1, height: 1 } },
    create: () => ({ status: signal(''), score: signal(null), outcome, task: task ? () => tasks : undefined, input: () => {}, update: () => {}, render: () => {}, dispose: () => {} }),
  };
  let voice: Voice | null = null;
  const session = createSession(module, { acted: () => voice?.acted() });
  const allowed = signal(true);
  const lowered: boolean[] = [];
  voice = createVoice({ id: 'demo', start: START, session, allowed, lower: (on) => void lowered.push(on), recording: recording && createRecordingPlayer(recording) });
  opened.push(voice);
  /** What the browser does for a finger (`detail` 1), or for a key and a screen reader (0). */
  const start = (detail = 1) => {
    window.dispatchEvent(Object.assign(new Event('click'), { detail }));
    outcome.value = null;
    session.start({});
  };
  return { voice, session, allowed, lowered, start, outcome };
}
const act = (session: ReturnType<typeof open>['session']) => {
  const send = (event: InputEvent) => session.input(event);
  send({ type: 'pointer', phase: 'down', x: 0, y: 0 });
  send({ type: 'pointer', phase: 'up', x: 0, y: 0 });
  send({ type: 'swipe', direction: 'up' }); // the same gesture
};

it('says one sentence after the other, inside the gesture that starts the round, with the same words on the paper', () => {
  const { voice, start, lowered } = open();
  expect(speech.said).toEqual([]);
  start();
  expect(speech.said).toEqual(['Regarde.']); // at once: nothing has been waited for
  expect(voice.paper.value).toEqual(START.fr);
  expect(voice.silent.value).toBe(false);
  expect(lowered).toEqual([true]);
  speech.end();
  expect(speech.said).toEqual(START.fr);
  speech.end();
  expect([lowered, speech.most]).toEqual([[true, false], 1]);
  expect(voice.paper.value).toEqual(START.fr); // until it is touched
  voice.close();
  expect(voice.paper.value).toBeNull();
});

it('does not speak over a screen reader: a round started by a key shows the paper alone, and the button speaks', () => {
  const { voice, start } = open();
  start(0);
  expect([speech.said, voice.paper.value, voice.silent.value]).toEqual([[], START.fr, true]);
  voice.listen();
  expect([speech.said, voice.paper.value, voice.silent.value]).toEqual([TASK.fr, TASK.fr, false]);
});

it('speaks by itself in the first three rounds of a game, then only with its button', () => {
  entries.set(STORAGE_KEY, '{"version":1,"heard":{"other":3}}');
  for (let round = 1; round <= ROUNDS; round++) {
    const { voice, start } = open(); // the page is opened again
    start();
    expect(voice.paper.value, `${round}`).toEqual(START.fr);
    voice.dispose();
  }
  expect(JSON.parse(entries.get(STORAGE_KEY)!)).toEqual({ version: 1, heard: { other: 3, demo: 3 } });
  speech.said = [];
  const { voice, start } = open();
  start();
  expect([speech.said, voice.paper.value]).toEqual([[], null]);
  voice.listen();
  expect([speech.said, voice.paper.value]).toEqual([TASK.fr, TASK.fr]);
});

it('counts a round only once the device has really spoken', () => {
  const count = () => JSON.parse(entries.get(STORAGE_KEY) ?? '{"heard":{}}').heard.demo ?? 0;
  const later = [voiceOf('fr-FR')];
  for (const [how, quiet] of Object.entries<(all: ReturnType<typeof open>) => void>({
    'a key': ({ start }) => start(0),
    'the voice off': ({ allowed, start }) => { allowed.value = false; start(); },
    'no voice': ({ start }) => { speech.voices = []; start(); },
    'a speech that does nothing': ({ start }) => { speech.deaf = true; start(); vi.advanceTimersByTime(10_000); },
    'a speech that throws': ({ start }) => { speech.speak = () => { throw new Error('speak'); }; start(); },
    'the button, after a key': ({ start, voice }) => { start(0); voice.listen(); },
  })) {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    speech = new FakeSpeech();
    speech.voices = how === 'no voice' ? [] : later;
    const all = open();
    quiet(all);
    expect([how, count(), all.voice.paper.value !== null]).toEqual([how, 0, true]);
    all.voice.dispose();
  }
  speech = new FakeSpeech();
  const { start } = open();
  start();
  expect(count()).toBe(0); // the voices are not there yet
  speech.give(...later);
  expect([speech.said, count()]).toEqual([['Regarde.'], 1]);
  speech.end();
  speech.end();
  expect(count()).toBe(1);
  vi.restoreAllMocks();
});

it.each(['getVoices', 'cancel', 'speak', 'second speak', 'utterance', 'speaking', 'addEventListener', 'all of it'])('goes on without the sound when the device throws: %s', (what) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fail = () => { throw new Error(what); };
  if (what === 'getVoices') speech.getVoices = fail;
  if (what === 'cancel') speech.cancel = vi.fn(fail);
  if (what === 'speak') speech.speak = fail;
  if (what === 'speaking') Object.defineProperty(speech, 'speaking', { get: fail });
  if (what === 'addEventListener') speech.addEventListener = fail;
  const { voice, session, start, lowered } = open();
  if (what === 'utterance') vi.stubGlobal('SpeechSynthesisUtterance', fail);
  if (what === 'all of it') Object.defineProperty(window, 'speechSynthesis', { get: fail });
  const mine = what === 'all of it' ? createVoice({ id: 'demo', start: START, session, allowed: signal(true), lower: (on) => void lowered.push(on) }) : voice;
  opened.push(mine);
  start();
  if (what === 'second speak') {
    speech.speak = fail;
    speech.end();
  }
  expect(mine.paper.value).toEqual(START.fr);
  mine.listen();
  expect(mine.paper.value).toEqual(TASK.fr);
  vi.advanceTimersByTime(60_000);
  expect([mine.paper.value, session.state.value.phase]).toEqual([TASK.fr, 'playing']);
  mine.close();
  expect(mine.paper.value).toBeNull();
  // Each time that the music went down, it came back.
  expect(lowered.filter((on) => on).length).toBe(lowered.filter((on) => !on).length);
  expect(lowered.at(-1) ?? false).toBe(false);
  session.stop();
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});

it('takes a damaged entry, or no storage, for a first round', () => {
  for (const text of ['', 'x', 'null', '3', '{"version":2,"heard":{"demo":9}}', '{"version":1,"heard":null}', '{"version":1,"heard":{"demo":"9"}}']) {
    entries.set(STORAGE_KEY, text);
    const { voice, start } = open();
    start();
    expect(voice.paper.value, text).toEqual(START.fr);
  }
  const { voice, start } = open({ storage: false });
  start();
  expect(voice.paper.value).toEqual(START.fr);
});

it('repeats from the beginning, never two sentences together, and does not take the end of the old one for its own', () => {
  const { voice, start } = open({ task: false });
  start();
  speech.end();
  voice.listen();
  voice.listen();
  vi.advanceTimersByTime(10); // the late news of those that were cut
  expect(speech.said).toEqual(['Regarde.', 'Touche.', 'Regarde.', 'Regarde.']);
  speech.end();
  expect(speech.said.at(-1)).toBe('Touche.');
  expect(speech.most).toBe(1);
});

it.each(['pause', 'leave', 'end', 'page', 'mute', 'touch', 'second act'])('stops at once, with nothing left behind: %s', (how) => {
  const { voice, session, start, outcome, allowed, lowered } = open();
  start();
  ({
    pause: session.pause,
    leave: session.stop,
    end: () => { outcome.value = { result: 'won', message: '' }; session.tick(0.1); },
    page: voice.dispose,
    mute: () => { allowed.value = false; },
    touch: voice.close,
    'second act': () => {
      act(session);
      expect(speech.queue).toHaveLength(1);
      act(session);
    },
  })[how]!();
  expect(speech.queue).toEqual([]);
  expect(speech.pause).not.toHaveBeenCalled();
  expect(lowered).toEqual([true, false]);
  expect(voice.paper.value).toEqual(['pause', 'mute'].includes(how) ? START.fr : null);
  vi.advanceTimersByTime(60_000);
  if (how === 'pause') session.resume();
  expect(speech.said).toEqual(['Regarde.']);
  if (how === 'page') expect(vi.getTimerCount()).toBe(0);
});

it('says nothing when the voice is off, shows the words, and says why', () => {
  const { voice, start, allowed, lowered } = open();
  allowed.value = false;
  start();
  voice.listen();
  expect([speech.said, voice.paper.value, voice.why.value, voice.silent.value, lowered]).toEqual([[], TASK.fr, texts.fr.off, true, []]);
  allowed.value = true;
  expect(voice.why.value).toBeNull();
  voice.listen();
  expect(speech.said).toEqual(TASK.fr);
});

it.each<[string, SpeechSynthesisVoice[], boolean]>([
  ['no voice', [], true], ['no speech at all', [], false], ['another language', [voiceOf('en-GB'), voiceOf('de-DE')], true],
  ['voices of a server only', [voiceOf('fr-FR', { localService: false, default: true })], true],
])('shows the words without a sound, and says that the device has no voice: %s', (_, voices, api) => {
  speech.voices = voices;
  const { voice, start } = open({ api });
  start();
  vi.advanceTimersByTime(NO_LIST);
  voice.listen();
  expect([speech.said, voice.paper.value, voice.why.value]).toEqual([[], TASK.fr, texts.fr.none]);
});

it('waits for the voices that the browser gives late, but not after the player has gone on', () => {
  speech.voices = [];
  const { start } = open();
  start();
  expect(speech.said).toEqual([]);
  speech.give(voiceOf('fr-FR'));
  expect(speech.said).toEqual(['Regarde.']);

  Object.assign(speech, { voices: [], said: [], queue: [] });
  const other = open();
  other.start();
  other.session.pause();
  speech.give(voiceOf('fr-FR'));
  expect([speech.said, other.voice.why.value]).toEqual([[], null]);
});

it('says the task of the moment when the voices come after the request, or nothing once the player has acted', () => {
  speech.voices = [];
  const tasks: { fr: string[]; en: string[] } = { fr: ['Avant.'], en: ['Before.'] };
  const { voice, start } = open({ tasks });
  start();
  voice.listen();
  tasks.fr = ['Maintenant.']; // the scene has gone on by itself
  speech.give(voiceOf('fr-FR'));
  expect([speech.said, voice.paper.value]).toEqual([['Maintenant.'], ['Maintenant.']]);

  Object.assign(speech, { voices: [], said: [], queue: [] });
  const other = open();
  other.start();
  act(other.session);
  speech.give(voiceOf('fr-FR'));
  expect([speech.said, other.lowered, other.voice.paper.value]).toEqual([[], [], START.fr]);
});

it('gives the music back when the browser does not begin, or forgets the end', () => {
  speech.deaf = true;
  const { start, lowered } = open();
  start();
  expect(lowered).toEqual([true]);
  vi.advanceTimersByTime(10_000);
  expect(lowered).toEqual([true, false]);
});

it('speaks the language of the page, with the accent of the player, then the usual voice', () => {
  const { start, voice } = open({ lang: 'en' });
  start();
  expect([speech.said, voice.paper.value, speech.queue[0].lang]).toEqual([['Look.'], START.en, 'en-US']);
  // English words are never given to a French voice.
  speech.voices = [voiceOf('fr-FR', { default: true })];
  speech.said = [];
  const other = open({ lang: 'en' });
  other.start();
  expect([speech.said, other.voice.paper.value, other.voice.why.value]).toEqual([[], START.en, 'This device has no English voice.']);

  const [france, canada, usual] = [voiceOf('fr-FR'), voiceOf('fr_CA'), voiceOf('fr-BE', { default: true })];
  const far = voiceOf('fr-CA', { localService: false });
  expect(pickVoice([france, canada, usual], 'fr', ['fr-CA', 'fr'])).toBe(canada);
  expect(pickVoice([france, canada, usual], 'fr', ['en-US'])).toBe(usual);
  expect(pickVoice([far, france], 'fr', ['fr-CA'])).toBe(france);
  expect(pickVoice([voiceOf('fro')], 'fr')).toBeUndefined();
});

it('knows what a device says badly', () => {
  const faults = (sentence: string) => spokenFaults({ fr: [sentence], en: ['Go on.'] }, ['bateau']);
  expect(faults('Touche les morceaux du mot, à toi !')).toEqual([]);
  for (const bad of ['Touche é.', 'Touche « chelle ».', 'Prends 10 billes.', 'Écris bateau.', 'Pas de fin', `${'Trop long '.repeat(8)}.`]) expect(faults(bad), bad).toHaveLength(1);
  expect(spokenFaults({ fr: ['Un.', 'Deux.', 'Trois.'], en: ['One.'] })).toHaveLength(2);
});

function recordings() {
  const instances: Clip[] = [];
  class Clip {
    src = '';
    currentTime = 0;
    playbackRate = 1;
    preservesPitch = false;
    paused = false;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onpause: (() => void) | null = null;
    ontimeupdate: (() => void) | null = null;
    play = vi.fn(() => Promise.resolve());
    pause = vi.fn();
    removeAttribute = () => { this.src = ''; };
    load = vi.fn();
    constructor() { instances.push(this); }
  }
  vi.stubGlobal('Audio', Clip);
  return instances;
}

it('plays the chosen recording only on request, keeps its pitch, then falls back for a missing second sentence', async () => {
  const clips = recordings();
  const recording = vi.fn((sentence: string) => sentence === START.fr[0] ? '/voice/ecris-et-hop/fr/clip.mp3' : undefined);
  const { start, voice, lowered } = open({ recording, tasks: START });
  start(0);
  expect(clips).toHaveLength(0);
  voicePreferences.set('voice', 'lea');
  voicePreferences.set('speed', 1.25);
  voice.listen();
  expect(recording).toHaveBeenCalledWith(START.fr[0], 'lea');
  const [clip] = clips;
  expect(clip.src).toBe('/voice/ecris-et-hop/fr/clip.mp3');
  expect(clip.play).toHaveBeenCalledOnce();
  expect(clip.preservesPitch).toBe(true);
  expect(clip.playbackRate).toBe(1.25);
  await Promise.resolve();
  expect(lowered).toEqual([true]);
  expect(speech.said).toEqual([]);
  clip.onended?.();
  expect(speech.said).toEqual([START.fr[1]]);
  expect(speech.queue[0]).toHaveProperty('rate', 0.9 * 1.25);
  speech.end();
  expect(lowered).toEqual([true, false]);
  expect(clip.pause).toHaveBeenCalledOnce();
});

it('uses the device if a clip fails, and cancels requests on repeat, mute, or a hidden page', async () => {
  const clips = recordings();
  const { start, voice, allowed } = open({ recording: () => '/voice/ecris-et-hop/fr/clip.mp3' });
  start(0);
  voice.listen();
  const [clip] = clips;
  clip.onerror?.();
  expect(speech.said).toEqual(TASK.fr);
  voice.listen();
  const cancelled = clip.onerror;
  voice.listen();
  expect(clip.pause).toHaveBeenCalledTimes(2);
  cancelled?.();
  expect(speech.said).toEqual(TASK.fr);
  allowed.value = false;
  expect(clip.pause).toHaveBeenCalledTimes(3);
  allowed.value = true;
  voice.listen();
  vi.advanceTimersByTime(1200);
  expect(speech.said).toEqual([...TASK.fr, ...TASK.fr]);
  Object.defineProperty(document, 'hidden', { value: true });
  document.dispatchEvent(new Event('visibilitychange'));
  expect(speech.queue).toHaveLength(0);
  await Promise.resolve();
  expect(clip.onended).toBeNull();
  expect(clips).toHaveLength(1);
});

it('reuses the same media element for consecutive sentences and across Listen requests', async () => {
  const clips = recordings();
  const { start, voice } = open({ recording: (sentence) => `/voice/${sentence}.mp3`, tasks: START });
  start(0);
  voice.listen();
  const [clip] = clips;
  expect(clip.src).toContain(START.fr[0]);
  await Promise.resolve();
  clip.onended?.();
  expect(clip.src).toContain(START.fr[1]);
  await Promise.resolve();
  clip.onended?.();
  voice.listen();
  expect(clip.src).toContain(START.fr[0]);
  expect(clips).toHaveLength(1);
  expect(clip.play).toHaveBeenCalledTimes(3);
});

it('restarts a stalled sentence on the device and reads every remaining sentence there', async () => {
  const clips = recordings();
  const recording = vi.fn((sentence: string) => `/voice/${sentence}.mp3`);
  const { start, voice, lowered } = open({ recording, tasks: START });
  start(0);
  voice.listen();
  await Promise.resolve();
  const [clip] = clips;
  await vi.advanceTimersByTimeAsync(900);
  clip.currentTime = 0.75;
  clip.ontimeupdate?.();
  await vi.advanceTimersByTimeAsync(1199);
  expect(speech.said).toEqual([]);
  const staleEnd = clip.onended;
  await vi.advanceTimersByTimeAsync(1);
  expect(speech.said).toEqual([START.fr[0]]);
  expect(clip.onended).toBeNull();
  staleEnd?.();
  speech.end();
  expect(speech.said).toEqual(START.fr);
  expect(recording).toHaveBeenCalledOnce();
  speech.end();
  expect(lowered).toEqual([true, false]);
});

it.each([true, false])('stops a system-paused recording quietly (pause event delivered: %s)', async (eventDelivered) => {
  const clips = recordings();
  const { start, voice, lowered } = open({ recording: () => '/voice/clip.mp3', tasks: START });
  start(0);
  voice.listen();
  await Promise.resolve();
  const [clip] = clips;
  expect(lowered).toEqual([true]);

  clip.paused = true;
  if (eventDelivered) clip.onpause?.();
  await vi.advanceTimersByTimeAsync(2400);
  expect(clip.src).toBe('');
  expect(clip.onpause).toBeNull();
  expect(lowered).toEqual([true, false]);
  expect(speech.said).toEqual([]);
  expect(voice.paper.value).toEqual(START.fr);

  clip.paused = false;
  voice.listen();
  await Promise.resolve();
  expect(clip.play).toHaveBeenCalledTimes(2);
  expect(lowered).toEqual([true, false, true]);
});

it('does not fall back if a system pause aborts the pending play request', async () => {
  const clips = recordings();
  const { start, voice, lowered } = open({ recording: () => '/voice/clip.mp3' });
  start(0);
  voice.listen();
  const [clip] = clips;
  clip.play.mockRejectedValueOnce(new DOMException('Playback interrupted', 'AbortError'));
  voice.listen();
  clip.paused = true;
  await vi.advanceTimersByTimeAsync(2400);
  expect(clip.src).toBe('');
  expect(speech.said).toEqual([]);
  expect(lowered).toEqual([]);
});

it.each(['english', 'device'] as const)('does not request a clip for %s playback', (mode) => {
  const clips = recordings();
  const lang = mode === 'english' ? 'en' : 'fr';
  const recording = vi.fn(() => '/voice/ecris-et-hop/fr/clip.mp3');
  const { start, voice } = open({ lang, recording });
  if (mode === 'device') voicePreferences.set('voice', 'device');
  voicePreferences.set('speed', 1.25);
  start(0);
  voice.listen();
  expect(recording).not.toHaveBeenCalled();
  expect(clips).toHaveLength(0);
  expect(speech.said).toEqual(TASK[lang]);
  expect(speech.queue[0]).toHaveProperty('rate', 0.9 * 1.25);
});
