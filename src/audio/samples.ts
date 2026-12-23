/** Makes the samples of the instruments once each, and keeps them. */
import type { SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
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
  effect(name: SoundEffect): AudioBuffer;
  /** Makes these notes in short slices, so that no frame waits for them. Stops when `wanted` turns false. */
  prepare(notes: Iterable<readonly [InstrumentId, number | null]>, wanted: () => boolean): Promise<void>;
  /** Forgets the notes of the other instruments. */
  keep(instruments: ReadonlySet<InstrumentId>): void;
}

/** Lets the page draw and answer before going on. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
/** Milliseconds of work between two breaths. */
const SLICE = 4;

export function createSamples(context: BaseAudioContext): Samples {
  const notes = new Map<InstrumentId, Map<number, AudioBuffer>>();
  const effects = new Map<SoundEffect, AudioBuffer>();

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
    effect(name) {
      let buffer = effects.get(name);
      if (!buffer) effects.set(name, (buffer = store(EFFECTS[name].make())));
      return buffer;
    },
    async prepare(wantedNotes, wanted) {
      let since = performance.now();
      for (const [instrument, pitch] of wantedNotes) {
        if (!wanted()) return;
        bufferOf(instrument, rootOf(instrument, pitch));
        if (performance.now() - since < SLICE) continue;
        await breathe();
        since = performance.now();
      }
    },
    keep(instruments) {
      for (const instrument of [...notes.keys()]) if (!instruments.has(instrument)) notes.delete(instrument);
    },
  };
}
