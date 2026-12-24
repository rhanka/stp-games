/**
 * What speaks, behind the voice of a game (voice.ts): a sentence recorded ahead of time when the site has it, or else the speech of the device.
 * The shell brings this file, not the games. It knows nothing of the site: the list, the files and the sound are given to it. docs/VOICE.md
 */

/** One sentence to say. `voice` is one of `getVoices`. */
export interface Sentence {
  readonly text: string;
  readonly voice: SpeechSynthesisVoice;
  /** For the speech of the device alone. */
  readonly rate: number;
  onstart(): void;
  onend(): void;
  onerror(): void;
}

/** The part of `speechSynthesis` that a voice needs. */
export interface Speech {
  readonly speaking: boolean;
  getVoices(): readonly SpeechSynthesisVoice[];
  addEventListener(type: 'voiceschanged', listener: () => void, options?: AddEventListenerOptions): void;
  /** To call from the gesture of the player for the first sentence. */
  speak(sentence: Sentence): void;
  /** Silence at once. Nothing more is told of what was said. */
  cancel(): void;
}

/** The recorded sentences of a game in a language: for each voice, the name of the file of each sentence. */
export interface Recordings {
  readonly version: 1;
  readonly voices: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** The sound of the page, for the length of a sentence. */
export interface Place {
  /** A context that was asked to run, or null. To call from the gesture of the player. */
  hold(): AudioContext | null;
  release(): void;
}

export interface SpeechInit {
  readonly lang: string;
  /** The speech of the device, or undefined. */
  readonly device: SpeechSynthesis | undefined;
  /** For a game with recorded sentences. */
  readonly recorded?: {
    list(): Promise<Recordings>;
    file(name: string, signal: AbortSignal): Promise<ArrayBuffer>;
    /** The voice that the player wants. The first one of the list when it is not there. */
    readonly wanted?: string;
    readonly place: Place;
  };
}

/** Milliseconds before the device speaks in the place of a recording that has not come. */
export const LATE = 1200;

function readList(data: Recordings | null, wanted = ''): ReadonlyMap<string, string> {
  if (data?.version !== 1 || !data.voices) return new Map();
  const voice = data.voices[wanted] ?? Object.values(data.voices)[0] ?? {};
  // The name goes into an address: only what the script writes.
  return new Map(Object.entries(voice).filter(([, name]) => /^[0-9a-f]{16,64}$/.test(name)));
}

/** Undefined: nothing here can ever speak. Any call of the device may throw: voice.ts expects it. */
export function createSpeech({ lang, device, recorded }: SpeechInit): Speech | undefined {
  if (!device && !recorded) return undefined;
  const target = new EventTarget();
  let files: ReadonlyMap<string, string> = new Map();
  /** Stands for the recordings where the device has no voice of this language. */
  const own = { lang, localService: true, default: false, name: '', voiceURI: '' } as SpeechSynthesisVoice;
  /** What speaks or is about to. Kept: a browser can forget an utterance that nobody holds, and then never tells its end. */
  let now: { stop(): void; readonly utterance?: SpeechSynthesisUtterance } | null = null;

  recorded?.list().then((list) => {
    files = readList(list, recorded.wanted);
    if (files.size > 0) target.dispatchEvent(new Event('voiceschanged'));
  }).catch(() => {}); // no list: the device speaks

  const byDevice = (sentence: Sentence) => {
    if (!device || sentence.voice === own) {
      now = null;
      sentence.onerror();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(sentence.text);
    const mine = (now = { utterance, stop: () => device.cancel() }); // never `pause`: Android ends the sentence, and other browsers keep it for later
    Object.assign(utterance, { voice: sentence.voice, lang: sentence.voice.lang, rate: sentence.rate });
    // A sentence that was cut also tells its end, later: it is not the one of now any more.
    const told = (tell: 'onstart' | 'onend' | 'onerror') => () => {
      if (now !== mine) return;
      if (tell !== 'onstart') now = null;
      sentence[tell]();
    };
    Object.assign(utterance, { onstart: told('onstart'), onend: told('onend'), onerror: told('onerror') });
    device.speak(utterance);
  };

  const byFile = (sentence: Sentence, name: string, { file, place }: NonNullable<SpeechInit['recorded']>) => {
    const asked = new AbortController();
    let source: AudioBufferSourceNode | null = null;
    const context = place.hold(); // inside the gesture, before anything is waited for
    let over = false;
    const end = () => {
      if (over) return false;
      over = true;
      clearTimeout(timer);
      asked.abort();
      place.release();
      return now === mine;
    };
    const mine = (now = { stop: () => {
      end();
      if (source) source.onended = null;
      source?.stop();
      source?.disconnect();
    } });
    const giveUp = () => {
      if (!end()) return;
      try {
        byDevice(sentence);
      } catch {
        now = null;
        sentence.onerror();
      }
    };
    const timer = setTimeout(giveUp, LATE);
    if (!context) return giveUp();
    file(name, asked.signal).then((data) => context.decodeAudioData(data)).then((buffer) => {
      if (over) return;
      if (context.state !== 'running') return giveUp();
      clearTimeout(timer);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        source?.disconnect();
        if (!end()) return;
        now = null;
        sentence.onend();
      };
      source.start();
      sentence.onstart();
    }).catch(giveUp);
  };

  return {
    addEventListener(type, listener, options) {
      target.addEventListener(type, listener, options);
      device?.addEventListener?.(type, listener, options);
    },
    get speaking() {
      return now !== null || device?.speaking === true || device?.pending === true;
    },
    getVoices: () => [...(device?.getVoices() ?? []), ...(files.size > 0 ? [own] : [])],
    speak(sentence) {
      const name = files.get(sentence.text);
      if (recorded && name) byFile(sentence, name, recorded);
      else byDevice(sentence);
    },
    cancel() {
      const last = now;
      now = null;
      if (last) last.stop();
      else device?.cancel(); // what another page of the site has left
    },
  };
}
