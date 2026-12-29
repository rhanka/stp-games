/** The graph of the page: voices, then a take, then music or effects, then one gentle compressor and a ceiling. */

/** Highest level that can leave the mixer. */
export const CEILING = 0.96;
/** Sounds that play or wait for their beat. A music has 24 of them at most, and the end of a round is written at once, up to 90. More would only cost battery: the newest ones are left out. */
export const MAX_VOICES = 128;
/** Seconds to fade when everything must stop at once: long enough not to click, too short to be heard. */
export const CUT = 0.012;
/** Seconds to fade when the round is paused: the ear hears an end, and the room is quiet at once. */
export const PAUSE = 0.24;
/** The curve of a fade is at -60 dB after 7 times its constant. The sounds then stop for good. */
const CONSTANTS = 7;

export interface Voice {
  readonly buffer: AudioBuffer;
  readonly at: number;
  readonly level: number;
  /** Speed of the samples: 1 is the pitch they were made at. */
  readonly rate: number;
  readonly pan?: number;
  /** Seconds before the note is let go. Without it, the sound rings to its end. */
  readonly length?: number;
  readonly release?: number;
  /** Seconds to rise, for a sound that loops. */
  readonly held?: number;
  /** It makes room for the sounds that push. */
  readonly yields?: boolean;
}

/** Seconds that a held sound waits for news before it dies away, and those before it stops for good. */
const NEWS = { wait: 0.3, end: 1.2 };

/** A sound that goes round for as long as somebody says how it is. */
export interface Held {
  /** From now on, and for a short time: say it again before that. */
  set(level: number, rate: number): void;
  /** Dies away at once, in a quarter of a second. */
  leave(): void;
  /** It has stopped, or its group has. */
  readonly over: boolean;
}

/** A group of voices that stops as one. */
export interface Take {
  play(voice: Voice): void;
  hold(buffer: AudioBuffer): Held;
  /** Lowers the voices that yield to this share of their level, at once, then lets them come back in a fifth of a second. */
  push(at: number, share: number): void;
  /** Fades from `at`, and is silent `seconds` later: what was planned after that is never heard. Nothing more can be played in it. */
  fade(at: number, seconds: number): void;
  /** Lets its sounds ring to their own end. Nothing more can be played in it. */
  leave(): void;
  readonly voices: number;
}

export interface Mixer {
  readonly music: Take;
  readonly effects: Take;
  /** Leaves the music that plays to its own end or to its fade, and opens the place of the next one. */
  nextMusic(): Take;
  /** The music makes room for an effect: down to this share, then back in half a second. */
  duck(at: number, share: number): void;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /** Returns a function that detaches just this route. Another call with the same node returns the same one. The caller owns the source, silences it and counts its voices. */
  connectEffect(source: AudioNode): () => void;
  /** Fades our voices in `seconds`, or drops them if the clock has stopped. External routes stay. */
  hush(seconds: number): void;
  /** Engine sounds that play or wait to play. */
  readonly voices: number;
}

/** Straight up to 0.7, then rounder and rounder: a loud moment gets warmer instead of cracking. */
export function ceilingCurve(size = 1025): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(size);
  const knee = 0.7;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const over = Math.max(0, Math.abs(x) - knee) / (1 - knee);
    curve[i] = Math.sign(x) * (over > 0 ? knee + (CEILING - knee) * Math.sin((over * Math.PI) / 2) : Math.abs(x));
  }
  return curve;
}

