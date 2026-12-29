import type { Piece } from '@sentropic/sound/score';

/** The last lap doubles the tune an octave lower. */
const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * Racing between red rocks: a rock shuffle. The low third and the high one meet in the tune, over a bass that walks in quarter notes.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const canyon: Piece = {
  id: 'canyon',
  title: 'Poussière rouge',
  tempo: 142,
  rush: 0.07,
  beats: 4,
  swing: 0.65,
  key: 'A',
  mode: 'blues',
  gain: 0.43,
  tracks: {
    lead: { instrument: 'drive', gain: 0.24, pan: -0.1 },
    guitar: { instrument: 'twang', gain: 0.54, pan: 0.15 },
    organ: { instrument: 'organ', gain: 0.27, pan: 0.2 },
    brass: { instrument: 'brass', gain: 0.32 },
    wide: { instrument: 'brass', gain: 0.22, pan: 0.25, octave: -1, aloft: true },
    chug: { instrument: 'drive', gain: 0.13, pan: -0.4, low: 'A2', yields: true, pattern: '[1 5]e [1 5] [1 6] [1 6] [1 5] [1 5] [1 6] [1 6]', fill: '[1 5]e [1 5] [1 6] [1 6] [1 5]q [1 5]' },
    hold: { instrument: 'organ', gain: 0.07, pan: 0.4, from: 0.3, low: 'C#4', yields: true, pattern: '[a b c]w' },
    hits: { instrument: 'brass', gain: 0.14, pan: 0.3, from: 0.5, low: 'C#4', pattern: 'rh re [a c]q re | rw' },
    bass: { instrument: 'slap', gain: 0.5, low: 'E2', pattern: '1q 3 5 6 | 8q 6 5 3' },
    kick: { instrument: 'punch', gain: 0.5, push: 0.6, beat: 'X..oX..x|X..oX.xx', fill: 'X...X.x.' },
    snare: { instrument: 'crack', gain: 0.24, beat: '..X...X.|..X...Xo', fill: '..X.xxXX' },
    hat: { instrument: 'hat', gain: 0.11, pan: -0.2, beat: 'XoXoXoXo' },
    open: { instrument: 'open', gain: 0.09, pan: 0.2, from: 0.55, beat: '...x...x' },
    tambourine: { instrument: 'shaker', gain: 0.12, pan: 0.35, from: 0.2, beat: '..X...X.' },
    clap: { instrument: 'clap', gain: 0.13, pan: -0.15, from: 0.7, beat: '..X...X.|..X..xX.' },
    tom: { instrument: 'tom', gain: 0.3, pan: -0.2, from: 0.75, beat: '.......x|.....x.x', fill: 'x.xxxxXX' },
    crash: { instrument: 'crash', gain: 0.14, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    sweep: { instrument: 'sweep', gain: 0.11, beat: '.' },
  },
  sections: {
    start: {
      chords: 'D7 E7 | A',
      lines: { melody: 'D5e D5 F#5 A5 E5 E5 G#5 B5 | A5q. A4e C5 C#5 E5 r' },
      plays: { snare: '..X...X.|X.X.xxXX', chug: '[1 5]q [1 5] [1 5] [1 5] | [1 5]h rh' },
    },
    tune: {
      chords: 'A7 | A7 | D7 | D7 | A7 | A7 | E7 D7 | A',
      lines: {
        ...both(`A4q A4e C5 C#5q. A4e | E5e D5 C5 A4q. rq | D5q D5e E5 F#5q. D5e | A5e G5 F#5 D5q. rq
          | A4q A4e C5 C#5q. E5e | G5e A5q G5e E5q r | E5e E5 G#5 B5 A5 F#5 D5 C5 | A4q. C5e A4q r`),
        bass: `A2q C#3 E3 F#3 | G3q F#3 E3 C#3 | D3q F#3 A3 F#3 | D3q A2 B2 G#2
          | A2q C#3 E3 F#3 | A3q G3 E3 C#3 | E3q G#3 D3 F#3 | A2q E3 A2 r`,
      },
    },
    mesa: {
      chords: 'F#m | D | A | E | F#m | D | Bm7 | E',
      lines: {
        ...both('C#5h. E5q | D5q. E5e F#5h | E5h. A5q | G#5q. F#5e E5h | A5h. B5q | A5q. F#5e D5h | B4q D5 F#5 A5 | G#5h B5q r'),
        answer: 'rw | rh A5e F#5 D5 r | rw | rh B4e E5 G#5 r | rw | rh F#5e A5 D6 r | rw | rh E5e G#5 B5q',
      },
      plays: { bass: '1q 3 5 8 | 8q 7 5 3', chug: '[1 5]q. [1 5]e r [1 5]q.' },
    },
    gulch: {
      chords: 'A7 | A7 | A7 | A7 | D7 | D7 | E7 | E7',
      lines: {
        melody: `rq E5e G5 A5q G5e E5 | rq C5e D5 E5q D5e C5 | rq A4e C5 C#5q E5 | A5q. G5e E5h
          | rq A5e F#5 D5q F#5e A5 | C6q. A5e F#5h | G#5e B5 G#5 E5 G#5 B5 D6 B5 | E5q E5 E5e E5 E5q`,
      },
      plays: {
        kick: 'X.......|X.......|X.......|X..xX..x|X.......|X..xX..x|X.X.X.X.|X.X.X.X.', snare: 'X.......|X.......|X.......|..X...Xo|X.......|..X...Xo|x.x.xxxx|xxxxXXXX',
        hat: '..x...x.', bass: '1q rh. | 1q rh. | 1q rh. | 1q 3 5 6 | 1q rh. | 1q 3 5 6 | 1q 1 1 1 | 1q 1 1e 1 1q', chug: '[1 5]q rh. | [1 5]q rh. | [1 5]q rh. | [1 5]e [1 5] [1 6] [1 6] [1 5]q [1 5]',
        sweep: '.|.|.|.|.|.|.|X', tambourine: '..X...X.',
      },
    },
    dust: {
      chords: 'A | G | D | A | A | G | E | E',
      lines: both(`A5q E5e A5 E5q C#5 | G5q D5e G5 D5q B4 | F#5q D5e F#5 A5q F#5 | E5h. rq
        | C#5e E5 A5q E5e A5 C#6q | B5e G5 D5q G5e B5 D6q | B5q G#5e E5 G#5q B5 | E5h. rq`),
      plays: { bass: '1e 1 1 1 5 5 6 5', kick: 'X.xXX.xX' },
    },
    last: {
      chords: 'A D | E',
      lines: { ...both('E4e E4 A4q F#4e A4 D5q | E5e F#5 G#5 B5 E5 G#5 B5q'), bass: 'A2e A2 A3q D3e D3 D4q | E3e E3 E3 E3 E3 E3 E3q' },
      plays: { kick: 'X.X.X.X.|XXXXX...', snare: 'x.x.xxxx|xxxxXXX.', sweep: 'X|.', chug: '[1 5]q [1 5] [1 5] [1 5] | [1 5]e [1 5] [1 5] [1 5] [1 5] [1 5] [1 5]q', tom: 'X.X.XXXX|XXXXXXX.' },
    },
  },
  opening: { section: 'start', melody: 'lead' },
  form: [
    { section: 'tune', melody: 'lead' },
    { section: 'tune', melody: 'organ', lift: 0.2 },
    { section: 'mesa', melody: 'brass', answer: 'guitar', rest: ['hits'], lift: 0.15 },
    { section: 'dust', melody: 'guitar', lift: 0.25 },
    { section: 'gulch', melody: 'guitar', rest: ['hits', 'hold'] },
    { section: 'tune', melody: 'lead', lift: 0.4 },
    { section: 'mesa', melody: 'organ', answer: 'guitar', lift: 0.35 },
    { section: 'dust', melody: 'brass', lift: 0.5 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 1, step: { section: 'last', melody: 'lead', rest: ['hits', 'hold', 'clap'] }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'D E | A | A',
      lines: {
        lead: 'F#5e F#5 A5q G#5e G#5 B5q | A5e E5 C#5 E5 A5q r | [C#5 E5 A5]h. rq',
        brass: '[D4 F#4 A4]q r [E4 G#4 B4] r | [E4 A4 C#5]q. [E4 A4 C#5]e rh | [C#4 E4 A4]h. rq',
        bass: 'D3q F#3 E3 G#3 | A3q G3e E3 D3 C#3 A2q | A2h. rq',
      },
      plays: { kick: 'X.X.X.X.|X..X....|X', snare: '..X...X.|x..xxxXX|X', crash: '.|.|X' },
    },
    lost: {
      chords: 'D7 E7 | A',
      lines: { guitar: 'F#5q D5e C5 B4q. G#4e | A4h. rq', organ: '[F#4 A4 C5]h [E4 G#4 B4] | [E4 A4 C#5]h. rq', bass: 'D3q A2 E3 G#2 | A2h. rq' },
    },
    done: {
      chords: 'D E | A',
      lines: { lead: 'D5e D5 F#5q E5e E5 G#5q | A5h. rq', organ: '[F#4 A4]q r [G#4 B4] r | [E4 A4 C#5]h. rq', bass: 'D3q F#3 E3 G#2 | A2h. rq' },
      plays: { kick: 'X.X.X.X.|X', snare: '..X.xxXX|X' },
    },
  },
};
