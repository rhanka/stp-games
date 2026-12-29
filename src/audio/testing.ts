/**
 * An audio context for the tests: the few nodes that the mixer uses, computed in plain numbers. Its clock moves with `run`, which
 * returns what the loudspeakers would have received. The compressor follows the curve and the make-up gain of the Web Audio
 * specification with a simpler detector, so levels are close to those of a browser, not equal to them.
 */
export { CEILING } from './mixer.js';
export { turnsOf } from './player.js';

type Event = { kind: 'set' | 'line' | 'target'; time: number; value: number; constant: number };

const BLOCK = 128;

class Param {
  private events: Event[] = [];
  constructor(private base: number) {}
  get value() { return this.base; }
  set value(value: number) { this.base = value; }
  private add(kind: Event['kind'], value: number, time: number, constant = 0) {
    if (![value, time, constant].every(Number.isFinite) || time < 0) throw new Error(`Bad automation: ${kind} ${value} ${time} ${constant}`);
    const index = this.events.findIndex((event) => event.time > time);
    this.events.splice(index < 0 ? this.events.length : index, 0, { kind, time, value, constant });
  }
  setValueAtTime(value: number, time: number) { this.add('set', value, time); }
  linearRampToValueAtTime(value: number, time: number) { this.add('line', value, time); }
  setTargetAtTime(value: number, time: number, constant: number) { this.add('target', value, time, constant); }
  cancelScheduledValues(time: number) { this.events = this.events.filter((event) => event.time < time); }
  /** True once something was planned: its value is then not that of the start. */
  get moves() { return this.events.length > 0; }
  /** True when the value may turn or jump between these two times. */
  changes(from: number, to: number) { return this.events.some(({ time }) => time >= from && time <= to); }
  at(time: number): number {
    let value = this.base;
    let since = 0;
    let target: Event | null = null;
    const settle = (until: number) => (target ? target.value + (value - target.value) * Math.exp(-(until - since) / target.constant) : value);
    for (const event of this.events) {
      if (event.time > time) {
        return event.kind === 'line' ? value + ((event.value - value) * (time - since)) / (event.time - since) : settle(time);
      }
      value = event.kind === 'target' ? settle(event.time) : event.value;
      target = event.kind === 'target' ? event : null;
      since = event.time;
    }
    return settle(time);
  }
}

type Stereo = [Float32Array, Float32Array];
const silence = (): Stereo => [new Float32Array(BLOCK), new Float32Array(BLOCK)];
/** What a source gives before its start and after its end. Never written to. */
const NOTHING = silence();

class Node extends EventTarget {
  readonly inputs = new Set<Node>();
  private outputs = new Set<Node>();
  private done = -1;
  private last: Stereo = silence();
  constructor(readonly context: TestContext) { super(); }
  /** True for a node that gives silence for silence. */
  protected get skips() { return true; }
  connect(to: Node) {
    to.inputs.add(this);
    this.outputs.add(to);
  }
  disconnect(destination?: Node) {
    if (destination) {
      if (!this.outputs.delete(destination)) throw new DOMException('No such connection.', 'InvalidAccessError');
      destination.inputs.delete(this);
      return;
    }
    for (const to of this.outputs) to.inputs.delete(this);
    this.outputs.clear();
  }
  pull(frame: number): Stereo {
    if (this.done !== frame) {
      this.done = frame;
      const mix = silence();
      let heard = false;
      for (const input of this.inputs) {
        const from = input.pull(frame);
        if (from === NOTHING) continue;
        heard = true;
        for (let i = 0; i < BLOCK; i++) {
          mix[0][i] += from[0][i];
          mix[1][i] += from[1][i];
        }
      }
      this.last = heard || !this.skips ? this.process(mix, frame) : NOTHING;
    }
    return this.last;
  }
  protected process(input: Stereo, _frame: number): Stereo { return input; }
}

class Gain extends Node {
  readonly gain = new Param(1);
  protected override process(input: Stereo, frame: number) {
    const [left, right] = input;
    const [start, end] = [frame / this.context.sampleRate, (frame + BLOCK) / this.context.sampleRate];
    const exact = this.gain.changes(start, end);
    const from = this.gain.at(start);
    const step = (this.gain.at(end) - from) / BLOCK;
    for (let i = 0; i < BLOCK; i++) {
      const gain = exact ? this.gain.at((frame + i) / this.context.sampleRate) : from + step * i;
      left[i] *= gain;
      right[i] *= gain;
    }
    return input;
  }
}

class Panner extends Node {
  readonly pan = new Param(0);
  protected override process(input: Stereo) {
    // Every source is mono here: the two sides are equal.
    const angle = ((this.pan.value + 1) * Math.PI) / 4;
    return [input[0].map((value) => value * Math.cos(angle)), input[1].map((value) => value * Math.sin(angle))] as Stereo;
  }
}

class Shaper extends Node {
  curve: Float32Array | null = null;
  protected override process(input: Stereo) {
    const curve = this.curve!;
    const shape = (value: number) => {
      this.context.beforeCeiling = Math.max(this.context.beforeCeiling, Math.abs(value));
      const place = ((Math.min(1, Math.max(-1, value)) + 1) / 2) * (curve.length - 1);
      const low = Math.min(curve.length - 2, Math.floor(place));
      return curve[low] + (curve[low + 1] - curve[low]) * (place - low);
    };
    return [input[0].map(shape), input[1].map(shape)] as Stereo;
  }
}

