/**
 * The door to the audio engine, which is loaded apart. It holds what should be heard now, and gives it to the engine once there is one: after
 * a gesture of the player, with some sound on, and never while the round is paused, the page hidden or the phone busy with a call.
 */
import { effect } from '@preact/signals';
import type { Engine } from '../../audio/door';
import type { GameContext, GamePulse, MusicBeat, Outcome, PitchedEffect } from '../../core/contract';
import type { MusicId } from '../../core/look';
import { insist } from '../../pwa/update';
import { hearsEffects, hearsMusic, settings, type SettingsStore, type SoundSettings } from './settings';

export interface Sound {
  /** A round opens. Nothing is heard before `go`. Without a world, only the sounds of the game are heard. `onCut` is called when the system takes the sound away while it goes. */
  open(world: MusicId | undefined, onCut: () => void, instrument?: PitchedEffect): void;
  /** From 0 to 1: how lively the music is. */
  setTension(tension: number): void;
  /** The clock of the game that the music follows, or null. */
  setPulse(pulse: GamePulse | null): void;
  /** The beat of the music, only while it can be heard. */
  beat(): MusicBeat | null;
  /** The round goes, or goes on. To call from the gesture of the player: browsers let a page sound only from there. */
  go(): void;
  /** The round is paused: silence. */
  rest(): void;
  finish(result: Outcome['result']): void;
  close(): void;
  /** Releases instrument samples when the player leaves the game page. */
  releaseInstrument(): void;
  effect: NonNullable<GameContext['sound']>;
  note?: GameContext['note'];
  /** A sound that lasts, told again and again. */
  hold: NonNullable<GameContext['hold']>;
  /** While a voice speaks, music and effects are under it. */
  lower(on: boolean): void;
  /** Any gesture. Tries again when the sound of a round that goes has not started. */
  touch(): void;
  /** The page is hidden, frozen or left: silence at once, until the player goes on. */
  hide(): void;
}

export interface SoundInit {
  settings: SettingsStore;
  /** Null when there can be no sound now. `cut` is for a system that says by itself that it takes the sound away. */
  createContext(cut: () => void): AudioContext | null;
  /** The system says that it still holds the sound, whatever the context says. */
  taken?(): boolean;
  load(): Promise<(context: AudioContext) => Engine>;
}

/** Soft, for a quiet room: the player can turn the device up, but should never have to run to turn it down. The effects tell something. */
export const LEVELS = { music: 0.4, effects: 0.6 } as const;
/** What is left of both under a voice. */
export const UNDER = 0.25;

/**
 * Milliseconds after a voice of the page. On an iPhone, the speech of the device may take the sound of the page as a call does. Until then,
 * a sound taken away does not pause the round; if the system still holds it at that time, something else has it, and the round is paused.
 */
export const AFTER_VOICE = 2000;

/** Milliseconds before the audio hardware can rest: after the fade of a pause, a cut, a round that is left, the last phrase of a round. */
const AFTER = { pause: 400, cut: 60, leaving: 1200, end: 12_000 } as const;
/**
 * Milliseconds between two looks at the state of a context that was asked to run, and how many of them follow a gesture. On an iPhone, the
 * promise of `resume` may never answer. The first look also leaves a context that was on its way to rest the time to say so.
 */
const LOOK = { every: 250, times: 20 } as const;

/** The voice does not come from the engine: alone, it does not load it. */
const needsEngine = (now: SoundSettings) => hearsMusic(now) || hearsEffects(now);

