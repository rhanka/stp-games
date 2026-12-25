import type { Piece } from '../score';

/** Once everything is lit, a brass section doubles the tune an octave lower. */
const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * Up a lighthouse in a storm: a jig of the sea, two steps in a bar, in a minor key that ends in the light of its major one.
 * It climbs with the lamps: nine tracks enter one after the other between a tension of 0.1 and 0.9. Its long section rises and falls as the waves do.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const lighthouse: Piece = {
  id: 'phare',
  title: 'La lampe et la tempête',
  tempo: 168,
  rush: 0.05,
  beats: 3,
  key: 'B',
  mode: 'minor',
  gain: 0.55,
  tracks: {
    reeds: { instrument: 'organ', gain: 0.32, pan: -0.1 },
    pipe: { instrument: 'hollow', gain: 0.34, pan: 0.15 },
    guitar: { instrument: 'twang', gain: 0.46, pan: 0.2 },
    horn: { instrument: 'brass', gain: 0.32 },
    drops: { instrument: 'marimba', gain: 0.4, pan: 0.35 },
    wide: { instrument: 'brass', gain: 0.22, pan: 0.25, octave: -1, aloft: true },
    swell: { instrument: 'pad', gain: 0.12, pan: -0.3, low: 'B3', pattern: '[a c]h.' },
    bass: { instrument: 'slap', gain: 0.46, low: 'B1', pattern: '1q 1e 5q 5e', fill: '1q 5e 8q 5e' },
    drum: { instrument: 'punch', gain: 0.44, push: 0.65, beat: 'X..x..|X..x.o', fill: 'X..X.x' },
    rain: { instrument: 'shaker', gain: 0.13, pan: 0.3, from: 0.1, beat: 'x.ox.o' },
    rope: { instrument: 'pluck', gain: 0.2, pan: 0.4, from: 0.2, low: 'D4', yields: true, pattern: 'ae b c d c b' },
    snare: { instrument: 'crack', gain: 0.18, from: 0.3, beat: '...X..|...X.o', fill: '..xXxX' },
    chop: { instrument: 'organ', gain: 0.1, pan: -0.4, from: 0.4, low: 'B3', yields: true, pattern: 're [b c]q re [b c]q' },
    hat: { instrument: 'hat', gain: 0.09, pan: -0.2, from: 0.5, beat: '.x..x.' },
    hits: { instrument: 'brass', gain: 0.14, pan: 0.3, from: 0.6, low: 'F#4', pattern: 'rh. | rq. ae cq' },
    tom: { instrument: 'tom', gain: 0.26, pan: -0.25, from: 0.7, beat: '..x.xx|.x..xx', fill: 'x.xXXX' },
    clap: { instrument: 'clap', gain: 0.12, pan: 0.15, from: 0.8, beat: '...x..' },
    bell: { instrument: 'cowbell', gain: 0.06, pan: 0.4, from: 0.9, beat: '.x..x.' },
    crash: { instrument: 'crash', gain: 0.12, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    gale: { instrument: 'sweep', gain: 0.1, beat: '.' },
  },
  sections: {
    start: {
      chords: 'Bm | Bm | G | F#m',
      lines: { melody: 'F#5h. | B5q. F#5q. | G5q. D5q. | C#5e F#5 A5 C#6q.' },
      plays: { drum: 'X.....|X.....|X..x..|XxxXXX', bass: '1h. | 1h. | 1q. 5q. | 1e 1 1 1 1 1' },
    },
    tune: {
      chords: 'Bm | Bm | G | A | Bm | Bm | G | F#m | Bm | D | G | A | D | A | G A | Bm',
      lines: both(`B4e D5 F#5 F#5 E5 D5 | F#5q. B5q. | G5e F#5 E5 D5 E5 B4 | C#5q. E5q. | B4e D5 F#5 F#5 E5 D5 | F#5q. D6q. | B5e A5 G5 D5 E5 G5 | F#5h.
        | B4e D5 F#5 B5 A5 F#5 | A5q. F#5q. | G5e F#5 G5 B5 A5 G5 | A5q. E5q. | F#5e A5 D6 D6 C#6 A5 | C#6q. A5q. | B5e A5 G5 E5 F#5 C#5 | B4q. rq.`),
    },
    // Two bars up, two bars down: the sea.
    waves: {
      chords: 'G | A | Bm | Bm | G | A | D | F#m | Em | F#m | G | A | Bm | A | Em | F#m',
      lines: {
        ...both(`D5h. | E5h. | F#5q. E5e D5 C#5 | B4h. | G5h. | A5h. | F#5q. E5e F#5 A5 | C#5h.
          | E5q. G5q. | F#5q. A5q. | B5h. | A5q. G5e E5 C#5 | D5h. | E5h. | G5q. F#5e E5 D5 | C#5h.`),
        answer: `rh. | rq. A5e E5 C#5 | rh. | rq. B5e F#5 D5 | rh. | rq. C#6e A5 E5 | rh. | rq. A5e F#5 C#5
          | rh. | rq. C#6e A5 F#5 | rh. | rh. | rq. B5e F#5 D5 | rq. A5e E5 C#5 | rh. | rq. F#5e A5 C#6`,
      },
      plays: { hits: 'rh.', bass: '1q. 5q. | 8q. 5q.', gale: '.|.|.|.|.|.|X|.|.|.|.|.|.|.|X|.' },
    },
    // An arm comes: a low call, and what answers it.
    arms: {
      chords: 'Bm | Bm | Em | Bm | Bm | Bm | G | F#m',
      lines: {
        melody: 'B4e r B4 D5 r B4 | rh. | E5e r E5 G5 r E5 | rh. | B4e r B4 D5 r F#5 | B5q. F#5q. | G5e G5 G5 B5 B5 B5 | C#6e C#6 C#6 A5 A5 A5',
        answer: 'rh. | rq [D4 F#4]e [F#4 B4]q. | rh. | rq [D4 F#4]e [F#4 B4]q. | rh. | rh. | rh. | [F#4 A4 C#5]q. [F#4 A4 C#5]q.',
      },
      plays: {
        drum: 'X.....|X.....|X.....|X..x..|X..X..|X..X..|XxxXxx|XXXXXX', snare: '.|...X..|.|...X..|.|...X..|x.xx.x|xxxXXX', bass: '1h. | 1h. | 1h. | 1q. 5q. | 1q 1e 5q 5e',
        hits: 'rh.', gale: '.|.|.|.|.|.|X|.',
      },
    },
    stairs: {
      chords: 'Bm | A | G | D | Em | G | A | Bm',
      lines: both(`B4e D5 B4 F#5 D5 F#5 | C#5e E5 C#5 A5 E5 A5 | D5e G5 D5 B5 G5 B5 | A5e F#5 D5 A5 D6 A5
        | G5e B5 G5 E6 B5 G5 | D6e B5 G5 D6 B5 G5 | C#6e A5 E5 C#6 E6 C#6 | B5q. F#5q.`),
      plays: { bass: '1e 1 1 5 5 5' },
    },
    last: {
      chords: 'Bm | G | A | F#m',
      lines: {
        ...both('B4e B4 D5 F#5q. | G5e G5 B5 D6q. | A5e A5 A5 C#6 C#6 C#6 | C#6q. rq.'),
        bass: 'B1q. B2q. | G2q. G3q. | A2e A2 A2 A2 A2 A2 | F#2q. rq.',
      },
      plays: { drum: 'X..X..|X..X..|XXXXXX|X.....', snare: '...X..|...X..|xxxXXX|X.....', gale: '.|X|.|.', hits: 'rh.', rope: 'ae b c d c b | ae b c d c b | ae b c d c b | ah.' },
    },
  },
  opening: { section: 'start', melody: 'pipe' },
  form: [
    { section: 'tune', melody: 'reeds' },
    { section: 'stairs', melody: 'pipe' },
    { section: 'waves', melody: 'horn', answer: 'drops' },
    { section: 'tune', melody: 'guitar', lift: 0.1 },
    { section: 'arms', melody: 'guitar', answer: 'horn' },
    { section: 'stairs', melody: 'reeds', lift: 0.1 },
    { section: 'tune', melody: 'pipe', lift: 0.1 },
    { section: 'waves', melody: 'pipe', answer: 'drops' },
    { section: 'stairs', melody: 'horn', rest: ['hits'], lift: 0.2 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 1, step: { section: 'last', melody: 'reeds' }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'G | A | D | D',
      lines: {
        reeds: 'G5e B5 D6 D6 B5 G5 | A5e C#6 E6 C#6q. | D6e A5 F#5 D6q. | [F#5 A5 D6]h.',
        horn: '[G4 B4 D5]q. [G4 B4 D5] | [A4 C#5 E5]q. [A4 C#5 E5] | [F#4 A4 D5]e [F#4 A4 D5] [F#4 A4 D5] [F#4 A4 D5]q. | [F#4 A4 D5]h.',
        bass: 'G2q. B2 | A2q. C#3 | D3q. A2 | D2h.',
      },
      plays: { drum: 'X..X..|X..X..|XxxX..|X', snare: '...X..|...X..|...xXX|X', crash: '.|.|.|X' },
    },
    lost: {
      chords: 'Em | A | D',
      lines: { pipe: 'G5q. E5q. | C#5q. E5q. | D5h.', swell: '[E4 G4 B4]h. | [E4 A4 C#5]h. | [D4 F#4 A4]h.', bass: 'E3q. B2 | A2q. E3 | D2h.' },
    },
    done: {
      chords: 'G | A | D',
      lines: { reeds: 'B5q. G5 | A5q. C#6 | D6h.', horn: '[G4 B4]h. | [A4 C#5]h. | [F#4 A4 D5]h.', bass: 'G2q. D3 | A2q. E3 | D2h.' },
      plays: { drum: 'X..X..|XxxXxx|X' },
    },
  },
};
