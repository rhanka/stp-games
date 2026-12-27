import type { TuneId } from './texts';

export type Accidental = '♯' | '♭';

export interface Tone {
  readonly pitch: number;
  readonly accidental?: Accidental;
  /** Quarter-note beats from the first played note, including rests. */
  readonly beat: number;
  readonly beats: number;
}

// These are the written labels used below, mapped to MIDI pitches for the instruments.
const PITCH = {
  C3: 48, F3: 53, G3: 55, A3: 57, Bb3: 58,
  C4: 60, Db4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, 'F#4': 66, G4: 67, Ab4: 68, 'G#4': 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, D5: 74, Eb5: 75, 'D#5': 75, E5: 76, F5: 77, 'F#5': 78, G5: 79, A5: 81,
} as const;

type Pitch = keyof typeof PITCH;
type Entry = Pitch | 'rest' | readonly [pitch: Pitch | 'rest', beats: number];

function melody(bpm: number, bars: readonly (readonly Entry[])[]) {
  let beat = 0;
  const tones: Tone[] = [];
  for (const bar of bars) {
    for (const entry of bar) {
      const [name, beats] = typeof entry === 'string' ? [entry, 1] : entry;
      if (name !== 'rest') {
        const accidental = name[1] === '#' ? '♯' : name[1] === 'b' ? '♭' : undefined;
        tones.push({ pitch: PITCH[name], accidental, beat, beats });
      }
      beat += beats;
    }
  }
  return { bpm, tones };
}

// Hand-entered melody lines. Editions, pages, and editorial choices are in PROVENANCE.md.
export const tunes = {
  ode: melody(104, [
    [['F#4', 2], 'G4', 'A4'],
    ['A4', 'G4', 'F#4', 'E4'],
    [['D4', 2], 'E4', 'F#4'],
    [['F#4', 1.5], ['E4', 0.5], ['E4', 2]],
    [['F#4', 2], 'G4', 'A4'],
    ['A4', 'G4', 'F#4', 'E4'],
    [['D4', 2], 'E4', 'F#4'],
    [['E4', 1.5], ['D4', 0.5], ['D4', 2]],
  ]),
  mozart: melody(104, [
    ['C5', 'C5'], ['G5', 'G5'], ['A5', 'A5'], ['G5', 'G5'],
    ['F5', 'F5'], ['E5', 'E5'], ['D5', ['D5', 0.75], ['E5', 0.25]], [['C5', 2]],
    ['G5', 'G5'], ['F5', 'F5'], ['E5', 'E5'], ['D5', 'D5'],
    ['G5', 'G5'], ['F5', 'F5'], ['E5', ['E5', 0.75], ['F5', 0.25]], ['E5', 'D5'],
    ['C5', 'C5'], ['G5', 'G5'], ['A5', 'A5'], ['G5', 'G5'],
    ['F5', 'F5'], ['E5', 'E5'], ['D5', ['D5', 0.75], ['E5', 0.25]], [['C5', 2]],
  ]),
  fifth: melody(112, [
    [['G4', 0.5], ['G4', 0.5], ['G4', 0.5]], [['Eb4', 3.5], ['rest', 0.5]],
    [['F4', 0.5], ['F4', 0.5], ['F4', 0.5]], [['D4', 5.5]],
  ]),
  largo: melody(52, [
    [['F4', 0.75], ['Ab4', 0.25], 'Ab4', ['F4', 0.75], ['Eb4', 0.25], 'Db4'],
    [['Eb4', 0.75], ['F4', 0.25], ['Ab4', 0.75], ['F4', 0.25], ['Eb4', 2]],
    [['F4', 0.75], ['Ab4', 0.25], 'Ab4', ['F4', 0.75], ['Eb4', 0.25], 'Db4'],
    [['Eb4', 0.5], ['F4', 0.5], ['Eb4', 0.75], ['Db4', 0.25], ['Db4', 2]],
  ]),
  brahms: melody(88, [
    [['G4', 0.5], ['G4', 0.5]],
    [['Bb4', 1.5], ['G4', 0.5], 'G4'],
    ['Bb4', 'rest', ['G4', 0.5], ['Bb4', 0.5]],
    ['Eb5', ['D5', 1.5], ['C5', 0.5]],
    ['C5', 'Bb4', ['F4', 0.5], ['G4', 0.5]],
    ['Ab4', 'F4', ['F4', 0.5], ['G4', 0.5]],
    ['Ab4', 'rest', ['F4', 0.5], ['Ab4', 0.5]],
    [['D5', 0.5], ['C5', 0.5], 'Bb4', 'D5'],
    [['Eb5', 2]],
  ]),
  elise: melody(60, [
    [['E5', 0.25], ['D#5', 0.25]],
    [['E5', 0.25], ['D#5', 0.25], ['E5', 0.25], ['B4', 0.25], ['D5', 0.25], ['C5', 0.25]],
    [['A4', 0.5], ['rest', 0.25], ['C4', 0.25], ['E4', 0.25], ['A4', 0.25]],
    [['B4', 0.5], ['rest', 0.25], ['E4', 0.25], ['G#4', 0.25], ['B4', 0.25]],
    [['C5', 0.5], ['rest', 0.25], ['E4', 0.25], ['E5', 0.25], ['D#5', 0.25]],
    [['E5', 0.25], ['D#5', 0.25], ['E5', 0.25], ['B4', 0.25], ['D5', 0.25], ['C5', 0.25]],
    [['A4', 0.5], ['rest', 0.25], ['C4', 0.25], ['E4', 0.25], ['A4', 0.25]],
    [['B4', 0.5], ['rest', 0.25], ['E4', 0.25], ['C5', 0.25], ['B4', 0.25]],
    ['A4'],
  ]),
  minuet: melody(112, [
    ['D5', ['G4', 0.5], ['A4', 0.5], ['B4', 0.5], ['C5', 0.5]],
    ['D5', 'G4', 'G4'],
    ['E5', ['C5', 0.5], ['D5', 0.5], ['E5', 0.5], ['F#5', 0.5]],
    ['G5', 'G4', 'G4'],
    ['C5', ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5]],
    ['B4', ['C5', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5]],
    ['F#4', ['G4', 0.5], ['A4', 0.5], ['B4', 0.5], ['G4', 0.5]],
    [['A4', 3]],
  ]),
  farmer: melody(108, [
    [['C3', 0.5]],
    [['F3', 1.5], ['A3', 0.5], ['C4', 1.5], ['F3', 0.5]],
    [['Bb3', 0.5], ['D4', 0.5], ['F4', 0.5], ['D4', 0.5], ['C4', 1.5], ['A3', 0.5]],
    [['Bb3', 0.5], ['G3', 0.5], ['C3', 0.5], ['Bb3', 0.5], ['A3', 0.5], ['F3', 0.5], ['C3', 0.5], ['A3', 0.5]],
  ]),
} satisfies Record<TuneId, ReturnType<typeof melody>>;
