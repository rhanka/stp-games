/**
 * The tunes that the jumps play, one note for each turn of the rope. All were written for this game. A number is a step of the scale of the sound engine:
 * five notes for an octave, from 0 to 10, which agree with any music that is heard with them.
 */
export interface Tune {
  readonly id: string;
  /** Phrases of eight notes. */
  readonly phrases: readonly (readonly number[])[];
  /** Which phrases are played, by level: the easy level hears each of its four once, the others hear the refrain again. */
  readonly form: readonly [facile: readonly number[], moyen: readonly number[], difficile: readonly number[]];
}
const FORM: Tune['form'] = [[0, 1, 0, 3], [0, 1, 0, 2, 3], [0, 1, 0, 2, 1, 3]];

/** From the simplest to the one that goes everywhere. The last one is for all the friends together. */
export const TUNES: readonly Tune[] = [
  { id: 'cour', phrases: [[5, 6, 7, 5, 6, 7, 8, 7], [8, 7, 6, 7, 6, 5, 6, 6], [3, 5, 3, 5, 6, 5, 6, 7], [5, 6, 7, 8, 7, 6, 5, 5]], form: FORM },
  { id: 'pluie', phrases: [[8, 8, 7, 6, 8, 8, 7, 6], [5, 6, 7, 6, 5, 4, 3, 3], [3, 4, 5, 3, 4, 5, 6, 7], [8, 8, 7, 6, 7, 6, 4, 5]], form: FORM },
  { id: 'canards', phrases: [[5, 3, 5, 6, 5, 3, 5, 7], [6, 6, 7, 8, 7, 6, 5, 6], [8, 9, 8, 7, 8, 7, 6, 7], [5, 3, 5, 6, 7, 6, 4, 5]], form: FORM },
  { id: 'colline', phrases: [[0, 2, 3, 5, 3, 5, 6, 7], [8, 7, 8, 6, 7, 5, 6, 3], [5, 6, 8, 7, 9, 8, 7, 6], [8, 7, 6, 5, 6, 3, 4, 5]], form: FORM },
  { id: 'lampions', phrases: [[10, 8, 9, 7, 8, 6, 7, 5], [5, 7, 6, 8, 7, 9, 8, 8], [3, 3, 5, 5, 6, 6, 7, 5], [10, 9, 8, 7, 6, 8, 6, 5]], form: FORM },
  { id: 'fete', phrases: [[5, 5, 8, 8, 9, 8, 7, 8], [10, 9, 8, 9, 8, 7, 6, 7], [5, 7, 5, 8, 6, 8, 7, 9], [8, 10, 9, 8, 7, 8, 9, 10]], form: FORM },
];
export const PHRASE = 8;
