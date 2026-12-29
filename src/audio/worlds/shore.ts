import type { Piece } from '@sentropic/sound/score';

/** The last lap doubles the tune an octave lower. */
const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * Racing between the beach and the jungle: a surf guitar, a brass section that answers it, a steel drum and many hands on skins.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const shore: Piece = {
  id: 'rivage',
  title: 'Sable et lianes',
  tempo: 156,
  rush: 0.06,
  beats: 4,
  key: 'D',
  mode: 'major',
  gain: 0.6,
  tracks: {
    guitar: { instrument: 'twang', gain: 0.46, pan: -0.15 },
    steel: { instrument: 'steel', gain: 0.42, pan: 0.2 },
    brass: { instrument: 'brass', gain: 0.4, pan: 0.1 },
    wide: { instrument: 'brass', gain: 0.22, pan: 0.25, octave: -1, aloft: true },
    hits: { instrument: 'brass', gain: 0.15, pan: 0.35, from: 0.15, low: 'A3', pattern: 'rh. re [a c] | rh [a c]e [b c] rq' },
    chop: { instrument: 'twang', gain: 0.13, pan: -0.4, low: 'A3', yields: true, pattern: 're [a c] r [b c] r [a c] r [b c]' },
    bass: { instrument: 'slap', gain: 0.5, low: 'D2', pattern: '1q. 5e 8q 5e 3', fill: '1q. 5e 8 5 3 1' },
    kick: { instrument: 'punch', gain: 0.46, push: 0.6, beat: 'X.....x.X.......|X.....x.X.....x.', fill: 'X.....x.X...X...' },
    snare: { instrument: 'crack', gain: 0.2, beat: '....X.......X...|....X..o....X.o.', fill: '....X...x.x.XXXX' },
    conga: { instrument: 'conga', gain: 0.2, pan: 0.3, beat: 'o..xo.x.o..xo.xx' },
    bongo: { instrument: 'bongo', gain: 0.13, pan: -0.35, from: 0.25, beat: 'x.oxx.o.x.oxx.oo' },
    shaker: { instrument: 'shaker', gain: 0.1, pan: -0.25, beat: 'x.o.x.o.x.o.x.o.' },
    bell: { instrument: 'cowbell', gain: 0.07, pan: 0.4, from: 0.45, beat: 'x...x.x...x.x...' },
    open: { instrument: 'open', gain: 0.08, pan: 0.15, from: 0.6, beat: '..x...x...x...x.' },
    tom: { instrument: 'tom', gain: 0.3, pan: -0.2, from: 0.75, beat: '......x.......xx|......x...x.x.x.', fill: '........x.x.X.X.' },
    crash: { instrument: 'crash', gain: 0.13, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    sweep: { instrument: 'sweep', gain: 0.11, beat: '.' },
  },
  sections: {
    start: {
      chords: 'G A | D',
      lines: { melody: 'B4e B4 r D5 C#5 C#5 r E5 | F#5q. A4e D5 F#5 A5 r' },
      plays: { conga: 'xxoxxxoxxxoxxxox|xxxxxxxxXXXXXXXX', snare: '....X.......X...|X.....x.x.x.xxXX' },
    },
    tune: {
      chords: 'D | G | D | A | D | G | Em A | D',
      lines: {
        ...both(`F#5e F#5 r A5 r F#5 E5 D5 | E5e E5 r G5 r E5 D5 B4 | D5e D5 r F#5 r D5 B4 A4 | B4e C#5 D5 E5q. rq
          | F#5e F#5 r A5 r F#5 A5 B5 | D6e D6 r B5 r A5 B5q | G5e F#5 E5 G5 C#5 D5 E5q | D5q. A4e D5q r`),
        bass: `D2q. A2e D3q A2e F#2 | G2q. D3e B2q G2e E2 | D2q. A2e D3q C#3e B2 | A2q. E3e C#3q A2e C#3
          | D3q. A2e F#2q A2e D3 | G2q. D3e B2q D3e F#2 | E2q. G2e A2q C#3 | D3q. A2e D2q r`,
      },
    },
    wave: {
      chords: 'Bm | G | D | A | Bm | G | Em7 | A',
      lines: {
        ...both(`F#5h D5e E5 F#5q | G5q. F#5e D5h | A5h F#5e G5 A5q | B5q. A5e E5h
          | D6h B5e C#6 D6q | B5q. A5e G5h | G5e A5 B5q G5 E5 | A5h. rq`),
        answer: `rw | rh B4e D5 G5 r | rw | rh C#5e E5 A5 r | rw | rh D5e G5 B5 r | rw | rh E5e E5 C#5 E5`,
      },
    },
    jungle: {
      chords: 'D | D | G | D | D | D | A | A',
      lines: {
        melody: 'A4e D5 F#5 D5q. rq | rw | B4e D5 G5 D5q. rq | rw | A4e D5 F#5 A5q. rq | rw | E5e E5 C#5 C#5 A4 A4 C#5 E5 | A5q A5 A5e A5 A5q',
        answer: `rw | rh [F#4 A4]e [F#4 A4] r [A4 D5] | rw | rh [F#4 A4]e [F#4 A4] r [A4 D5] | rw | rh [A4 D5]e [A4 D5] r [D5 F#5] | rw
          | [C#5 E5]q [C#5 E5] [C#5 E5]e [C#5 E5] [C#5 E5]q`,
      },
      plays: {
        kick: 'X.....x.........|X.....x.........|X.....x.........|X.....x.........|X.....x.X.......|X.....x.X.......|X...X...X...X...|X...X...X.X.X...',
        snare: '.|.|.|............o.oo|.|............o.oo|x...x...x.x.x.x.|xxxxxxxxXXXXXXXX',
        tom: 'x..x..x.....x.x.|x..x..x.x.x.x...', conga: 'x.oxx.o.x.oxx.ox', chop: 'rw', sweep: '.|.|.|.|.|.|.|X',
      },
    },
    crest: {
      chords: 'G | A | D | Bm | G | A | G A | D',
      lines: both(`G4e G4 B4 B4 D5 D5 B4 D5 | A4e A4 C#5 C#5 E5 E5 C#5 E5 | F#5e F#5 A5 A5 F#5 F#5 D5 D5 | B4e D5 F#5 D5 B4h
        | G4e B4 D5 G5 D5 B4 D5 G5 | A4e C#5 E5 A5 E5 C#5 E5 A5 | B5e A5 G5 F#5 A5 G5 F#5 E5 | D5h. rq`),
      plays: { bass: '1e 1 1 1 5 5 8 5', hits: '[a c]q. rh re | rw' },
    },
    last: {
      chords: 'D G | A',
      lines: { ...both('A4e A4 D5q B4e D5 G5q | E5s D5 E5 F#5 G5 F#5 G5 A5 A5e A5 A5q'), bass: 'D2e D2 D3q G2e G2 G3q | A2e A2 A2 A2 A2 A2 A2q' },
      plays: { kick: 'X...X...X...X...|X.X.X.X.X.......', snare: 'x.x.x.x.x.x.xxxx|xxxxxxxxXXXXX...', sweep: 'X|.', chop: 'rw', hits: 'rw', bell: 'x.x.x.x.x.x.x.x.' },
    },
  },
  opening: { section: 'start', melody: 'guitar', rest: ['hits', 'tom'] },
  form: [
    { section: 'tune', melody: 'guitar' },
    { section: 'tune', melody: 'steel', lift: 0.2 },
    { section: 'wave', melody: 'brass', answer: 'steel', rest: ['hits'], lift: 0.15 },
    { section: 'crest', melody: 'guitar', rest: ['chop'], lift: 0.25 },
    { section: 'jungle', melody: 'steel', answer: 'brass', rest: ['hits', 'shaker', 'open', 'bell'] },
    { section: 'tune', melody: 'guitar', lift: 0.4 },
    { section: 'wave', melody: 'steel', answer: 'guitar', rest: ['hits'], lift: 0.3 },
    { section: 'crest', melody: 'guitar', rest: ['chop'], lift: 0.5 },
    { section: 'tune', melody: 'brass', rest: ['hits'], lift: 0.35 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 1, step: { section: 'last', melody: 'brass', rest: ['conga', 'bongo', 'shaker', 'open'] }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'G A | D | D',
      lines: {
        brass: '[G4 D5]e [G4 D5] r [D5 G5] [A4 E5] [A4 E5] r [E5 A5] | [D5 F#5]e [D5 F#5] r [D5 F#5 A5]q. rq | [A4 D5 F#5]h. rq',
        steel: 'rw | rh A5e F#5 A5 D6 | D6h. rq',
        bass: 'G2e G2 D3 G2 A2 A2 E3 C#3 | D3e D3 A2 F#2 D2 F#2 A2 C#3 | D2h. rq',
      },
      plays: { kick: 'X.....x.X.....x.|X.....x.X...X...|X', snare: '....X.......X...|....X...x.x.XXXX|X', conga: 'x.oxx.o.x.oxx.ox|.|.', crash: '.|.|X' },
    },
    lost: {
      chords: 'Em A | D',
      lines: { steel: 'G5q E5e G5 E5q. C#5e | D5h. rq', chop: '[G4 B4 E5]h [G4 A4 C#5] | [F#4 A4 D5]h. rq', bass: 'E2q. B2e A2q C#3 | D3h. rq' },
    },
    done: {
      chords: 'G A | D',
      lines: { steel: 'B5e B5 r G5 A5 A5 r C#5 | D5h. rq', brass: '[D4 G4 B4]q [D4 G4 B4]e r [E4 A4 C#5]q [E4 A4 C#5]e r | [F#4 A4 D5]h. rq', bass: 'G2e G2 D3 G2 A2 A2 E3 C#3 | D3h. rq' },
      plays: { conga: 'x.oxx.o.xxxxXXXX|X', kick: 'X.....x.X.....x.|X' },
    },
  },
};