class Compressor extends Node {
  readonly threshold = new Param(-24);
  readonly knee = new Param(30);
  readonly ratio = new Param(12);
  readonly attack = new Param(0.003);
  readonly release = new Param(0.25);
  private gain = 1;
  protected override get skips() { return false; }
  private curve(level: number) {
    const [threshold, knee, ratio] = [this.threshold.value, this.knee.value, this.ratio.value];
    const over = level - threshold;
    if (over <= 0) return level;
    // A slope of 1 at the start of the knee, of 1 / ratio at its end.
    if (over < knee) return level - ((1 - 1 / ratio) * over * over) / (2 * knee);
    return threshold + knee - ((1 - 1 / ratio) * knee) / 2 + (over - knee) / ratio;
  }
  protected override process(input: Stereo) {
    const makeUp = 10 ** ((-0.6 * this.curve(0)) / 20);
    const step = (seconds: number) => 1 - Math.exp(-1 / (seconds * this.context.sampleRate));
    const [down, up] = [step(this.attack.value), step(this.release.value)];
    for (let i = 0; i < BLOCK; i++) {
      const peak = Math.max(Math.abs(input[0][i]), Math.abs(input[1][i]), 1e-6);
      const level = 20 * Math.log10(peak);
      const wanted = 10 ** ((this.curve(level) - level) / 20);
      this.gain += (wanted < this.gain ? down : up) * (wanted - this.gain);
      input[0][i] *= this.gain * makeUp;
      input[1][i] *= this.gain * makeUp;
    }
    return input;
  }
}

class Source extends Node {
  buffer: { data: Float32Array; duration: number; sampleRate: number } | null = null;
  loop = false;
  onended: (() => void) | null = null;
  readonly playbackRate = new Param(1);
  startsAt = Infinity;
  stopsAt = Infinity;
  /** Where it is in its samples, for a speed that changes. */
  private along = 0;
  start(at = 0) {
    if (this.startsAt !== Infinity) throw new Error('Started twice');
    this.startsAt = at;
    this.context.sources.add(this);
  }
  stop(at = 0) {
    if (this.startsAt === Infinity) throw new Error('Stopped before its start');
    this.stopsAt = at;
  }
  get endsAt() {
    return this.loop ? this.stopsAt : Math.min(this.stopsAt, this.startsAt + this.buffer!.duration / this.playbackRate.value);
  }
  protected override get skips() { return false; }
  protected override process(input: Stereo, frame: number) {
    const rate = this.context.sampleRate;
    if ((frame + BLOCK) / rate <= this.startsAt || frame / rate >= this.endsAt) return NOTHING;
    const { data, sampleRate } = this.buffer!;
    const moves = this.playbackRate.moves;
    const speed = (sampleRate * this.playbackRate.at(frame / this.context.sampleRate)) / this.context.sampleRate;
    for (let i = 0; i < BLOCK; i++) {
      const time = (frame + i) / this.context.sampleRate;
      if (time < this.startsAt || time >= this.stopsAt) continue;
      let place = moves ? (this.along += speed) : (time - this.startsAt) * this.context.sampleRate * speed;
      if (this.loop) place %= data.length;
      const low = Math.floor(place);
      if (low >= data.length) continue;
      const next = this.loop ? data[(low + 1) % data.length] : data[low + 1] ?? 0;
      input[0][i] = input[1][i] = data[low] + (next - data[low]) * (place - low);
    }
    return input;
  }
}

export class TestContext {
  readonly sampleRate = 24_000;
  readonly destination = new Node(this);
  readonly sources = new Set<Source>();
  state: 'suspended' | 'running' | 'interrupted' | 'closed' = 'running';
  /** Highest level that reached the ceiling of the mixer. */
  beforeCeiling = 0;
  /** Most sounds heard together. */
  busiest = 0;
  private frame = 0;
  get currentTime() { return this.frame / this.sampleRate; }
  resume = async () => { this.state = 'running'; };
  suspend = async () => { this.state = 'suspended'; };
  createGain() { return new Gain(this); }
  createStereoPanner() { return new Panner(this); }
  createWaveShaper() { return new Shaper(this); }
  createDynamicsCompressor() { return new Compressor(this); }
  createBufferSource() { return new Source(this); }
  createBuffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length);
    return { data, length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
  }

  /** Nodes that the loudspeakers still wait for. More of them after each round or pause would be a leak. */
  get nodes() {
    const found = new Set<Node>([this.destination]);
    for (const node of found) for (const input of node.inputs) found.add(input);
    return found.size;
  }

  /** Moves the clock on, and returns the two sides. With `deaf`, only the clock and the ends of the sounds: it is much faster. */
  run(seconds: number, deaf = false): Stereo {
    const blocks = this.state === 'running' ? Math.round((seconds * this.sampleRate) / BLOCK) : 0;
    const out: Stereo = [new Float32Array(deaf ? 0 : blocks * BLOCK), new Float32Array(deaf ? 0 : blocks * BLOCK)];
    for (let block = 0; block < blocks; block++) {
      if (!deaf) {
        const [left, right] = this.destination.pull(this.frame);
        out[0].set(left, block * BLOCK);
        out[1].set(right, block * BLOCK);
      }
      this.frame += BLOCK;
      let heard = 0;
      for (const source of [...this.sources]) {
        if (source.startsAt < this.currentTime) heard++;
        if (Math.min(source.endsAt) > this.currentTime) continue;
        this.sources.delete(source);
        source.onended?.();
        source.dispatchEvent(new Event('ended'));
      }
      this.busiest = Math.max(this.busiest, heard);
    }
    return out;
  }
}

export const createTestAudio = () => {
  const context = new TestContext();
  return { context, audio: context as unknown as AudioContext };
};

export const decibels = (value: number) => 20 * Math.log10(Math.max(value, 1e-9));

export function measure(samples: Float32Array) {
  let peak = 0;
  let sum = 0;
  for (const value of samples) {
    peak = Math.max(peak, Math.abs(value));
    sum += value * value;
  }
  return { peak, level: decibels(Math.sqrt(sum / samples.length)) };
}
