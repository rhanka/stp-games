import type { Piece } from '@sentropic/sound/score';

const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * The pinball of the treasure: a rock and roll boogie on twelve bars, sung by a crew. The guitar asks, the brass answers.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const buccaneer: Piece = {
  id: 'abordage',
  title: 'Le boogie du trésor',
  tempo: 158,
  rush: 0.06,
  beats: 4,
  swing: 0.64,
  key: 'D',
  mode: 'blues',
  gain: 0.46,
  tracks: {
    guitar: { instrument: 'twang', gain: 0.5, pan: -0.1 },
    organ: { instrument: 'organ', gain: 0.25, pan: 0.15 },
    brass: { instrument: 'brass', gain: 0.34, pan: 0.1 },
    wide: { instrument: 'brass', gain: 0.18, pan: 0.25, octave: -1, from: 0.7 },
    hits: { instrument: 'brass', gain: 0.15, pan: 0.35, low: 'A3', pattern: 'rw | rh re [a c]q re' },
    keys: { instrument: 'piano', gain: 0.27, pan: -0.35, low: 'D4', pattern: '[a c]e [a c] [b c] [a c] [a c] [a c] [b c] [a c]' },
    bass: { instrument: 'slap', gain: 0.48, low: 'E2', pattern: '1e 1 3 3 5 5 6 5 | 8e 8 6 6 5 5 3 3', fill: '1e 1 3 3 5q r' },
    kick: { instrument: 'punch', gain: 0.46, push: 0.7, beat: 'X...X...|X...X..x', fill: 'X...X.X.' },
    snare: { instrument: 'crack', gain: 0.22, beat: '..X...X.|..X...Xo', fill: '..X.xxXX' },
    hat: { instrument: 'hat', gain: 0.1, pan: -0.2, beat: 'X.xoX.xo' },
    clap: { instrument: 'clap', gain: 0.13, pan: 0.3, from: 0.25, beat: '..X...X.' },
    open: { instrument: 'open', gain: 0.08, pan: 0.2, from: 0.5, beat: '...x...x' },
    tom: { instrument: 'tom', gain: 0.28, pan: -0.2, from: 0.6, beat: '.......x|.....x.x', fill: '....xxXX' },
    crash: { instrument: 'crash', gain: 0.12, pan: 0.25, beat: 'X|.|.|.|.|.|.|.|.|.|.|.' },
  },
  sections: {
    start: {
      chords: 'G7 A7 | D',
      lines: { melody: 'B4e D5 F5 G5 C#5 E5 G5 A5 | D6q. A5e F#5 A5 D5 r' },
      plays: { snare: '..X...X.|X.X.xxXX', keys: '[a c]q [a c] [a c] [a c] | [a c]q rh.' },
    },
    tune: {
      chords: 'D7 | D7 | D7 | D7 | G7 | G7 | D7 | D7 | A7 | G7 | D | A',
      lines: both(`D5e F5 F#5 A5q. rq | B5e A5 F#5 D5q. rq | D5e F5 F#5 A5q B5e A5q | D6q B5e A5 F#5q r
        | D5e F5 G5 B5q. rq | D6e B5 G5 F5q. rq | D5e F5 F#5 A5q B5e A5q | D6q B5e A5 F#5q r
        | E5e G5 A5 C#6q. rq | B5e A5 G5 F5q. rq | F#5e A5 F#5 D5 E5q F#5e E5 | E5q C#5e A4 E5h`),
    },
    cove: {
      chords: 'Bm | G | D | A | Bm | G | Em | A',
      lines: {
        ...both('F#5h. D5q | G5q. A5e B5h | A5h. F#5q | E5q. F#5e E5h | D6h. B5q | B5q. A5e G5h | G5q B5 A5 G5 | A5h. rq'),
        bass: `B2q D3 F#3 E3 | D3q B2 G2 F#2 | D3q F#3 A3 F#3 | E3q C#3 A2 C#3 | B2q D3 F#3 A3 | G3q D3 B2 G2 | E3q B2 E3 G3 | A3q G3 E3 C#3`,
      },
      plays: { keys: 'rq [a b c] rq [a b c]', hat: '..x...x.' },
    },
    crew: {
      chords: 'D7 | D7 | D7 | D7 | G7 | D7 | A7 | A7',
      lines: {
        melody: 'D5e D5 r F5 F#5 D5 rq | rw | D5e D5 r F5 F#5 A5 rq | rw | G5e G5 r B5 D6 B5 rq | A5e A5 r F#5 D5 F#5 rq | E5e E5 G5 G5 A5 A5 C#6 C#6 | A5q A5 A5e A5 A5q',
        answer: 'rw | rq [F#4 A4]e [F#4 A4] r [A4 C5] [F#4 A4]q | rw | rq [F#4 A4]e [F#4 A4] r [A4 C5] [A4 D5]q | rh. [D5 F5]q | rh. [A4 D5]q | rw | [C#5 E5]q [C#5 E5] [C#5 E5]e [C#5 E5] [C#5 E5]q',
      },
      plays: { keys: 'rw', kick: 'X.......|X...X...|X.......|X...X...|X.......|X.......|X.X.X.X.|X.X.X.X.', snare: '..X...X.|..X...X.|..X...X.|..X...X.|..X...X.|..X...X.|x.x.xxxx|xxxxXXXX', bass: '1q rh. | 1q 3 5 6 | 1q rh. | 1q 3 5 6 | 1q rh. | 1q rh. | 1q 1 1 1 | 1q 1 1e 1 1q' },
    },
    last: {
      chords: 'D G | A',
      lines: { ...both('A4e A4 D5q B4e D5 G5q | E5e F#5 G5 A5 E5 G5 A5q'), bass: 'D3e D3 D4q G2e G2 G3q | A2e A2 A2 A2 A2 A2 A2q' },
      plays: { kick: 'X.X.X.X.|XXXXX...', snare: 'x.x.xxxx|xxxxXXX.', keys: 'rw', tom: 'X.X.XXXX|XXXXXXX.' },
    },
  },
  opening: { section: 'start', melody: 'guitar' },
  form: [
    { section: 'tune', melody: 'guitar' },
    { section: 'cove', melody: 'organ', rest: ['hits'], lift: 0.1 },
    { section: 'tune', melody: 'organ', lift: 0.25 },
    { section: 'crew', melody: 'guitar', answer: 'brass', rest: ['hits', 'open'] },
    { section: 'tune', melody: 'brass', rest: ['hits'], lift: 0.3 },
    { section: 'cove', melody: 'brass', rest: ['hits'], lift: 0.4 },
    { section: 'tune', melody: 'guitar', lift: 0.5 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 0.75, step: { section: 'last', melody: 'brass', rest: ['hits'] }, up: 1, then: 4 },
  figures: {
    won: {
      chords: 'G A | D | D',
      lines: {
        guitar: 'G5e B5 D6q A5e C#6 E6q | D6e A5 F#5 A5 D6q r | [D5 F#5 D6]h. rq',
        brass: '[B4 D5]q r [C#5 E5] r | [D5 F#5]q. [D5 F#5]e rh | [F#4 A4 D5]h. rq',
        bass: 'G2q B2 A2 C#3 | D3q A2e F#2 E2 F#2 D2q | D2h. rq',
      },
      plays: { kick: 'X.X.X.X.|X..X....|X', snare: '..X...X.|x..xxxXX|X', crash: '.|.|X' },
    },
    lost: {
      chords: 'G7 A7 | D',
      lines: { organ: 'B4q D5e F5 E5q. C#5e | D5h. rq', guitar: 'rw | rq F#4e A4 D5q r', bass: 'G2q D3 A2 C#3 | D3h. rq' },
    },
    done: {
      chords: 'G A | D',
      lines: { guitar: 'G5e B5 G5q A5e C#6 A5q | D6h. rq', organ: '[G4 B4]q r [A4 C#5] r | [F#4 A4 D5]h. rq', bass: 'G2q B2 A2 C#3 | D3h. rq' },
      plays: { kick: 'X.X.X.X.|X', snare: '..X.xxXX|X' },
    },
  },
};
