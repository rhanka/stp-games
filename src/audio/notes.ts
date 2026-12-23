/** Pitches are MIDI numbers: 60 is C4, 69 is A4 at 440 Hz. */

const LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  /** Minor with a bright sixth: funk. */
  dorian: [0, 2, 3, 5, 7, 9, 10],
  /** Major with the low third and the low seventh beside its own: boogie, shuffle. */
  blues: [0, 2, 4, 3, 5, 7, 9, 10, 11],
} as const;
export type Mode = keyof typeof MODES;

/** Semitones above the root. The third tone is always the fifth of the chord. */
const QUALITIES: Readonly<Record<string, readonly number[]>> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
  6: [0, 4, 7, 9],
};

export const pitchClass = (pitch: number) => ((pitch % 12) + 12) % 12;

export const frequencyOf = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** `F#`, `Bb`: a number from 0 to 11. */
export function parseClass(name: string): number {
  const [, letter, sign] = /^([A-G])([#b]?)$/.exec(name) ?? [];
  if (!letter) throw new Error(`Unknown note: ${name}`);
  return pitchClass(LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0));
}

/** `C4`, `F#5`, `Bb3`. */
export function parsePitch(name: string): number {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`Unknown pitch: ${name}`);
  return 12 * (Number(octave) + 1) + LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
}

export interface Chord {
  readonly name: string;
  readonly root: number;
  /** Semitones above the root. */
  readonly tones: readonly number[];
}

/** `F`, `Gm7`, `Dadd9`, `Asus4`. */
export function parseChord(name: string): Chord {
  const [, root, quality] = /^([A-G][#b]?)(.*)$/.exec(name) ?? [];
  const tones = QUALITIES[quality];
  if (!root || !tones) throw new Error(`Unknown chord: ${name}`);
  return { name, root: parseClass(root), tones };
}

export const chordClasses = ({ root, tones }: Chord): number[] => tones.map((tone) => pitchClass(root + tone));

/** The lowest pitch of this class that is not under `low`. */
export const placeAbove = (low: number, wanted: number) => low + pitchClass(wanted - low);
