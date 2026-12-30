// SPDX-License-Identifier: Apache-2.0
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
  /** Immediately releases all sources and disconnects the output chain. */
  dispose(): void;
  /** The music volume, from 0 to 1, independent of the calibration gain of each piece. */
  setVolume(volume: number): void;
  /** Lowers the music for a moment, as the package's mixer does under an effect that ducks. */
  duck(at: number, share?: number, force?: number): void;
  /** True while a source plays or waits to play. */
  readonly playing: boolean;
  /** Sources scheduled, playing or fading out. */
  readonly voices: number;
}

interface Voice {
  source: AudioBufferSourceNode;
  fade: GainNode;
  at: number;
  offset: number;
  level: number;
}

export function createRecorded(context: BaseAudioContext, destination: AudioNode = context.destination): RecordedMusic {
  /** The chain, made on the first piece: the music volume, the duck, and a gentle limiter of its own —
   *  the compressor, headroom and ceiling of the package's mixer, which this file cannot reach. */
  let level = 1;
  let chain: { volume: GainNode; duck: GainNode; nodes: AudioNode[] } | undefined;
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
    ceiling.connect(destination);
    return (chain = { volume, duck, nodes: [volume, duck, compressor, headroom, ceiling] });
  };

  let loop: RecordedLoop | null = null;
  let active: Voice | null = null;
  let disposed = false;
  const retiring = new Set<Voice>();
  /** Seconds into the buffer where the next play resumes. */
  let place: number | null = null;

  const disconnect = (voice: Voice) => {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.fade.disconnect();
    retiring.delete(voice);
    if (active === voice) active = null;
  };

  const cut = (voice: Voice) => {
    voice.source.stop(context.currentTime);
    disconnect(voice);
  };

  /** Stops the source after a fade and keeps it available for an immediate cut meanwhile. */
  const release = (seconds: number) => {
    if (!active) return;
    const voice = active;
    const now = context.currentTime;
    if (seconds === 0 || context.state !== 'running' || now < voice.at) {
      cut(voice);
      return;
    }
    active = null;
    retiring.add(voice);
    const param = voice.fade.gain;
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      // This gain has a single linear ramp. Its value during that ramp follows the audio clock.
      const level = voice.level * Math.min(1, (now - voice.at) / START);
      param.cancelScheduledValues(now);
      param.setValueAtTime(level, now);
    }
    param.setTargetAtTime(0, now, seconds / CONSTANTS);
    voice.source.stop(now + seconds);
  };

  let holdUntil = -Infinity;
  let heldShare = 1;
  const futureDucks: { at: number; share: number }[] = [];

  const resetDuck = () => {
    holdUntil = -Infinity;
    heldShare = 1;
    futureDucks.length = 0;
    const param = chain?.duck.gain;
    if (param) {
      param.cancelScheduledValues(context.currentTime);
      param.setTargetAtTime(1, context.currentTime, DIP.back);
    }
  };

  const start = () => {
    if (!loop || active) return;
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
    const voice = { source: node, fade: gain, at, offset, level: loop.gain };
    node.onended = () => disconnect(voice);
    active = voice;
    place = null;
    node.start(at, offset);
  };

  /** Where the loop is now, for a pause that keeps the place. */
  const heard = () => {
    if (!active || !loop) return place;
    const around = loop.loopEnd - loop.loopStart;
    const into = active.offset - loop.loopStart + Math.max(0, context.currentTime - active.at);
    return loop.loopStart + (into % around);
  };

  return {
    open(next) {
      if (disposed) return;
      const { buffer, loopStart, loopEnd } = next;
      const start = Math.max(0, loopStart);
      const end = loopEnd === 0 ? buffer.duration : Math.min(loopEnd, buffer.duration);
      if (!Number.isFinite(loopStart) || !Number.isFinite(loopEnd) || !(end > start)) {
        throw new RangeError('Invalid recording loop bounds');
      }
      release(SWITCH);
      resetDuck();
      place = null;
      loop = { ...next, loopStart: start, loopEnd: end };
    },
    play: start,
    pause(immediate = false) {
      place = heard();
      if (immediate || context.state !== 'running') retiring.forEach(cut);
      release(immediate ? CUT : PAUSE);
      resetDuck();
    },
    end() {
      const fade = active && context.state === 'running' && context.currentTime >= active.at ? SWITCH : 0;
      release(SWITCH);
      place = null;
      loop = null;
      return fade;
    },
    close(seconds = CLOSE) {
      const fade = Number.isFinite(seconds) ? Math.max(0, seconds) : CLOSE;
      if (!fade || context.state !== 'running') retiring.forEach(cut);
      release(fade);
      resetDuck();
      place = null;
      loop = null;
    },
    dispose() {
      disposed = true;
      retiring.forEach(cut);
      release(0);
      resetDuck();
      place = null;
      loop = null;
      chain?.nodes.forEach((node) => node.disconnect());
      chain = undefined;
    },
    setVolume(next) {
      const target = Number.isFinite(next) ? Math.min(1, Math.max(0, next)) : 0;
      const running = context.state === 'running';
      if (running && target === level) return;
      level = target;
      const param = chain?.volume.gain;
      if (!param) return;
      const now = context.currentTime;
      param.cancelScheduledValues(now);
      if (running) param.setTargetAtTime(level, now, SMOOTH);
      else param.setValueAtTime(level, now);
    },
    duck(at, share = 1, force = 1) {
      if (!chain || !active || !Number.isFinite(at) || !Number.isFinite(share) || share >= 1) return;
      // Match the score mixer's first hit. Its attenuation of repeated hits is private to the engine.
      const hard = Number.isFinite(force) ? Math.min(1, Math.max(0, force)) : 1;
      if (hard === 0) return;
      if (hard < 1) share = 1 - (1 - share) * hard;
      const now = context.currentTime;
      const param = chain.duck.gain;
      while (futureDucks.length && futureDucks[0].at < now) {
        const hit = futureDucks.shift()!;
        heldShare = hit.at > holdUntil ? hit.share : Math.min(heldShare, hit.share);
        holdUntil = hit.at + DIP.hold;
      }
      futureDucks.push({ at: Math.max(now, at), share: Math.max(0, share) });
      futureDucks.sort((a, b) => a.at - b.at);
      // Rebuild the future envelope so delayed effects can arrive out of order. Keep the deepest
      // target until the last overlapping hold ends.
      param.cancelScheduledValues(now);
      let until = holdUntil;
      let target = heldShare;
      if (until >= now) param.setTargetAtTime(target, now, DIP.down);
      for (const hit of futureDucks) {
        if (hit.at > until) {
          if (until >= now) param.setTargetAtTime(1, until, DIP.back);
          target = 1;
        }
        const deeper = Math.min(target, hit.share);
        if (deeper < target || hit.at === now) param.setTargetAtTime(deeper, hit.at, DIP.down);
        target = deeper;
        until = hit.at + DIP.hold;
        if (hit.at === now) {
          heldShare = target;
          holdUntil = until;
        }
      }
      param.setTargetAtTime(1, until, DIP.back);
      // Future events that have since occurred become the baseline at the next call.
      while (futureDucks.length && futureDucks[0].at <= now) futureDucks.shift();
    },
    get playing() { return active !== null; },
    get voices() { return Number(active !== null) + retiring.size; },
  };
}
