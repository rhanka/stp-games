import type { World } from '../score';

/** Chess, draughts and other games of thought: a slow piano, a pad, and room between the notes. */
export const garden: World = {
  id: 'jardin',
  title: 'Jardin d’hiver',
  mood: 'thoughtful',
  tempo: 66,
  beats: 4,
  key: 'D',
  mode: 'major',
  gain: 0.55,
  tracks: {
    piano: { instrument: 'piano', gain: 0.6, pan: 0.1 },
    bells: { instrument: 'bells', gain: 0.3, pan: 0.35, octave: 1 },
    left: { instrument: 'piano', gain: 0.24, pan: -0.15, low: 'E2', pattern: '1q 5 8 10 | 1q 5 10 8', fill: '1q 5 8h' },
    pad: { instrument: 'pad', gain: 0.17, murmur: true, low: 'A3', pattern: '[a b c]w' },
    drops: { instrument: 'pluck', gain: 0.13, pan: -0.35, from: 0.35, low: 'D4', pattern: 're a rq re c rq | re b rq re c rq' },
    steps: { instrument: 'bass', gain: 0.34, from: 0.55, low: 'E2', pattern: '1h 5 | 1h 1' },
    pulse: { instrument: 'marimba', gain: 0.15, pan: 0.3, from: 0.75, low: 'A3', pattern: 'a!e c a c a c a c' },
  },
  sections: {
    start: { chords: 'Dadd9 | A', lines: { melody: 'rh A4q D5 | C#5h. rq' } },
    path: {
      chords: 'Dadd9 | Bm7 | Gmaj7 | Asus4 A | F#m7 | Bm7 | Em7 A | D',
      lines: { melody: 'rq F#4 A4h | D5h. C#5q | B4h F#4q G4 | A4h. rq | rq A4 C#5h | D5h F#5 | E5q D5 C#5h | D5h. rq' },
    },
    glass: {
      chords: 'G | F#m7 | Em7 | D | G | A | Bm | A',
      lines: { melody: 'B4q. D5e G5h | F#5h. E5q | G4q. B4e E5h | D5h. A4q | B4h D5q B4 | C#5h E5 | D5h F#5 | E5h. rq' },
    },
    snow: {
      chords: 'Bm7 | Gmaj7 | Dadd9 | A | Bm7 | Gmaj7 | Em7 | A',
      lines: {
        melody: 'F#4h. A4q | B4w | A4h F#4 | E4w | F#4h. B4q | D5w | G4h B4 | A4h. rq',
        answer: 'rw | rh F#5 | rw | rh C#5q E5 | rw | rh F#5 | rw | rh E5',
      },
    },
    lantern: {
      chords: 'D | G | D | A | Bm | F#m | G | D',
      lines: { melody: 'A4h D5 | D5h B4 | F#5h. E5q | E5h C#5 | D5h B4 | A4h C#5 | B4h G4 | F#4h. rq' },
    },
  },
  opening: { section: 'start', melody: 'piano' },
  form: [
    { section: 'path', melody: 'piano' },
    { section: 'glass', melody: 'piano', lift: 0.1 },
    { section: 'snow', melody: 'piano', answer: 'bells', rest: ['left'] },
    { section: 'lantern', melody: 'piano' },
    { section: 'path', melody: 'bells', lift: 0.2 },
    { section: 'snow', melody: 'piano', answer: 'bells', lift: 0.15 },
    { section: 'glass', melody: 'piano', rest: ['pad'] },
    { section: 'lantern', melody: 'bells', rest: ['left'], lift: 0.36 },
  ],
  turns: [0, 3, -2],
  figures: {
    won: {
      chords: 'G A | D',
      lines: { piano: 'B4q D5 C#5 E5 | [A4 D5 F#5]h. rq', left: 'G2h A2 | [D3 A3]h. rq', bells: 'rw | rq A5h rq' },
    },
    lost: {
      chords: 'Em7 A | D',
      lines: { piano: 'G4q B4 A4 C#5 | [F#4 A4]h. rq', left: 'E2h A2 | [D3 A3]h. rq' },
    },
    done: {
      chords: 'G A | D',
      lines: { piano: 'D5q B4 C#5 A4 | [A4 D5]h. rq', left: 'G2h A2 | [D3 A3]h. rq' },
    },
  },
};
