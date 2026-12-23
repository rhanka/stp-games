/**
 * Says aloud what is to be done, with the speech of the device, and gives the same words to a paper on the page. A game that speaks brings this
 * file, as a game in 3D brings its renderer: `voice` in src/core/contract.ts. docs/VOICE.md has the rules, and the traps of the browsers.
 */
import { batch, computed, effect, type ReadonlySignal, signal, untracked } from '@preact/signals';
import type { Session } from '../core/session';
import { type Lang, type Spoken, texts, type VoiceTexts } from './texts';

export type { Lang, Spoken } from './texts';

export const STORAGE_KEY = 'stp-games.voice';
/** Rounds of a game that explain themselves. Later ones wait for the button. */
export const ROUNDS = 3;
/** The act of the player that ends the explanation: the first one may still follow it. */
const LAST_ACT = 2;
/** Milliseconds. A browser that has given no voice by then has none. */
export const NO_LIST = 2000;
/** Milliseconds that a sentence can take, with much to spare: a browser can forget to say that it has ended, or never begin. */
const longest = (sentence: string) => 4000 + 150 * sentence.length;
/** A little slower than an adult speaks. */
const RATE = 0.9;

export interface VoiceInit {
  id: string;
  /** What is said when a round starts. */
  start: Spoken;
  session: Pick<Session, 'state' | 'round'>;
  /** What the settings of the sound allow. */
  allowed: ReadonlySignal<boolean>;
  /** Lowers the music, or gives it back. */
  lower(on: boolean): void;
}

export interface Voice {
  readonly lang: Lang;
  readonly texts: VoiceTexts;
  /** The sentences on the paper, or null. */
  readonly paper: ReadonlySignal<readonly string[] | null>;
  /** The paper came without the voice: a screen reader can read it. */
  readonly silent: ReadonlySignal<boolean>;
  /** Why nothing is heard, in words, or null. */
  readonly why: ReadonlySignal<string | null>;
  /** The button: the task of this moment, from its beginning. To call from the gesture of the player. */
  listen(): void;
  /** The paper was touched. */
  close(): void;
  /** The player has acted on the scene. */
  acted(): void;
  dispose(): void;
}

/** The language of the page, which is also that of the browser once the page speaks both. */
const pageLang = (): Lang => (document.documentElement.lang?.startsWith('en') ? 'en' : 'fr');

/** Android writes "fr_FR". */
const tagOf = (lang: string) => lang.replace('_', '-').toLowerCase();

/** A voice of this language that speaks on the device itself: with another one, the text would leave it. First the accent of the player, then the usual voice. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: Lang, preferred: readonly string[] = []): SpeechSynthesisVoice | undefined {
  const own = voices.filter((voice) => voice.localService === true && tagOf(voice.lang).split('-')[0] === lang);
  const [accent] = preferred.map(tagOf).filter((tag) => own.some((voice) => tagOf(voice.lang) === tag));
  const near = accent ? own.filter((voice) => tagOf(voice.lang) === accent) : own;
  return near.find((voice) => voice.default) ?? near[0];
}

/** The speech of the device may throw at any call. The words are on the paper: the round goes on without the sound. */
function attempt<T>(call: () => T): T | undefined {
  try {
    return call();
  } catch (error) {
    console.warn('The voice of this device has failed.', error);
    return undefined;
  }
}

