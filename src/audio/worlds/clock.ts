import type { World } from '../score';

/** Numbers and words: two light voices that answer each other as regularly as a clock. */
export const clock: World = {
  id: 'horloge',
  title: 'La petite horloge',
  mood: 'thoughtful',
  tempo: 92,
  beats: 3,
  key: 'C',
  mode: 'major',
  gain: 0.75,
  tracks: {
    marimba: { instrument: 'marimba', gain: 0.5, pan: 0.25 },
    string: { instrument: 'pluck', gain: 0.55, pan: 0.2 },
    // The second voice, written with the first one.
    low: { instrument: 'pluck', gain: 0.45, pan: -0.25, murmur: true },
    pad: { instrument: 'pad', gain: 0.1, from: 0.3, low: 'G3', pattern: '[a b c]h.' },
    tick: { instrument: 'wood', gain: 0.07, pan: 0.4, from: 0.45, beat: 'xoo' },
    bass: { instrument: 'bass', gain: 0.35, from: 0.6, low: 'F2', pattern: '1h rq' },
    bells: { instrument: 'bells', gain: 0.12, pan: 0.35, from: 0.8, low: 'C5', pattern: 'rq a c' },
  },
  sections: {
    start: { chords: 'C | G', lines: { melody: 'G4e C5 E5q C5 | D5e C5 B4q r', low: 'C3q G3 E3 | G3q G3 r' } },
    wheel: {
      chords: 'C | Am | Dm | G | Em | Am | Dm Dm G | C',
      lines: {
        melody: 'E5e D5 C5q G4 | A4e B4 C5q E5 | F5e E5 D5q A4 | B4e C5 D5q G4 | G5e F5 E5q B4 | C5e D5 E5q A4 | F5e E5 D5 C5 B4q | C5h rq',
        low: 'C3q E3e F3 G3q | C4q A3e B3 C4q | D4q F3e G3 F3q | G3q B3e A3 B3q | E3q G3e A3 G3q | A3q C4e B3 C4q | D4q F3 G3 | C3q E3e G3 C3q',
      },
    },
    spring: {
      chords: 'Am | Em | F | C | Dm | Am | F | G',
      lines: {
        melody: 'A4q C5e B4 A4q | G4q B4e A4 G4q | F4q A4e C5 F5q | E5q. D5e C5q | D5q F5e E5 D5q | C5q E5e D5 C5q | A4q C5e B4 A4q | B4q D5h',
        low: 'A3e G3 A3q C4 | E3e F3 G3q E3 | F3e E3 F3q A3 | C4e B3 C4q E3 | F3e G3 D3q F3 | A3e G3 C4q A3 | F3e G3 A3q F3 | G3e A3 B3q G3',
      },
    },
    echo: {
      chords: 'C | F | G | C | Am | Dm | G | C',
      lines: {
        melody: 'rq G4e A4 G4q | C5e D5 C5q A4 | rq B4e C5 D5q | E5e D5 E5q C5 | rq E5e D5 C5q | D5e E5 F5q A4 | B4q G4e A4 B4q | C5h rq',
        low: 'C4e D4 E4q C4 | A3q F3 A3 | B3e C4 D4q B3 | C4q G3 E3 | A3e B3 C4q A3 | F3q A3 D4 | G3e A3 B3q D4 | C4q E3e F3 C3q',
      },
    },
    hands: {
      chords: 'F | C | Dm | Am | F | C | Dm Dm G | C',
      lines: {
        melody: 'A4e C5 F5 C5 A4 C5 | G4e C5 E5 C5 G4 C5 | A4e D5 F5 D5 A4 D5 | A4e C5 E5 C5 A4 C5 | C5e F5 A5 F5 C5 F5 | C5e E5 G5 E5 C5 E5 | F5e D5 A4 D5 B4 D5 | C5h rq',
        low: 'F3h A3q | E3h G3q | F3h D3q | E3h A3q | F3h A3q | G3h E3q | F3h G3q | C3h.',
      },
    },
  },
  opening: { section: 'start', melody: 'marimba' },
  form: [
    { section: 'wheel', melody: 'marimba' },
    { section: 'spring', melody: 'marimba', lift: 0.1 },
    { section: 'echo', melody: 'string', lift: 0.3 },
    { section: 'hands', melody: 'marimba' },
    { section: 'wheel', melody: 'string', lift: 0.45 },
    { section: 'echo', melody: 'marimba' },
    { section: 'spring', melody: 'string', lift: 0.3 },
    { section: 'hands', melody: 'string', lift: 0.45 },
    { section: 'wheel', melody: 'marimba', rest: ['tick'], lift: 0.6 },
  ],
  turns: [0, 2, -3, 5, -1],
  figures: {
    won: {
      chords: 'F F G | C',
      lines: { marimba: 'A4e C5 F5 C5 B4 D5 | [G4 C5 E5]h rq', low: 'F3h G3q | C3h rq' },
    },
    lost: {
      chords: 'Dm Dm G | C',
      lines: { marimba: 'F4e A4 D5 A4 B4q | [E4 C5]h rq', low: 'F3h G3q | C3h rq' },
    },
    done: {
      chords: 'F F G | C',
      lines: { marimba: 'C5e A4 F4 A4 B4q | [G4 C5]h rq', low: 'F3h G3q | C3h rq' },
    },
  },
};
