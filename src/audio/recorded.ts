/** Playback of a decoded recording through a music volume, duck and limiter. */
export interface RecordedLoop {
  readonly buffer: AudioBuffer;
  readonly loopStart: number;
  readonly loopEnd: number;
  readonly gain: number;
}

/** The fades of the package's player and mixer, private to it: a pause, a cut, a close, and the hush of a
 *  change of music or the end of a round. */
const PAUSE = 0.24;
const CUT = 0.012;
const CLOSE = 0.9;
const SWITCH = 0.4;
/** A fade is at -60 dB after 7 times its constant, as in the package's mixer. */
const CONSTANTS = 7;
/** Seconds of fade in when a source starts, so that a resume in the middle of a wave does not click. */
const START = 0.015;
/** Seconds ahead of now that a source starts, as the package's player does for its figures. */
const LEAD = 0.02;
/** The dip of the package's mixer under an effect that ducks: down in a few milliseconds, then up again. */
const DIP = { down: 0.006, hold: 0.035, back: 0.18 } as const;
/** The smoothing of the package's mixer when the volumes change. */
const SMOOTH = 0.02;
/** The highest level that can leave the chain, and the knee above which the ceiling rounds the waves: the
 *  same curve as the package's private mixer. */
const CEILING = 0.96;
const KNEE = 0.7;

function ceilingCurve(size = 1025) {
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const over = Math.max(0, Math.abs(x) - KNEE) / (1 - KNEE);
    curve[i] = Math.sign(x) * (over > 0 ? KNEE + (CEILING - KNEE) * Math.sin((over * Math.PI) / 2) : Math.abs(x));
  }
  return curve;
}

export interface RecordedMusic {
  /** Prepares a decoded loop for the next play. Loop points are in seconds. */
  open(loop: RecordedLoop): void;
  /** The round goes, or goes on: starts the piece, or resumes it from the place a pause kept. */
  play(): void;
  /** A short fade, or a cut when the page itself is leaving, then silence. The place in the loop is kept
   *  for the next `play`. No timer is left running. */
  pause(cut?: boolean): void;
  /** Ends playback and returns the fade duration in seconds. */
  end(): number;
  /** Leaves the music with a fade and releases the decoded buffer. */
  close(fade?: number): void;
  /** The music volume, from 0 to 1, independent of the calibration gain of each piece. */
  setVolume(volume: number): void;
  /** Lowers the music for a moment, as the package's mixer does under an effect that ducks. */
  duck(at: number, share: number): void;
  /** True while a source plays or waits to play. */
  readonly playing: boolean;
  /** Engine sounds that play or wait to play: 0 or 1. */
  readonly voices: number;
}

export function createRecorded(context: BaseAudioContext): RecordedMusic {
  /** The chain, made on the first piece: the music volume, the duck, and a gentle limiter of its own —
   *  the compressor, headroom and ceiling of the package's mixer, which this file cannot reach. */
  let level = 1;
  let chain: { volume: GainNode; duck: GainNode } | undefined;
  const ensureChain = () => {
    if (chain) return chain;
    const volume = context.createGain();
    volume.gain.value = level;
    const duck = context.createGain();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 2.5;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.25;
    const headroom = context.createGain();
    headroom.gain.value = 0.78; // the compressor raises everything by a few decibels; this leaves room again
    const ceiling = context.createWaveShaper();
    ceiling.curve = ceilingCurve();
    volume.connect(duck);
    duck.connect(compressor);
    compressor.connect(headroom);
    headroom.connect(ceiling);
    ceiling.connect(context.destination);
    return (chain = { volume, duck });
  };

  let loop: RecordedLoop | null = null;
  let source: AudioBufferSourceNode | null = null;
  let fade: GainNode | null = null;
  let startedAt = 0;
  let startOffset = 0;
  /** Seconds into the buffer where the next `play` resumes; null: from the loop start. */
  let place: number | null = null;

  /** Stops the source after a fade, and takes it out of the graph when it has ended. */
  const release = (seconds: number) => {
    if (!source || !fade) return;
    const now = context.currentTime;
    const retiring = source;
    const gain = fade;
    source = null;
    fade = null;
    if (context.state !== 'running' || now < startedAt) {
      // A stopped clock or an unheard source needs no fade.
      retiring.onended = null;
      retiring.stop(now);
      retiring.disconnect();
      gain.disconnect();
      return;
    }
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, seconds / CONSTANTS);
    retiring.stop(now + seconds);
    retiring.onended = () => {
      retiring.disconnect();
      gain.disconnect();
    };
  };

  const start = () => {
    if (!loop || source) return;
    const { volume: bus } = ensureChain();
    const at = context.currentTime + LEAD;
    const offset = place ?? loop.loopStart;
    const node = context.createBufferSource();
    const gain = context.createGain();
    node.buffer = loop.buffer;
    node.loop = true;
    node.loopStart = loop.loopStart;
    node.loopEnd = loop.loopEnd;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loop.gain, at + START);
    node.connect(gain);
    gain.connect(bus);
    node.onended = () => {
      node.disconnect();
      gain.disconnect();
      if (source === node) { source = null; fade = null; }
    };
    source = node;
    fade = gain;
    startedAt = at;
    startOffset = offset;
    place = null;
    node.start(at, offset);
  };

  /** Where the loop is now, in seconds into the buffer, for a pause that keeps the place. */
  const heard = () => {
    if (!source || !loop) return place;
    const around = loop.loopEnd - loop.loopStart;
    const into = startOffset - loop.loopStart + Math.max(0, context.currentTime - startedAt);
    return loop.loopStart + (into % around);
  };

  return {
    open(next) {
      release(SWITCH);
      place = null;
      loop = next;
    },
    play: start,
    pause(cut = false) {
      place = heard();
      release(cut ? CUT : PAUSE);
    },
    end() {
      const fade = source && context.state === 'running' && context.currentTime >= startedAt ? SWITCH : 0;
      release(SWITCH);
      place = null;
      loop = null;
      return fade;
    },
    close(seconds = CLOSE) {
      release(seconds);
      place = null;
      loop = null;
    },
    setVolume(next) {
      level = next;
      chain?.volume.gain.setTargetAtTime(next, context.currentTime, SMOOTH);
    },
    duck(at, share) {
      if (!chain) return;
      chain.duck.gain.setTargetAtTime(share, at, DIP.down);
      chain.duck.gain.setTargetAtTime(1, at + DIP.hold, DIP.back);
    },
    get playing() { return source !== null; },
    get voices() { return source === null ? 0 : 1; },
  };
}
