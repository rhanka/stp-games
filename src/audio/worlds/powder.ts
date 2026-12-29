import type { Piece } from '@sentropic/sound/score';

const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * Down a white slope: a fast, bright tune that turns left and right, then slides. In the jump the drums are gone and the wind is left.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const powder: Piece = {
  id: 'poudreuse',
  title: 'Poudreuse',
  tempo: 166,
  rush: 0.07,
  beats: 4,
  key: 'G',
  mode: 'major',
  gain: 0.41,
  tracks: {
    lead: { instrument: 'hollow', gain: 0.32, pan: -0.1, echo: [1.5, 0.28] },
    saw: { instrument: 'saw', gain: 0.42, pan: 0.1 },
    glide: { instrument: 'glide', gain: 0.24, echo: [1.5, 0.3] },
    wide: { instrument: 'brass', gain: 0.2, pan: 0.2, octave: -1, aloft: true },
    bells: { instrument: 'bells', gain: 0.17, pan: 0.4, from: 0.3, low: 'G5', pattern: 'rq a rq c | rq b rq c' },
    chords: { instrument: 'synth', gain: 0.17, pan: 0.35, low: 'B3', yields: true, pattern: 're [a b c] r [a c] r [a b c] r [a c]' },
    pad: { instrument: 'pad', gain: 0.13, from: 0.2, low: 'A3', yields: true, pattern: '[a c]w' },
    bass: { instrument: 'synth', gain: 0.28, low: 'E2', pattern: '1e 1 8 1 1 1 5 8' },
    kick: { instrument: 'punch', gain: 0.48, push: 0.5, beat: 'X...X...X...X...|X...X...X...X.x.', fill: 'X...X...X.X.X...' },
    snare: { instrument: 'crack', gain: 0.21, beat: '....X.......X...|....X.......X..o', fill: '....X...x.x.xXXX' },
    hat: { instrument: 'hat', gain: 0.1, pan: -0.25, beat: 'xoXoxoXoxoXoxoXo' },
    open: { instrument: 'open', gain: 0.08, pan: 0.2, from: 0.4, beat: '..x...x...x...x.' },
    clap: { instrument: 'clap', gain: 0.12, pan: -0.15, from: 0.6, beat: '....x.......x...' },
    crash: { instrument: 'crash', gain: 0.13, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    sweep: { instrument: 'sweep', gain: 0.12, beat: '.' },
  },
  sections: {
    start: {
      chords: 'C D | G',
      lines: { melody: 'C6e G5 E5 G5 D6 A5 F#5 A5 | B5e G5 D5 G5 B5q r' },
      plays: { kick: 'X...X...X...X...|X.......X.X.X...', snare: '.|x.x.x.x.xxxxXXXX', sweep: 'X|.' },
    },
    tune: {
      chords: 'G | D | Em | C | G | D | C D | G',
      lines: {
        ...both(`D5q G5e D5 B5q. A5e | A5e G5 F#5 D5 A4h | E5q G5e E5 B5q. A5e | G5e F#5 E5 C5 G4h
          | D5q G5e D5 B5q. D6e | C6e B5 A5 F#5 D5h | E5e G5 C6 B5 A5 F#5 A5 B5 | G5h. rq`),
        bass: `G2e G2 D3 G2 G2 G2 B2 C3 | D3e D3 A2 D3 D3 D3 F#3 D3 | E3e E3 B2 E3 E3 E3 D3 B2 | C3e C3 G3 C3 C3 B2 A2 F#2
          | G2e G2 D3 G2 G2 G2 A2 B2 | D3e D3 A2 D3 C3 C3 B2 A2 | C3e C3 G3 C3 D3 D3 A2 F#2 | G2e G2 D3 G2 G2q r`,
      },
    },
    slope: {
      chords: 'Em | C | G | D | Em | C | D | D',
      lines: both('B5h. G5q | E5q. G5e C6h | B5h. A5q | F#5q. A5e D5h | E5q G5 B5 E6 | D6q. C6e G5h | A5q. B5e C6q A5 | D6h. rq'),
      plays: { hat: 'XoxoXoxoXoxoXoxo', snare: '....X..o....X...' },
    },
    gates: {
      chords: 'C | D | Bm | Em | C | D | G | D',
      lines: both(`C5s E5 G5 E5 C5 E5 G5 C6 E5q G5 | D5s F#5 A5 F#5 D5 F#5 A5 D6 F#5q A5 | B4s D5 F#5 D5 B4 D5 F#5 B5 D5q F#5 | E5s G5 B5 G5 E5 G5 B5 E6 B5q G5
        | C6e G5 E5 G5 C6 G5 E6 C6 | A5e F#5 D5 F#5 A5 D6 A5 F#5 | G5s A5 B5 A5 G5 A5 B5 D6 B5q G5 | A5h rh`),
    },
    flight: {
      chords: 'Em | Em | C | C | G | G | D | D',
      lines: { melody: 'B4w | E5h. D5q | C5h E5 | G5h. rq | D5h B5 | G5h. A5q | F#5q A5 F#5 A5 | D5e D5 F#5 F#5 A5 A5 D6q' },
      plays: {
        kick: 'X|.|.|.|X.......X.......|X.......X.......|X...X...X...X...|X.X.X.X.X.......', snare: '.|.|.|.|.|.|x.x.x.x.x.x.x.x.|xxxxxxxxXXXXXXXX', hat: '.|.|.|.|..x...x...x...x.',
        sweep: '.|X|.|X|.|.|.|X', bass: '1w | 1w | 1w | 1w | 1h 1 | 1h 5 | 1e 1 1 1 1 1 1 1', chords: 'as b c b a b c b a b c b a b c b',
      },
    },
    last: {
      chords: 'G C | D',
      lines: { ...both('D5e D5 G5q E5e G5 C6q | A5s G5 A5 B5 C6 B5 C6 D6 D6e D6 D6q'), bass: 'G2e G2 G3q C3e C3 C4q | D3e D3 D3 D3 D3 D3 D3q' },
      plays: { kick: 'X...X...X...X...|X.X.X.X.X.......', snare: 'x.x.x.x.x.x.xxxx|xxxxxxxxXXXXX...', sweep: 'X|.', chords: 'rw' },
    },
  },
  opening: { section: 'start', melody: 'lead' },
  form: [
    { section: 'tune', melody: 'lead' },
    { section: 'gates', melody: 'lead', lift: 0.1 },
    { section: 'slope', melody: 'glide', lift: 0.25 },
    { section: 'tune', melody: 'saw', lift: 0.3 },
    { section: 'flight', melody: 'glide', rest: ['bells', 'clap', 'open'], lift: 0.2 },
    { section: 'tune', melody: 'lead', lift: 0.45 },
    { section: 'slope', melody: 'saw', lift: 0.5 },
    { section: 'gates', melody: 'saw', rest: ['chords'], lift: 0.4 },
  ],
  turns: [0, 2, -2, 1, -1, -3, 3],
  rise: { from: 0.9, step: { section: 'last', melody: 'saw' }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'C D | G | G',
      lines: {
        saw: 'E5e G5 C6q F#5e A5 D6q | B5e D6 B5 G5 D5 G5 B5 D6 | [B4 D5 G5]h. rq',
        bass: 'C3e C3 G3 C3 D3 D3 A2 F#2 | G2e G2 D3 G2 B2 G2 A2 B2 | G2h. rq',
      },
      plays: { kick: 'X...X...X...X...|X...X...X...X...|X', snare: '....X.......X...|x.x.x.x.xxxxXXXX|X', crash: 'X|.|X' },
    },
    lost: {
      chords: 'Am D | G',
      lines: { glide: 'E5q. C5e A4q. D5e | B4h. rq', pad: '[A3 C4 E4]h [A3 D4 F#4] | [B3 D4 G4]w', bass: 'A2h D3 | G2h. rq' },
    },
    done: {
      chords: 'C D | G',
      lines: { lead: 'E5e G5 C6q F#5e A5 D6q | B5h. rq', pad: '[G3 C4 E4]h [A3 D4 F#4] | [B3 D4 G4]w', bass: 'C3e C3 G3 C3 D3 D3 A2 F#2 | G2h. rq' },
      plays: { kick: 'X...X...X...X...|X', snare: '....X...x.x.XXXX|X' },
    },
  },
};
