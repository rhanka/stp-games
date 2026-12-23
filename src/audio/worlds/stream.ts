import type { World } from '../score';

/** Games of skill: a plucked tune that hops from stone to stone. */
export const stream: World = {
  id: 'ruisseau',
  title: 'Saute-ruisseau',
  mood: 'dynamic',
  tempo: 112,
  rush: 0.06,
  beats: 4,
  swing: 0.62,
  key: 'G',
  mode: 'major',
  gain: 0.68,
  tracks: {
    lead: { instrument: 'pluck', gain: 0.6, pan: -0.1 },
    bells: { instrument: 'bells', gain: 0.34, pan: 0.35, octave: 1 },
    mallet: { instrument: 'marimba', gain: 0.5, pan: 0.2 },
    chops: { instrument: 'pluck', gain: 0.2, pan: 0.35, murmur: true, low: 'G3', pattern: 'rq [a b c]e r rq [a b c]e [b c] | rq [a b c]e r rq [a b c]e r' },
    bass: { instrument: 'bass', gain: 0.55, murmur: true, low: 'G2', pattern: '1q r 5 r | 1q r 5 5e 3', fill: '1q r 5q 1' },
    kick: { instrument: 'kick', gain: 0.3, beat: 'x.......x.......' },
    shaker: { instrument: 'shaker', gain: 0.1, pan: -0.3, beat: 'o.o.x.o.o.o.x.oo' },
    wood: { instrument: 'wood', gain: 0.12, pan: -0.4, from: 0.3, beat: '......x.......x.|......x...x...x.', fill: 'x.....x...x.x...' },
    snare: { instrument: 'snare', gain: 0.11, from: 0.5, beat: '....x.......x...', fill: '....x.....x.x.x.' },
    round: { instrument: 'marimba', gain: 0.2, pan: 0.45, from: 0.7, low: 'D4', pattern: 'a!e c b c a c b c' },
  },
  sections: {
    start: {
      chords: 'G | D7',
      lines: { melody: 'rh D5e B4 D5 G5 | F#5e D5 A4 C5 D5q r' },
    },
    tune: {
      chords: 'G | C | G | D7 | G | Em | Am7 D7 | G',
      lines: {
        melody: `D5e B4 G4q A4e B4 D5q | E5e C5 G4q C5 E5 | D5e E5 D5 B4 G4q B4 | A4e B4 A4 F#4 D4h
          | G4e B4 D5q B4e D5 G5q | F#5e E5 B4q G4 B4 | C5e B4 A4 C5 F#4 A4 D5 C5 | B4q G4e A4 G4q r`,
      },
    },
    bank: {
      chords: 'Em | Bm | C | G | Am | Em | C | D',
      lines: {
        melody: `E5q. G5e E5q B4 | D5q. F#5e D5h | E5q. D5e C5q E5 | D5e B4 G4 B4 D5h
          | C5e E5 A5q E5e C5 A4q | B4e E5 G5q E5e B4 G4q | C5q E5 G5 E5 | F#5q D5 A4h`,
        answer: 'rh G5q B5 | rh B5e A5 F#5q | rh G5q C6 | rh B5e G5 D5q | rh A5e C6 A5q | rh B5e G5 E5q | rw | rh F#5e A5 D6q',
      },
    },
    stones: {
      chords: 'C | G | D | Em | C | G | Am7 | D7',
      lines: {
        melody: `G4e C5 E5 G5 E5q C5 | D5e B4 G4 B4 D5q r | F#4e A4 D5 F#5 D5q A4 | E5e B4 G4 B4 E5q r
          | G5e E5 C5 E5 G5 A5 G5 E5 | D5e B4 D5 G5 D5q B4 | C5e D5 E5 C5 A4q C5 | D5e C5 A4 F#4 A4q D4`,
      },
    },
    pool: {
      chords: 'G | D | Em | C | G | D | C | G',
      lines: {
        melody: 'B4h D5 | A4h F#4 | G4h B4 | E5h. D5q | D5h G5 | F#5h A5 | G5h E5 | D5h. rq',
        answer: `G4e B4 D5 B4 G4 B4 D5 B4 | F#4e A4 D5 A4 F#4 A4 D5 A4 | G4e B4 E5 B4 G4 B4 E5 B4 | G4e C5 E5 C5 G4 C5 E5 C5
          | G4e B4 D5 B4 G4 B4 D5 B4 | F#4e A4 D5 A4 F#4 A4 D5 A4 | G4e C5 E5 C5 G4 C5 E5 C5 | G4e B4 D5 G5 D5q G4`,
      },
    },
  },
  opening: { section: 'start', melody: 'lead' },
  form: [
    { section: 'tune', melody: 'lead' },
    { section: 'stones', melody: 'lead', lift: 0.1 },
    { section: 'bank', melody: 'lead', answer: 'bells', lift: 0.15 },
    { section: 'tune', melody: 'mallet', rest: ['kick'], lift: 0.1 },
    { section: 'pool', melody: 'mallet', answer: 'lead', rest: ['chops', 'shaker'] },
    { section: 'stones', melody: 'mallet', lift: 0.3 },
    { section: 'tune', melody: 'lead', lift: 0.35 },
    { section: 'bank', melody: 'mallet', answer: 'lead', rest: ['bass', 'kick'] },
    { section: 'pool', melody: 'lead', answer: 'mallet', rest: ['chops'], lift: 0.2 },
    { section: 'stones', melody: 'lead', rest: ['shaker'], lift: 0.5 },
    { section: 'tune', melody: 'bells', rest: ['kick'] },
  ],
  turns: [0, -2, 3, 1, -4],
  figures: {
    won: {
      chords: 'C D | G',
      lines: { lead: 'E5e C5 E5 G5 F#5 D5 F#5 A5 | G5h. rq', bells: 'rw | [B5 G5]h. rq', bass: 'C3h D3 | G2h. rq' },
    },
    lost: {
      chords: 'Am7 D7 | G',
      lines: { lead: 'C5q A4 F#4 A4 | [G4 B4]h. rq', bass: 'A2h D3 | G2h. rq' },
    },
    done: {
      chords: 'C D | G',
      lines: { lead: 'E5q C5 D5 A4 | [B4 D5]h. rq', bass: 'C3h D3 | G2h. rq' },
    },
  },
};