export function createMixer(context: BaseAudioContext): Mixer {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 12;
  compressor.ratio.value = 2.5;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.25;
  const ceiling = context.createWaveShaper();
  ceiling.curve = ceilingCurve();
  // The compressor raises everything by a few decibels; this leaves room under the ceiling again.
  const headroom = context.createGain();
  headroom.gain.value = 0.78;
  compressor.connect(headroom);
  headroom.connect(ceiling);
  ceiling.connect(context.destination);

  const bus = (to: AudioNode) => {
    const gain = context.createGain();
    gain.connect(to);
    return gain;
  };
  const ducked = bus(compressor);
  const musicVolume = bus(ducked);
  const effectsVolume = bus(compressor);

  /** What detaches each external node. Weak: a caller may drop a node without detaching it. */
  const routes = new WeakMap<AudioNode, () => void>();

  /** Down in a few milliseconds, then up again: at 95 % after three times `back`. */
  const dip = ({ gain }: GainNode, at: number, share: number, back: number) => {
    gain.setTargetAtTime(share, at, 0.006);
    gain.setTargetAtTime(1, at + 0.035, back);
  };

  const takes = new Set<Take>();
  const count = () => [...takes].reduce((sum, take) => sum + take.voices, 0);

  const openTake = (to: AudioNode): Take => {
    const gate = bus(to);
    let soft: GainNode | undefined; // for the voices that yield
    const sources = new Map<AudioBufferSourceNode, GainNode>();
    const pans = new Map<number, AudioNode>();
    let closing = false;

    const placeOf = (pan: number, yields = false): AudioNode => {
      const door = yields ? (soft ??= bus(gate)) : gate;
      if (pan === 0) return door;
      const key = pan + (yields ? 9 : 0);
      let place = pans.get(key);
      if (!place) {
        const panner = context.createStereoPanner();
        panner.pan.value = pan;
        panner.connect(door);
        pans.set(key, (place = panner));
      }
      return place;
    };
    /** Takes the group out of the graph, once nothing in it can be heard. */
    const close = () => {
      if (!closing || sources.size > 0) return;
      gate.disconnect();
      soft?.disconnect();
      for (const place of pans.values()) place.disconnect();
      pans.clear();
      takes.delete(take);
    };
    /** Without a running clock, no source ever tells its end, and a fade would be heard when the clock starts again. */
    const drop = () => {
      for (const [source, gain] of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
        gain.disconnect();
      }
      sources.clear();
      close();
    };

    const keep = (source: AudioBufferSourceNode, gain: GainNode) => {
      sources.set(source, gain);
      source.onended = () => {
        sources.delete(source);
        source.disconnect();
        gain.disconnect();
        close();
      };
    };

    const take: Take = {
      play({ buffer, at, level, rate, pan = 0, length, release = 0.05, held, yields }) {
        if (closing || count() >= MAX_VOICES) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const gain = context.createGain();
        if (held === undefined) {
          gain.gain.setValueAtTime(level, at);
        } else {
          source.loop = true;
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(level, at + Math.min(held, length ?? held));
        }
        source.connect(gain);
        gain.connect(placeOf(pan, yields));
        const rings = buffer.duration / rate;
        source.start(at);
        if (length !== undefined && (held !== undefined || length < rings)) {
          const end = at + length;
          gain.gain.setValueAtTime(level, end);
          gain.gain.linearRampToValueAtTime(0, end + release);
          source.stop(end + release + 0.01);
        }
        keep(source, gain);
      },
      hold(buffer) {
        // Nothing would tell it to stop.
        if (closing) return { set() {}, leave() {}, over: true };
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(gate);
        source.start(context.currentTime);
        keep(source, gain);
        return {
          set(level, rate) {
            if (closing) return;
            const now = context.currentTime;
            for (const [param, value] of [[gain.gain, level], [source.playbackRate, rate]] as const) {
              param.cancelScheduledValues(now);
              param.setTargetAtTime(value, now, 0.05);
            }
            // The page may be frozen, or the round over: it ends without being told.
            gain.gain.setTargetAtTime(0, now + NEWS.wait, 0.08);
            source.stop(now + NEWS.end);
          },
          leave() {
            if (closing) return;
            const now = context.currentTime;
            gain.gain.cancelScheduledValues(now);
            gain.gain.setTargetAtTime(0, now, 0.04);
            source.stop(now + PAUSE);
          },
          get over() {
            return closing || !sources.has(source);
          },
        };
      },
      push(at, share) {
        if (soft) dip(soft, at, share, 0.07);
      },
      fade(at, seconds) {
        closing = true;
        if (context.state !== 'running') {
          drop();
          return;
        }
        gate.gain.setTargetAtTime(0, at, seconds / CONSTANTS);
        // The audio thread stops them by itself, even when the page is frozen right after this line.
        for (const source of sources.keys()) source.stop(at + seconds);
        close();
      },
      leave() {
        closing = true;
        close();
      },
      get voices() {
        return sources.size;
      },
    };
    takes.add(take);
    return take;
  };

  let music = openTake(musicVolume);
  let effects = openTake(effectsVolume);

  return {
    get music() {
      return music;
    },
    get effects() {
      return effects;
    },
    nextMusic() {
      music.leave();
      return (music = openTake(musicVolume));
    },
    duck: (at, share) => dip(ducked, at, share, 0.18),
    setVolumes(musicLevel, effectsLevel) {
      const now = context.currentTime;
      musicVolume.gain.setTargetAtTime(musicLevel, now, 0.02);
      effectsVolume.gain.setTargetAtTime(effectsLevel, now, 0.02);
    },
    connectEffect(source) {
      if (source.context !== context) throw new DOMException('The effect belongs to another audio context.', 'InvalidAccessError');
      if (context.state === 'closed') throw new DOMException('The audio context is closed.', 'InvalidStateError');
      // Also for a known node: its owner may have disconnected all outputs. Web Audio ignores a second connection.
      source.connect(effectsVolume);
      const existing = routes.get(source);
      if (existing) return existing;

      const detach = () => {
        if (routes.get(source) !== detach) return; // done already, and the caller may have connected it again since
        routes.delete(source);
        source.removeEventListener('ended', detach);
        try {
          source.disconnect(effectsVolume);
        } catch (error) {
          // The owner may already have disconnected all outputs. By name: a context of another window has its own class of errors.
          if ((error as Error).name !== 'InvalidAccessError') throw error;
        }
      };
      routes.set(source, detach);
      source.addEventListener('ended', detach);
      return detach;
    },
    hush(seconds) {
      for (const take of [...takes]) take.fade(context.currentTime, seconds);
      music = openTake(musicVolume);
      effects = openTake(effectsVolume);
    },
    get voices() {
      return count();
    },
  };
}