export function createSound({ settings, createContext, taken, load }: SoundInit): Sound {
  let context: AudioContext | null = null;
  let engine: Engine | null = null;
  let loading = false;
  let round: { readonly world: MusicId | undefined; readonly onCut: () => void; readonly instrument?: PitchedEffect; opened: boolean; sampled: boolean } | null = null;
  let tension = 0;
  let pulse: GamePulse | null = null;
  let lowered = false; // a voice of the page speaks
  let excuse: ReturnType<typeof setTimeout> | undefined; // runs for a short time after that voice
  let going = false; // a round is being played
  let lasting = false; // it has asked for a sound that lasts, which goes on for a moment by itself
  let awake = false; // the player has asked for the sound, and nothing has stopped it since
  let running = false; // the context has started since then
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setTimeout> | undefined;
  let looks = 0; // left, before the next gesture

  const stopWatch = () => {
    clearTimeout(watch);
    watch = undefined;
  };
  const sleep = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      awake = running = false;
      stopWatch();
      void context?.suspend().catch(() => {});
    }, delay);
  };

  /** Plays what should be heard. */
  const follow = () => {
    if (!engine || !round || !going || !running) return;
    if (round.instrument && !round.sampled && hearsEffects(settings.state.peek())) {
      round.sampled = true;
      engine.prepareInstrument?.(round.instrument);
    }
    const wanted = round.world !== undefined && hearsMusic(settings.state.peek());
    if (wanted && !round.opened) engine.open(round.world!);
    else if (!wanted && round.opened) engine.close();
    round.opened = wanted;
    engine.setPulse(pulse);
    engine.setTension(tension);
    engine.play();
  };

  const silence = (cut: boolean) => {
    if (!awake) return;
    engine?.pause(cut);
    awake = running = false;
    stopWatch();
    sleep(cut ? AFTER.cut : AFTER.pause);
  };

  /** The system takes the sound away, also from a music that was about to start. The round waits too: the player says when to go on. */
  const lose = () => {
    if (!awake) return;
    if (going && (lowered || excuse !== undefined)) {
      // Most likely our own voice. The round goes on, and so does the wish for its music.
      if (running && context!.state !== 'running') {
        engine?.pause(true);
        running = false;
      }
      return;
    }
    const cut = going ? round?.onCut : undefined;
    silence(true);
    cut?.();
  };

  /** Starts what should be heard if the context really runs. Only its state says so: its promises may lie, or never answer. */
  const look = () => {
    if (context!.state !== 'running') return;
    if (!awake) sleep(0); // the call is over, but the player has not come back yet
    else if (!running) {
      running = true;
      stopWatch();
      follow();
    }
  };
  const lookAgain = () => {
    watch = undefined;
    look();
    if (awake && !running && --looks > 0) watch = setTimeout(lookAgain, LOOK.every);
  };

  /** The state of the context has changed: by this module, or by the system, for a call for instance. */
  const changed = () => {
    // 'suspended' may only be the end of the last rest, that comes after the player. 'interrupted', of an iPhone, is always the system.
    if (running || (context!.state as string) === 'interrupted') {
      if (context!.state !== 'running') lose();
    } else {
      look();
    }
  };

  const wake = () => {
    if (!needsEngine(settings.state.peek())) return;
    try {
      if (!context) {
        context = createContext(lose);
        if (!context) return;
        context.addEventListener('statechange', changed);
      }
      clearTimeout(timer);
      awake = true;
      // Also when it seems to run: it may be on its way to rest.
      context.resume().then(look, () => {}); // refused without a gesture or during a call: the next gesture tries again
      looks = LOOK.times;
      if (!running) watch ??= setTimeout(lookAgain, LOOK.every);
    } catch (error) {
      console.warn('No sound on this device.', error);
      return;
    }
    if (engine || loading) return;
    loading = true;
    const target = context;
    load().then((create) => {
      engine = create(target);
      applySettings();
    }).catch((error: unknown) => {
      // The games go on without sound. The next round, or the next return from a pause, tries again.
      console.warn('The sound cannot be loaded.', error);
    }).finally(() => {
      loading = false;
    });
  };

  /** The voice has ended, or its short time after: asks for the music again, if it was taken away. */
  const regain = () => {
    if (going && awake && !running) wake();
  };
  const endExcuse = () => {
    excuse = undefined;
    if (going && ((context?.state as string) === 'interrupted' || taken?.())) lose();
    else regain(); // refused without a gesture: the next one tries again
  };

  /** The round ends, rests or is left: what is excused in it does not reach the next one. */
  const forgive = () => {
    clearTimeout(excuse);
    excuse = undefined;
  };

  /** A round is left: its music goes, and also, without music, what lasts. */
  const quit = () => {
    if (round?.opened || round?.instrument || lasting) engine?.close();
    lasting = false;
  };

  const setVolumes = (now: SoundSettings) => {
    const part = lowered ? UNDER : 1;
    engine?.setVolumes(hearsMusic(now) ? LEVELS.music * part : 0, hearsEffects(now) ? LEVELS.effects * part : 0);
  };
  const applySettings = () => {
    const now = settings.state.value;
    if (!needsEngine(now)) {
      silence(false);
      return;
    }
    setVolumes(now);
    follow();
  };
  effect(applySettings);

  return {
    open(world, onCut, instrument) {
      quit();
      round = { world, onCut, instrument, opened: false, sampled: false };
      tension = 0;
      pulse = null;
    },
    setTension(next) {
      tension = next;
      if (running) engine?.setTension(next);
    },
    setPulse(next) {
      pulse = next;
      if (running) engine?.setPulse(next);
    },
    beat: () => (going && running && round?.opened && engine ? engine.beat : null),
    go() {
      if (!round) return;
      going = true;
      wake();
      follow();
    },
    rest() {
      going = false;
      forgive();
      silence(false);
    },
    finish(result) {
      going = lasting = false; // its end takes them away
      forgive();
      round = null;
      if (!awake) return;
      if (running) engine?.end(result);
      sleep(AFTER.end);
    },
    close() {
      going = false;
      forgive();
      quit();
      round = null;
      if (awake) sleep(AFTER.leaving);
    },
    releaseInstrument() {
      engine?.releaseInstrument?.();
    },
    effect(name, after, note, force) {
      if (going && running && hearsEffects(settings.state.peek())) engine?.effect(name, after, note, force);
    },
    note(instrument, pitch) {
      if (going && running && hearsEffects(settings.state.peek())) return engine?.note?.(instrument, pitch);
      return undefined;
    },
    hold(name, level, rate) {
      if (going && running && hearsEffects(settings.state.peek())) {
        lasting = true;
        engine?.hold(name, level, rate);
      }
    },
    lower(on) {
      if (lowered === on) return;
      lowered = on;
      setVolumes(settings.state.peek());
      forgive();
      if (!on && going) excuse = setTimeout(endExcuse, AFTER_VOICE); // the voice can also stop just after its round
      if (!on) regain();
    },
    touch() {
      if (going && !running) wake();
    },
    hide: () => silence(true),
  };
}

/** Safari only. As 'ambient', the sound of a game is silent when the phone is, and mixed with the music of the player. */
interface AudioSession extends EventTarget { type: string; readonly state?: string }
const audioSessionOf = () => (navigator as Navigator & { audioSession?: AudioSession }).audioSession;

export const sound = createSound({
  settings,
  createContext(cut) {
    if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false) return null;
    const audioSession = audioSessionOf();
    if (audioSession) {
      audioSession.type = 'ambient';
      audioSession.addEventListener?.('statechange', () => {
        if (audioSession.state === 'interrupted') cut();
      });
    }
    return new AudioContext({ latencyHint: 'interactive' });
  },
  taken: () => audioSessionOf()?.state === 'interrupted',
  load: async () => (await insist(() => import('../../audio/door'))).createEngine,
});
