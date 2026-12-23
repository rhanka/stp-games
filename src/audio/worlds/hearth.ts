import type { World } from '../score';

/** Cards and pairs: a slow waltz by the fire. */
export const hearth: World = {
  id: 'coin-du-feu',
  title: 'Au coin du feu',
  mood: 'calm',
  tempo: 80,
  beats: 3,
  key: 'Bb',
  mode: 'major',
  gain: 0.6,
  tracks: {
    piano: { instrument: 'piano', gain: 0.55, pan: 0.1 },
    bells: { instrument: 'bells', gain: 0.3, pan: 0.35, octave: 1 },
    harp: { instrument: 'pluck', gain: 0.33, pan: -0.25, murmur: true, low: 'F2', pattern: '1e 5 8 10 8 5 | 1e 5 10 12 10 5', fill: '1e 5 8 10 12q' },
    pad: { instrument: 'pad', gain: 0.12, from: 0.2, low: 'A3', pattern: '[a b c]h.' },
    bass: { instrument: 'bass', gain: 0.3, from: 0.5, low: 'F2', pattern: '1h.' },
    sway: { instrument: 'marimba', gain: 0.16, pan: 0.3, from: 0.7, low: 'F4', pattern: 'rq [a c] [b c]' },
  },
  sections: {
    start: { chords: 'Bb | F7', lines: { melody: 'rq F4 Bb4 | A4h.' } },
    fire: {
      chords: 'Bb | Gm | Eb | F | Bb | Gm | Cm7 Cm7 F7 | Bb',
      lines: { melody: 'D5h F5q | D5q. C5e Bb4q | G4h Bb4q | A4h C5q | D5h F5q | G5q. F5e D5q | Eb5q C5 A4 | Bb4h.' },
    },
    window: {
      chords: 'Eb | Bb | Cm | Gm | Eb | Bb | Cm7 | F',
      lines: { melody: 'G5h Eb5q | F5h D5q | Eb5h C5q | D5h Bb4q | G4q Bb4 Eb5 | D5q. Eb5e F5q | Eb5h G5q | F5h.' },
    },
    tales: {
      chords: 'Gm | Dm | Eb | Bb | Gm | Dm | Eb | F',
      lines: {
        melody: 'Bb4q D5 G5 | F5h D5q | Eb5q G5 Bb5 | F5h. | G5q F5 D5 | A4h D5q | Bb4h G4q | A4h C5q',
        answer: 'rh. | rq A5h | rh. | rq D6 Bb5 | rh. | rq F5h | rh. | rq F5 A5',
      },
    },
    embers: {
      chords: 'Eb | F | Dm | Gm | Cm | F7 | Bb | Bb',
      lines: { melody: 'Bb4h Eb5q | C5h A4q | A4q D5 F5 | G5h D5q | Eb5q. D5e C5q | A4q C5 Eb5 | D5h. | Bb4h rq' },
    },
  },
  opening: { section: 'start', melody: 'piano' },
  form: [
    { section: 'fire', melody: 'piano' },
    { section: 'window', melody: 'piano', lift: 0.2 },
    { section: 'tales', melody: 'piano', answer: 'bells' },
    { section: 'fire', melody: 'bells', lift: 0.25 },
    { section: 'embers', melody: 'piano', lift: 0.2 },
    { section: 'window', melody: 'bells', rest: ['pad'] },
    { section: 'tales', melody: 'piano', answer: 'bells', lift: 0.5 },
    { section: 'fire', melody: 'piano', rest: ['harp'], lift: 0.25 },
    { section: 'embers', melody: 'bells', lift: 0.3 },
  ],
  turns: [0, -3, 2, -1],
  figures: {
    won: {
      chords: 'Eb Eb F | Bb',
      lines: { piano: 'G4q Bb4 C5 | [Bb4 D5 F5]h.', harp: 'Eb3h F3q | [Bb2 F3]h.', bells: 'rh. | rq F5 Bb5' },
    },
    lost: {
      chords: 'Cm7 Cm7 F7 | Bb',
      lines: { piano: 'Eb5q C5 A4 | [D4 Bb4]h.', harp: 'C3h F3q | [Bb2 F3]h.' },
    },
    done: {
      chords: 'Eb Eb F | Bb',
      lines: { piano: 'Bb4q G4 A4 | [F4 Bb4]h.', harp: 'Eb3h F3q | [Bb2 F3]h.' },
    },
  },
};
