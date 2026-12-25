/** Makes the samples of the instruments once each, and keeps them. */
import { INSTRUMENTS, type InstrumentId } from './instruments.js';
import { RATE } from './synthesis.js';

/** One sample serves three neighbouring notes: its own pitch, a semitone lower and a semitone higher. */
const STEP = 3;

/** A short sound, as data. */
export interface Effect {
  readonly level: number;
  /** Set when it has notes, which must agree with the music. A glide passes between them: the notes are those where it starts and where it goes. */
  readonly tuned?: true | 'glide';
  /** Semitones added in turn, one for each time it is heard: a sound that comes often then makes a small tune. */
  readonly steps?: readonly number[];
  /** What is left of the music for a moment, under an effect that has something to say. */
  readonly duck?: number;
  /** Its samples, `RATE` for a second. */
  make(): Float32Array;
}

export interface Sample {
  readonly buffer: AudioBuffer;
  /** Speed that gives the pitch asked for. */
  readonly rate: number;
}

export interface Samples<Name extends string = string> {
  note(instrument: InstrumentId, pitch: number | null): Sample;
  /** Makes an effect, once: a millisecond or more, so never inside a frame of a round. */
  makeEffect(name: Name): void;
  /** Undefined as long as it is not made. */
  effect(name: Name): AudioBuffer | undefined;
  /** Forgets the notes of the other instruments. */
  keep(instruments: ReadonlySet<InstrumentId>): void;
}

/** Lets the page draw one picture, and answer, before going on. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 16));
/** Milliseconds of work between two breaths. */
const SLICE = 4;

/** Runs through `work` in short slices, so that no frame waits for it. Stops when `wanted` turns false. */
export async function inSlices(work: Iterable<unknown>, wanted: () => boolean): Promise<void> {
  await breathe();
  let since = performance.now();
  for (const _ of work) {
    if (!wanted()) return;
    if (performance.now() - since < SLICE) continue;
    await breathe();
    if (!wanted()) return;
    since = performance.now();
  }
}

export function createSamples<Name extends string>(context: BaseAudioContext, effects: Readonly<Record<Name, Effect>>): Samples<Name> {
  const notes = new Map<InstrumentId, Map<number, AudioBuffer>>();
  const made = new Map<Name, AudioBuffer>();

  const store = (data: Float32Array) => {
    const buffer = context.createBuffer(1, data.length, RATE);
    buffer.getChannelData(0).set(data);
    return buffer;
  };
  const rootOf = (instrument: InstrumentId, pitch: number | null) =>
    pitch === null || INSTRUMENTS[instrument].range === null ? 0 : Math.round(pitch / STEP) * STEP;
  const bufferOf = (instrument: InstrumentId, root: number) => {
    let own = notes.get(instrument);
    if (!own) notes.set(instrument, (own = new Map()));
    let buffer = own.get(root);
    if (!buffer) own.set(root, (buffer = store(INSTRUMENTS[instrument].make(root))));
    return buffer;
  };

  return {
    note(instrument, pitch) {
      const root = rootOf(instrument, pitch);
      return { buffer: bufferOf(instrument, root), rate: root === 0 ? 1 : 2 ** ((pitch! - root) / 12) };
    },
    makeEffect(name) {
      if (!made.has(name)) made.set(name, store(effects[name].make()));
    },
    effect: (name) => made.get(name),
    keep(instruments) {
      for (const instrument of [...notes.keys()]) if (!instruments.has(instrument)) notes.delete(instrument);
    },
  };
}
