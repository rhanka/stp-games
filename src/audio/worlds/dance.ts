import type { Piece } from '@sentropic/sound/score';

/**
 * Petit Saut, dressed for a dance: the tunes of Saute-ruisseau, with a bass that walks, claps, a break on the stones and a climb for the giant steps.
 * Original, written for stp-games directly in this format, as the first one.
 */
export const dance: Piece = {
  id: 'sautille',
  title: 'Saute-ruisseau, la danse',
  tempo: 124,
  rush: 0.1,
  beats: 4,
  swing: 0.62,
  key: 'G',
  mode: 'major',
  gain: 0.6,
  tracks: {
    lead: { instrument: 'pluck', gain: 0.62, pan: -0.1 },
    bells: { instrument: 'bells', gain: 0.3, pan: 0.35, octave: 1 },
    mallet: { instrument: 'marimba', gain: 0.55, pan: 0.2 },
    fiddle: { instrument: 'hollow', gain: 0.28, pan: 0.1 },
    chop: { instrument: 'twang', gain: 0.17, pan: 0.35, low: 'G3', yields: true, pattern: 're [a b c] r [a b c] r [a b c] r [a b c]' },
    bass: { instrument: 'slap', gain: 0.5, low: 'E2', pattern: '1q 5e 1 3q 5 | 1q 5e 1 5q 3', fill: '1q 5 1 r' },
    kick: { instrument: 'punch', gain: 0.41, push: 0.6, beat: 'X...X..x|X...X...', fill: 'X...X.X.' },
    clap: { instrument: 'clap', gain: 0.16, beat: '..x...x.|..x...xx' },
    shaker: { instrument: 'shaker', gain: 0.12, pan: -0.3, beat: 'xoxoxoxo' },
    wood: { instrument: 'wood', gain: 0.13, pan: -0.4, from: 0.2, beat: 'x.xx.xx.' },
    snare: { instrument: 'crack', gain: 0.18, from: 0.4, beat: '..X...X.|..X...Xo', fill: '..X.xxXX' },
    round: { instrument: 'marimba', gain: 0.2, pan: 0.45, from: 0.6, low: 'D4', pattern: 'a!e c b c a c b c' },
    tom: { instrument: 'tom', gain: 0.27, pan: 0.2, from: 0.8, beat: '.......x|.....x.x', fill: 'x.xxxxXX' },
    crash: { instrument: 'crash', gain: 0.11, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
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
        bass: 'G2q B2e D3 G3q D3 | C3q E3e G3 E3q C3 | G2q B2e D3 G3q F#3 | D3q A2e D3 F#3q D3 | G3q D3e B2 G2q D3 | E3q G3e E3 B2q G2 | A2q C3 D3 F#2 | G2q D3 G2 r',
      },
    },
    stones: {
      chords: 'C | G | D | Em | C | G | Am7 | D7',
      lines: {
        melody: `G4e C5 E5 G5 E5q C5 | D5e B4 G4 B4 D5q r | F#4e A4 D5 F#5 D5q A4 | E5e B4 G4 B4 E5q r
          | G5e E5 C5 E5 G5 A5 G5 E5 | D5e B4 D5 G5 D5q B4 | C5e D5 E5 C5 A4q C5 | D5e C5 A4 F#4 A4q D4`,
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
    pool: {
      chords: 'G | D | Em | C | G | D | C | G',
      lines: {
        melody: 'B4h D5 | A4h F#4 | G4h B4 | E5h. D5q | D5h G5 | F#5h A5 | G5h E5 | D5h. rq',
        answer: `G4e B4 D5 B4 G4 B4 D5 B4 | F#4e A4 D5 A4 F#4 A4 D5 A4 | G4e B4 E5 B4 G4 B4 E5 B4 | G4e C5 E5 C5 G4 C5 E5 C5
          | G4e B4 D5 B4 G4 B4 D5 B4 | F#4e A4 D5 A4 F#4 A4 D5 A4 | G4e C5 E5 C5 G4 C5 E5 C5 | G4e B4 D5 G5 D5q G4`,
      },
    },
    leap: {
      chords: 'G | G | C | C | G | Em | D | D',
      lines: {
        melody: 'D5e G5 r B5 rh | rw | E5e G5 r C6 rh | rw | D5e G5 r B5 r G5 D5q | E5e G5 r B5 r G5 E5q | F#5e A5 D6 A5 F#5 A5 D5 F#5 | A5q A5 A5e A5 A5q',
        answer: 'rw | rh B4e D5 G5q | rw | rh C5e E5 G5q | rw | rw | rw | rw',
      },
      plays: { chop: 'rw', bass: '1q rh. | 1q 5e 1 3q 5', kick: 'X.......|X...X...', snare: '.|.|.|.|.|.|x.x.xxxx|xxxxXXXX' },
    },
    last: {
      chords: 'G C | D',
      lines: { melody: 'D5e D5 G5q E5e G5 C6q | A5e B5 C6 D6 A5 C6 D6q', bass: 'G2e G2 G3q C3e C3 C4q | D3e D3 D3 D3 D3 D3 D3q' },
      plays: { kick: 'X.X.X.X.|XXXXX...', snare: 'x.x.xxxx|xxxxXXX.', chop: 'rw' },
    },
  },
  opening: { section: 'start', melody: 'lead' },
  form: [
    { section: 'tune', melody: 'lead' },
    { section: 'stones', melody: 'mallet', lift: 0.1 },
    { section: 'bank', melody: 'lead', answer: 'bells', lift: 0.2 },
    { section: 'tune', melody: 'fiddle', lift: 0.25 },
    { section: 'leap', melody: 'mallet', answer: 'lead', rest: ['shaker'] },
    { section: 'pool', melody: 'fiddle', answer: 'lead', lift: 0.2 },
    { section: 'stones', melody: 'lead', lift: 0.45 },
    { section: 'tune', melody: 'lead', lift: 0.4 },
  ],
  turns: [0, -2, 2, 1, -1, 3],
  rise: { from: 0.9, step: { section: 'last', melody: 'fiddle' }, up: 2, then: 6 },
  figures: {
    won: {
      chords: 'C D | G',
      lines: { lead: 'E5e C5 E5 G5 F#5 D5 F#5 A5 | G5h. rq', bells: 'rw | [B5 G5]h. rq', bass: 'C3h D3 | G2h. rq' },
      plays: { kick: 'X...X...|X', clap: '..x.xxxx|x' },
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