/** How many rounds of each game have been explained aloud. A damaged entry counts for nothing. */
function readHeard(): Record<string, number> {
  try {
    const { version, heard } = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') ?? {};
    if (version !== 1 || typeof heard !== 'object' || heard === null) return {};
    return Object.fromEntries(Object.entries(heard).filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
  } catch {
    return {};
  }
}

export function createVoice({ id, start, session, allowed, lower }: VoiceInit): Voice {
  const lang = pageLang();
  const words = texts[lang];
  const synth: SpeechSynthesis | undefined = attempt(() => window.speechSynthesis);
  const listeners = new AbortController();
  const { signal: listening } = listeners;

  const paper = signal<readonly string[] | null>(null);
  const silent = signal(false);
  const list = signal<readonly SpeechSynthesisVoice[]>([]);
  /** The browser has given its voices, or never will. */
  const known = signal(!synth);
  const chosen = computed(() => pickVoice(list.value, lang, navigator.languages));
  const why = computed(() => (known.value && !chosen.value ? words.none : allowed.value ? null : words.off));

  // The speech -----------------------------------------------------------------------------------------------------

  /** What speaks now. Kept: a browser can forget an utterance that nobody holds, and then never tells its end. */
  let now: SpeechSynthesisUtterance | null = null;
  /** From the first sentence to the end of the last one: the music is lowered. */
  let speaking = false;
  /** Asked for before the browser has given its voices: what to say then, if the player has not acted. */
  let waiting: (() => void) | null = null;
  let watch: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    waiting = null;
    clearTimeout(watch);
    if (!speaking) return;
    speaking = false;
    now = null;
    attempt(() => synth?.cancel()); // never `pause`: Android ends the sentence, and other browsers keep it for later
    lower(false);
  };
  /** One sentence after the other, each one short: Chrome cuts what lasts about fifteen seconds. `heard`: the device has really begun. */
  const speak = (sentences: readonly string[], later: () => void, heard?: () => void) => {
    stop();
    if (!synth || !allowed.peek()) return;
    const voice = chosen.peek();
    if (!voice) {
      if (!known.peek()) waiting = later;
      return;
    }
    // What another page of the site has left.
    attempt(() => { if (synth.speaking || synth.pending) synth.cancel(); });
    speaking = true;
    lower(true);
    let begun = false;
    const begins = () => {
      if (!begun) heard?.();
      begun = true;
    };
    const say = (index: number) => {
      if (index === sentences.length) return stop();
      clearTimeout(watch);
      watch = setTimeout(stop, longest(sentences[index]));
      const given = attempt(() => {
        const mine = (now = new SpeechSynthesisUtterance(sentences[index]));
        Object.assign(mine, { voice, lang: voice.lang, rate: RATE });
        // A sentence that was cut also tells its end, later: it is not the one of now any more.
        mine.onstart = () => { if (now === mine) begins(); };
        mine.onend = () => {
          if (now !== mine) return;
          begins(); // a browser can forget to say that it has begun
          say(index + 1);
        };
        mine.onerror = () => { if (now === mine) stop(); };
        synth.speak(mine);
        return true;
      });
      if (!given) stop();
    };
    say(0);
  };

  const readList = () => {
    const voices = attempt(() => synth?.getVoices()) ?? [];
    if (voices.length === 0) return;
    batch(() => {
      list.value = voices;
      known.value = true;
    });
    waiting?.();
  };
  readList(); // it also asks for them: Chrome gives nothing the first time
  attempt(() => synth?.addEventListener?.('voiceschanged', readList, { signal: listening }));
  const lastLook = setTimeout(() => {
    readList();
    known.value = true;
    waiting = null;
  }, NO_LIST);

  // The rounds -----------------------------------------------------------------------------------------------------

  /** The last press came from a finger or a mouse. Keys and most screen readers click without a press: `detail` counts them. */
  let pressed = false;
  window.addEventListener('click', ({ detail }) => { pressed = detail > 0; }, { capture: true, signal: listening });

  let round = 0;
  let acts = 0;
  /** `told` gives the words of the moment. `aloud`: the player has asked for the voice, or has started the round with a finger, not with a key or a screen reader. */
  const show = (told: () => readonly string[], aloud: boolean, heard?: () => void) => {
    const sentences = told();
    acts = 0;
    batch(() => {
      silent.value = !aloud || why.peek() !== null;
      paper.value = sentences;
    });
    if (aloud) speak(sentences, () => show(told, true, heard), heard);
    else stop();
  };
  const close = () => {
    stop();
    paper.value = null;
  };
  const begin = () => {
    round = session.round();
    const heard = readHeard();
    const count = heard[id] ?? 0;
    if (count >= ROUNDS) return close();
    // Counted once the device speaks: a round started by a key, or without a voice, leaves the next ones their explanation.
    show(() => start[lang], pressed, () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, heard: { ...heard, [id]: count + 1 } }));
      } catch {
        // Nothing to keep it in: every round explains itself.
      }
    });
  };

  // Signals run their effects at once: inside the gesture that starts the round, as an iPhone wants for the first sound.
  const stopRounds = effect(() => {
    const { phase } = session.state.value;
    untracked(() => {
      if (phase === 'paused') stop(); // the paper is still there after the pause
      else if (phase !== 'playing') close();
      else if (session.round() !== round) begin();
    });
  });
  const stopMute = effect(() => {
    if (!allowed.value) untracked(stop);
  });

  return {
    lang,
    texts: words,
    paper,
    silent,
    why,
    listen() {
      const state = session.state.peek();
      if (state.phase === 'playing') show(() => (state.game.task?.() ?? start)[lang], true);
    },
    close,
    acted() {
      waiting = null;
      if (paper.peek() && ++acts >= LAST_ACT) close();
    },
    dispose() {
      stopRounds();
      stopMute();
      close();
      clearTimeout(lastLook);
      listeners.abort();
    },
  };
}
