/** Makes the samples of the instruments once each, and keeps them. */
import { type EffectName, EFFECTS } from './effects';
import { INSTRUMENTS, type InstrumentId } from './instruments';
import { RATE } from './synthesis';

/** One sample serves three neighbouring notes: its own pitch, a semitone lower and a semitone higher. */
const STEP = 3;

export interface Sample {
  readonly buffer: AudioBuffer;
  /** Speed that gives the pitch asked for. */
  readonly rate: number;
}

export interface Samples {
  note(instrument: InstrumentId, pitch: number | null): Sample;
  /** Makes an effect, once: a millisecond or more, so never inside a frame of a round. */
  makeEffect(name: EffectName): void;
  /** Undefined as long as it is not made. */
  effect(name: EffectName): AudioBuffer | undefined;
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

export function createSamples(context: BaseAudioContext): Samples {
  const notes = new Map<InstrumentId, Map<number, AudioBuffer>>();
  const effects = new Map<EffectName, AudioBuffer>();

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
      if (!effects.has(name)) effects.set(name, store(EFFECTS[name].make()));
    },
    effect: (name) => effects.get(name),
    keep(instruments) {
      for (const instrument of [...notes.keys()]) if (!instruments.has(instrument)) notes.delete(instrument);
    },
  };
}
