/**
 * A recorded loop as a music of the site: one file per piece, decoded and played round and round with exact
 * loop points. The package `@sentropic/sound` plays scores only (its `pieces` give `Piece` data), and its
 * mixer is private, so this file owns what a recording needs and `door.ts` joins it to the engine: its own
 * gain for the music volume, a gentle limiter of its own, and the ducking that `door.ts` sees through every
 * effect. The numbers of the chain mirror the package's private mixer (compressor, headroom, ceiling, fades,
 * dip); docs/MUSIC.md says what the package would need for this file to go upstream and the chain to be
 * shared again. The loop points come from `recorded-loops.ts`, made by `scripts/music/loops.mjs`, which
 * measures them in the decoded buffer of the shipped file: the files are MP3 without a Xing/LAME tag, so no
 * browser trims the encoder's silence differently and the same points are exact everywhere.
 */
import { RECORDED_LOOPS } from './recorded-loops';

export type RecordedId = keyof typeof RECORDED_LOOPS;

/** True for the id of a recorded piece, as opposed to a score world. */
export const isRecorded = (id: string): id is RecordedId => Object.hasOwn(RECORDED_LOOPS, id);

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
/** How far the decoded length may stand from the measured one, in samples of the file: a decoder that
 *  trimmed the encoder's silence anyway would shift the loop points, and the file is then refused. */
const LENGTH_TOLERANCE = 3;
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
  /** Prepares a piece: loads and decodes its file, and plays it once `play` is called. A file that cannot
   *  be loaded leaves the round without this music, with a warning, and `onError` is called if given. */
  open(id: RecordedId, onError?: (error: unknown) => void): void;
  /** The round goes, or goes on: starts the piece, or resumes it from the place a pause kept. */
  play(): void;
  /** A short fade, or a cut when the page itself is leaving, then silence. The place in the loop is kept
   *  for the next `play`. No timer is left running. */
  pause(cut?: boolean): void;
  /** Leaves the music with a short fade; the place is not kept. */
  end(): void;
  /** Leaves the music with a fade and releases the decoded buffer and the download. */
  close(fade?: number): void;
  /** The music volume, from 0 to 1, with the calibration gain of the piece. */
  setVolume(volume: number): void;
  /** Lowers the music for a moment, as the package's mixer does under an effect that ducks. */
  duck(at: number, share: number): void;
  /** True while a source plays or waits to play. */
  readonly playing: boolean;
  /** Engine sounds that play or wait to play: 0 or 1. */
  readonly voices: number;
}

/** Fetches and decodes a file of `public/`, as `pitched.ts` downloads its samples. */
function download(context: BaseAudioContext, file: string, signal: AbortSignal): Promise<AudioBuffer> {
  return fetch(new URL(file, document.baseURI), { signal }).then((response) => {
    if (!response.ok) throw new Error(`Music unavailable: ${response.status}`);
    return response.arrayBuffer();
  }).then((data) => context.decodeAudioData(data));
}

export function createRecorded(
  context: BaseAudioContext,
  load: (file: string, signal: AbortSignal) => Promise<AudioBuffer> = (file, signal) => download(context, file, signal),
): RecordedMusic {
  /** The chain, made on the first piece: the music volume, the duck, and a gentle limiter of its own —
   *  the compressor, headroom and ceiling of the package's mixer, which this file cannot reach. */
  let chain: { volume: GainNode; duck: GainNode } | undefined;
  const ensureChain = () => {
    if (chain) return chain;
    const volume = context.createGain();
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

  let id: RecordedId | null = null;
  let buffer: AudioBuffer | null = null;
  let controller: AbortController | null = null;
  let source: AudioBufferSourceNode | null = null;
  let fade: GainNode | null = null;
  let startedAt = 0;
  let startOffset = 0;
  /** Seconds into the buffer where the next `play` resumes; null: from the loop start. */
  let place: number | null = null;
  let wanted = false;
  let paused = false;
  let volume = 1;

  const entry = () => RECORDED_LOOPS[id!];
  const loopStart = () => entry().loopStart / entry().rate;
  const loopSeconds = () => (entry().loopEnd - entry().loopStart) / entry().rate;

  /** Stops the source after a fade, and takes it out of the graph when it has ended. */
  const release = (seconds: number) => {
    if (!source || !fade) return;
    const now = context.currentTime;
    const retiring = source;
    const gain = fade;
    source = null;
    fade = null;
    if (context.state !== 'running') {
      // Without a running clock no source tells its end: stop at once, as the package's mixer drops them.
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
    if (!buffer || !id || source) return;
    const { volume: bus } = ensureChain();
    const at = context.currentTime + LEAD;
    const offset = place ?? loopStart();
    const node = context.createBufferSource();
    const gain = context.createGain();
    node.buffer = buffer;
    node.loop = true;
    node.loopStart = loopStart();
    node.loopEnd = entry().loopEnd / entry().rate;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + START);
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
    if (!source || !id) return place;
    const into = startOffset - loopStart() + (context.currentTime - startedAt);
    const around = loopSeconds();
    return loopStart() + ((into % around) + around) % around;
  };

  return {
    open(next, onError) {
      controller?.abort();
      release(SWITCH); // the last music of the round before, as the package's hush fades it
      place = null;
      buffer = null;
      wanted = false;
      paused = false;
      id = next;
      const mine = (controller = new AbortController());
      const wantedStill = () => controller === mine && !mine.signal.aborted && id === next;
      load(entry().file, mine.signal).then((decoded) => {
        if (!wantedStill()) return;
        const expected = entry().samples / entry().rate;
        if (Math.abs(decoded.duration - expected) > LENGTH_TOLERANCE / entry().rate) {
          throw new Error(`Music decoded at ${decoded.duration}s, expected ${expected}s: its loop points would not be exact`);
        }
        buffer = decoded;
        ensureChain().volume.gain.setTargetAtTime(volume * entry().gain, context.currentTime, SMOOTH);
        if (wanted && !paused) start();
      }).catch((error: unknown) => {
        if (!wantedStill()) return;
        console.warn('The music cannot be loaded.', error);
        onError?.(error);
      });
    },
    play() {
      wanted = true;
      paused = false;
      if (buffer) start();
    },
    pause(cut = false) {
      wanted = false;
      paused = true;
      place = heard();
      release(cut ? CUT : PAUSE);
    },
    end() {
      wanted = false;
      paused = true;
      place = null;
      release(SWITCH);
    },
    close(seconds = CLOSE) {
      controller?.abort();
      controller = null;
      wanted = false;
      paused = true;
      place = null;
      buffer = null;
      id = null;
      release(seconds);
    },
    setVolume(next) {
      volume = next;
      if (chain && id) chain.volume.gain.setTargetAtTime(next * entry().gain, context.currentTime, SMOOTH);
    },
    duck(at, share) {
      if (!chain) return;
      chain.duck.gain.setTargetAtTime(share, at, DIP.down);
      chain.duck.gain.setTargetAtTime(1, at + DIP.hold, DIP.back);
    },
    get playing() { return source !== null || (wanted && buffer !== null); },
    get voices() { return source === null ? 0 : 1; },
  };
}
