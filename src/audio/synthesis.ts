/** Sound made from numbers: every function adds to, or changes, an array of samples. No Web Audio here, so the tests can read it. */
import { createRandom } from '../core/random';

/** Samples per second of everything that is made here. The browser converts it to the rate of the device. */
export const RATE = 24_000;

export const samplesFor = (seconds: number) => new Float32Array(Math.ceil(seconds * RATE));

export interface Partial {
  /** In hertz. */
  readonly frequency: number;
  readonly level: number;
  /** Seconds to fall by 60 dB. */
  readonly decay: number;
}

/** Adds sines that die away. Each one costs two multiplications per sample. */
export function addPartials(out: Float32Array, partials: readonly Partial[], from = 0): void {
  const first = Math.round(from * RATE);
  for (const { frequency, level, decay } of partials) {
    if (frequency >= RATE * 0.45) continue; // it would fold back as a false note
    const angle = (2 * Math.PI * frequency) / RATE;
    const fall = 10 ** (-3 / (decay * RATE));
    const a = 2 * fall * Math.cos(angle);
    const b = -fall * fall;
    let before = 0;
    let current = level * fall * Math.sin(angle);
    const end = Math.min(out.length, first + Math.ceil(decay * 1.2 * RATE));
    for (let i = first + 1; i < end; i++) {
      out[i] += current;
      const next = a * current + b * before;
      before = current;
      current = next;
    }
  }
}

/** Adds a sine that glides from one frequency to another, and dies away. */
export function addGlide(out: Float32Array, start: number, end: number, glide: number, level: number, decay: number, from = 0): void {
  const first = Math.round(from * RATE);
  const last = Math.min(out.length, first + Math.ceil(decay * 1.4 * RATE));
  let phase = 0;
  for (let i = first; i < last; i++) {
    const time = (i - first) / RATE;
    phase += (2 * Math.PI * (end + (start - end) * Math.exp(-time / glide))) / RATE;
    out[i] += level * Math.sin(phase) * 10 ** ((-3 * time) / decay);
  }
}

export interface Noise {
  readonly level: number;
  readonly decay: number;
  /** Hertz kept, between two gentle slopes. */
  readonly low: number;
  readonly high: number;
  readonly attack?: number;
  readonly from?: number;
}

/** Adds a breath of filtered noise, always the same one. */
export function addNoise(out: Float32Array, { level, decay, low, high, attack = 0.001, from = 0 }: Noise): void {
  const random = createRandom(7);
  const keepHigh = 1 - Math.exp((-2 * Math.PI * high) / RATE);
  const keepLow = 1 - Math.exp((-2 * Math.PI * low) / RATE);
  const first = Math.round(from * RATE);
  const last = Math.min(out.length, first + Math.ceil(decay * 1.4 * RATE));
  let smooth = 0;
  let slow = 0;
  for (let i = first; i < last; i++) {
    const time = (i - first) / RATE;
    smooth += keepHigh * (random() * 2 - 1 - smooth);
    slow += keepLow * (smooth - slow);
    out[i] += level * (smooth - slow) * Math.min(1, time / attack) * 10 ** ((-3 * time) / decay);
  }
}

const COMBS = [0.0297, 0.0371, 0.0411, 0.0437];
const PASSES = [0.005, 0.0017];

/** Adds the echo of a small room. Made once with the sound, it costs nothing while the music plays. */
export function addRoom(out: Float32Array, share: number, seconds: number): void {
  const wet = new Float32Array(out.length);
  for (const delay of COMBS) {
    const size = Math.round(delay * RATE);
    const back = 10 ** ((-3 * delay) / seconds);
    const line = new Float32Array(size);
    let soft = 0;
    for (let i = 0, at = 0; i < out.length; i++) {
      const echo = line[at];
      soft += 0.5 * (echo - soft); // walls keep the high sounds
      line[at] = out[i] + back * soft;
      wet[i] += echo / COMBS.length;
      if (++at === size) at = 0;
    }
  }
  for (const delay of PASSES) {
    const size = Math.round(delay * RATE);
    const line = new Float32Array(size);
    for (let i = 0, at = 0; i < out.length; i++) {
      const echo = line[at];
      const input = wet[i] + 0.6 * echo;
      line[at] = input;
      wet[i] = echo - 0.6 * input;
      if (++at === size) at = 0;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] += share * wet[i];
}

/** Starts and ends at zero, so that nothing clicks, and gives every sound the same peak. */
export function finish(out: Float32Array, attack = 0.002, release = 0.03): Float32Array {
  const rise = Math.max(1, Math.round(attack * RATE));
  const fall = Math.round(release * RATE);
  for (let i = 0; i < rise; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
  for (let i = 0; i < fall; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fall);
  return level(out);
}

function level(out: Float32Array): Float32Array {
  let peak = 0;
  for (const value of out) peak = Math.max(peak, Math.abs(value));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] /= peak;
  return out;
}

/** Filtered noise without beginning or end: its last moments melt into its first ones. */
export function noiseLoop(seconds: number, low: number, high: number): Float32Array {
  const long = samplesFor(seconds + 0.1);
  addNoise(long, { level: 1, decay: 1e9, low, high });
  const out = long.slice(0, samplesFor(seconds).length);
  const over = long.length - out.length;
  for (let i = 0; i < over; i++) {
    const share = i / over;
    out[i] = out[i] * Math.sqrt(share) + long[out.length + i] * Math.sqrt(1 - share);
  }
  return level(out);
}

/** A sound without beginning or end: every partial turns a whole number of times in `seconds`. */
export function loopOf(seconds: number, partials: readonly { frequency: number; level: number }[]): Float32Array {
  const out = samplesFor(seconds);
  partials.forEach(({ frequency, level: strength }, index) => {
    const turns = Math.round((frequency * out.length) / RATE);
    const angle = (2 * Math.PI * turns) / out.length;
    for (let i = 0; i < out.length; i++) out[i] += strength * Math.sin(angle * i + index * 2.4);
  });
  return level(out);
}
