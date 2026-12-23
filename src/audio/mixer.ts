/** The graph of the page: voices, then a take, then music or effects, then one gentle compressor and a ceiling. */

/** Highest level that can leave the mixer. */
export const CEILING = 0.96;
/** Sounds that play or wait for their beat. More would only cost battery: the newest ones are left out. */
export const MAX_VOICES = 48;
/** Seconds to fade when everything must stop at once: long enough not to click, too short to be heard. */
export const CUT = 0.012;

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
}

/** A group of voices that stops as one. */
export interface Take {
  play(voice: Voice): void;
  /** Fades from `at`. The fade takes about three times `seconds`. */
  fade(at: number, seconds: number): void;
  /** Stops everything now, also what was planned for later. */
  cut(): void;
  readonly voices: number;
}

export interface Mixer {
  readonly music: Take;
  readonly effects: Take;
  /** Leaves the music that plays to its fade, and opens the place of the next one. */
  nextMusic(): Take;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /** Loudness of the music for the scene: lower during a pause. */
  setScene(level: number, at: number): void;
  cut(): void;
  /** Sounds that play or wait to play. */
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
  const musicVolume = bus(compressor);
  const effectsVolume = bus(compressor);
  const scene = bus(musicVolume);

  const takes = new Set<Take>();
  const count = () => [...takes].reduce((sum, take) => sum + take.voices, 0);

  const openTake = (to: AudioNode): Take => {
    const gate = bus(to);
    const sources = new Set<AudioBufferSourceNode>();
    const pans = new Map<number, AudioNode>();
    let closing = false;

    const placeOf = (pan: number) => {
      if (pan === 0) return gate;
      let place = pans.get(pan);
      if (!place) {
        const panner = context.createStereoPanner();
        panner.pan.value = pan;
        panner.connect(gate);
        pans.set(pan, (place = panner));
      }
      return place;
    };
    const close = () => {
      if (!closing || sources.size > 0) return;
      gate.disconnect();
      takes.delete(take);
    };

    const take: Take = {
      play({ buffer, at, level, rate, pan = 0, length, release = 0.05, held }) {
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
        gain.connect(placeOf(pan));
        const rings = buffer.duration / rate;
        source.start(at);
        if (length !== undefined && (held !== undefined || length < rings)) {
          const end = at + length;
          gain.gain.setValueAtTime(level, end);
          gain.gain.linearRampToValueAtTime(0, end + release);
          source.stop(end + release + 0.01);
        }
        sources.add(source);
        source.onended = () => {
          sources.delete(source);
          source.disconnect();
          gain.disconnect();
          close();
        };
      },
      fade(at, seconds) {
        gate.gain.setTargetAtTime(0, at, seconds);
        for (const source of sources) source.stop(at + seconds * 7);
        closing = true;
        close();
      },
      cut() {
        const now = context.currentTime;
        gate.gain.cancelScheduledValues(now);
        gate.gain.setTargetAtTime(0, now, CUT / 4);
        // The audio thread stops them by itself, even when the page is frozen right after this line.
        for (const source of sources) source.stop(now + CUT * 2);
        takes.delete(take);
        closing = true;
      },
      get voices() {
        return sources.size;
      },
    };
    takes.add(take);
    return take;
  };

  let music = openTake(scene);
  let effects = openTake(effectsVolume);

  return {
    get music() {
      return music;
    },
    get effects() {
      return effects;
    },
    nextMusic: () => (music = openTake(scene)),
    setVolumes(musicLevel, effectsLevel) {
      const now = context.currentTime;
      musicVolume.gain.setTargetAtTime(musicLevel, now, 0.02);
      effectsVolume.gain.setTargetAtTime(effectsLevel, now, 0.02);
    },
    setScene(level, at) {
      scene.gain.setTargetAtTime(level, at, 0.12);
    },
    cut() {
      for (const take of [...takes]) take.cut();
      music = openTake(scene);
      effects = openTake(effectsVolume);
    },
    get voices() {
      return count();
    },
  };
}
