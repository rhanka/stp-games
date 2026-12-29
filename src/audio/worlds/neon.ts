import type { Piece } from '@sentropic/sound/score';

/** The last lap doubles the tune an octave lower. */
const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * Racing in a city at night: electro funk. A tune of two repeated notes and a leap, over a slap bass that walks from chord to chord.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const neon: Piece = {
  id: 'neons',
  title: 'Les néons',
  tempo: 150,
  rush: 0.06,
  beats: 4,
  swing: 0.56,
  tight: true,
  key: 'E',
  mode: 'minor',
  gain: 0.48,
  tracks: {
    saw: { instrument: 'saw', gain: 0.32, pan: -0.1, echo: [0.75, 0.3] },
    glide: { instrument: 'glide', gain: 0.23, echo: [1.5, 0.28] },
    hollow: { instrument: 'hollow', gain: 0.3, pan: 0.15, echo: [0.75, 0.35] },
    wide: { instrument: 'brass', gain: 0.24, pan: 0.2, octave: -1, aloft: true },
    hits: { instrument: 'brass', gain: 0.15, pan: 0.3, low: 'G4', pattern: 'rw' },
    stabs: { instrument: 'synth', gain: 0.2, pan: 0.35, low: 'B3', yields: true, pattern: 're [a b c] r [a b c]s r r [a b c]e. rq' },
    bass: { instrument: 'slap', gain: 0.5, low: 'E2', pattern: '1e r 8s 1 r 5 8e r 5 1 | 1e r 8s 1 r 5 8e 5 8 5' },
    arp: { instrument: 'synth', gain: 0.13, pan: -0.4, from: 0.35, low: 'E4', yields: true, pattern: 'as c b c d c b c a c b c d c b c' },
    kick: { instrument: 'punch', gain: 0.5, push: 0.5, beat: 'X...X..xX...X...|X...X..xX..xX...', fill: 'X...X..xX.x.X...' },
    snare: { instrument: 'crack', gain: 0.24, beat: '....X..o....X...|....X..o.o..X..o', fill: '....X..x..x.XxXX' },
    hat: { instrument: 'hat', gain: 0.1, pan: -0.2, beat: 'xoxoxoxoxoxoxoxo' },
    open: { instrument: 'open', gain: 0.08, pan: 0.2, from: 0.2, beat: '..x...x...x...x.' },
    bell: { instrument: 'cowbell', gain: 0.07, pan: 0.4, from: 0.55, beat: 'x..x..x...x..x..' },
    clap: { instrument: 'clap', gain: 0.13, pan: -0.15, from: 0.7, beat: '....x.......x.x.' },
    crash: { instrument: 'crash', gain: 0.13, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    sweep: { instrument: 'sweep', gain: 0.12, beat: '.' },
  },
  sections: {
    start: {
      chords: 'C D | Em',
      lines: { melody: 'E5e E5 r B5 r B5 A5 G5 | B5q. B4e D5 E5 G5 r' },
      plays: { snare: '....X..o....X...|X.x.x.x.xxxxXXXX', stabs: '[a b c]q. [a b c]e r [a b c]q. | [a b c]h rh' },
    },
    tune: {
      chords: 'Em | Em | G | Am | C | D | Am7 | Bm Em',
      lines: {
        ...both(`E5e E5 r B5q A5e G5q | A5q G5e E5q. rq | D5e D5 r B5q A5e G5q | A5q G5e E5q. rq
          | E5e E5 r C6q B5e G5q | A5q F#5e D5q. F#5e G5 | A5e A5 r C6q B5e A5q | B5q. A5e G5 F#5 E5q`),
        bass: `E2e r E3s E2 r D3 E3e r B2 D3 | E2e r E3s E2 r D3 E3e D3 B2 F#2 | G2e r G3s G2 r D3 E3e D3 B2 G2 | A2e r A3s A2 r E3 G3e E3 D3 B2
          | C3e r C4s C3 r G3 C4e B3 G3 E3 | D3e r D4s D3 r A3 F#3e D3 C3 B2 | A2e r A3s A2 r E3 A3e G3 E3 C3 | B2e r B3s B2 r F#3 E3e D3 B2 E2`,
      },
    },
    ride: {
      chords: 'C | D | Em | Em | C | D | G | Bm',
      lines: both('E5h. G5q | F#5h. A5q | G5q. F#5e E5q B5 | B5h. rq | C6h. B5q | A5q. B5e A5q F#5 | G5h B5 | F#5h. rq'),
      plays: { hits: 'rh re [a c] [a c]q', stabs: 'rw', bass: '1e 1 8 1 1 1 8 5' },
    },
    tunnel: {
      chords: 'Em | Em | C | D | Em | Em | Am | Bm',
      lines: {
        melody: `E5e r G5s E5 r D5 E5q r | rh B4s D5 E5 r G5e r | E5e r G5s E5 r D5 C5q r | rh A4s D5 F#5 r A5e r
          | B5e r B5s A5 r G5 B5q r | rh G5s A5 B5 r D6e r | C6e B5 A5 G5 A5 G5 E5 D5 | F#5e F#5s F#5 F#5e F#5 A5 A5 B5 B5`,
      },
      plays: {
        kick: 'X.......X..x....|X.......X..x....|X.......X..x....|X.......X..x....|X...X...X...X...|X...X...X...X...|X...X...X...X...|X.X.X.X.X.......',
        snare: '....X.......X...|....X.......X.oo|....X.......X...|....X.......X.oo|....X.......X...|....X.......X.oo|x.x.x.x.x.x.x.x.|xxxxxxxxXXXXXXXX',
        sweep: '.|.|.|.|.|.|.|X', stabs: 'rw', hat: '..x...x...x...x.',
      },
    },
    sky: {
      chords: 'Am | D | G | C | Am | Bm | Em | Em',
      lines: both(`A5e. G5s E5e A5 r C6 B5 A5 | F#5e. E5s D5e F#5 r A5 G5 F#5 | G5e. F#5s D5e G5 r B5 A5 G5 | E5q. G5e C6h
        | A5e. G5s E5e A5 r C6 D6 C6 | B5e. A5s F#5e B5 r D6 B5 A5 | G5s A5 B5 G5 E5e G5 B5q A5s G5 F#5e | E5h. rq`),
    },
    last: {
      chords: 'Em G | Bm',
      lines: { ...both('B4e B4 E5q B4e D5 G5q | F#5s E5 F#5 G5 A5 G5 A5 B5 B5e B5 B5q'), bass: 'E2e E2 E3q G2e G2 G3q | B2e B2 B2 B2 B2 B2 B2q' },
      plays: { kick: 'X...X...X...X...|X.X.X.X.X.......', snare: 'x.x.x.x.xxxxxxxx|xxxxxxxxXXXXX...', sweep: 'X|.', stabs: 'rw', bell: 'x.x.x.x.x.x.x.x.' },
    },
  },
  opening: { section: 'start', melody: 'saw' },
  form: [
    { section: 'tune', melody: 'saw' },
    { section: 'tune', melody: 'hollow', lift: 0.2 },
    { section: 'ride', melody: 'glide', lift: 0.15 },
    { section: 'sky', melody: 'hollow', lift: 0.1 },
    { section: 'tunnel', melody: 'hollow', rest: ['open', 'clap'] },
    { section: 'tune', melody: 'saw', lift: 0.4 },
    { section: 'ride', melody: 'glide', lift: 0.35 },
    { section: 'sky', melody: 'saw', rest: ['stabs'], lift: 0.3 },
    { section: 'ride', melody: 'saw', lift: 0.5 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 1, step: { section: 'last', melody: 'saw' }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'C D | G | G',
      lines: {
        saw: 'E5e E5 r C6 A5 A5 r D6 | B5e B5 r D6q B5e G5q | [D5 G5 B5]h. rq',
        hits: '[G4 C5]q [G4 C5]e r [A4 D5]q [A4 D5]e r | [B4 D5]e [B4 D5] r [B4 D5]q. rq | [G4 B4 D5]h. rq',
        bass: 'C3e C3 C4 G3 D3 D3 D4 F#3 | G3e G3 D3 B2 G2q A2e B2 | G2h. rq',
      },
      plays: { kick: 'X...X...X...X...|X..X..X.....X...|X', snare: '....X.......X...|x..x..x.xxxxXXXX|X', crash: '.|.|X' },
    },
    lost: {
      chords: 'Am D | G',
      lines: { glide: 'E5q C5e E5 D5q. A4e | B4h. rq', stabs: '[E4 A4 C5]h [F#4 A4 D5] | [D4 G4 B4]h. rq', bass: 'A2q. E3e D3q F#2 | G2h. rq' },
    },
    done: {
      chords: 'C D | G',
      lines: { saw: 'E5e E5 r G5 F#5 F#5 r A5 | G5h. rq', stabs: '[G4 C5]q [G4 C5]e r [A4 D5]q [A4 D5]e r | [B4 D5]h. rq', bass: 'C3e C3 G3 C3 D3 D3 A2 F#2 | G2h. rq' },
      plays: { kick: 'X...X...X...X...|X', snare: '....X...x.x.XXXX|X' },
    },
  },
};
