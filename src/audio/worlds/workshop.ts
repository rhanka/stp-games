import type { Piece } from '@sentropic/sound/score';

/** The last lap doubles the tune an octave lower. */
const both = (tune: string) => ({ melody: tune, wide: tune });

/**
 * A giant workshop by night: a swing for machines. The hammer falls on the first and third beats, the belts turn off the beat, and the band answers them.
 * Its tempo is the one of the machines, four beats in two seconds: they can strike with it.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const workshop: Piece = {
  id: 'atelier',
  title: 'Minuit à l’atelier',
  tempo: 120,
  rush: 0.06,
  beats: 4,
  swing: 0.64,
  key: 'D',
  mode: 'dorian',
  gain: 0.5,
  tracks: {
    reed: { instrument: 'hollow', gain: 0.32, pan: -0.1 },
    marimba: { instrument: 'marimba', gain: 0.55, pan: 0.2 },
    glide: { instrument: 'glide', gain: 0.24, echo: [1, 0.25] },
    brass: { instrument: 'brass', gain: 0.3, pan: 0.1 },
    wide: { instrument: 'brass', gain: 0.22, pan: 0.25, octave: -1, aloft: true },
    hits: { instrument: 'brass', gain: 0.15, pan: 0.3, from: 0.2, low: 'A3', pattern: 'rh re cq re | rw' },
    chop: { instrument: 'piano', gain: 0.24, pan: -0.35, low: 'A3', yields: true, pattern: 're [b c] r [b c] r [b c] r [b c]' },
    pad: { instrument: 'pad', gain: 0.08, pan: 0.35, from: 0.3, low: 'A3', yields: true, pattern: 'cw' },
    cogs: { instrument: 'pluck', gain: 0.17, pan: 0.4, from: 0.45, low: 'D4', pattern: 'ae b c b d c b c' },
    bass: { instrument: 'slap', gain: 0.5, low: 'D2', pattern: '1q 3 5 8 | 8q 5 3 5', fill: '1q 5 8 5' },
    kick: { instrument: 'punch', gain: 0.48, push: 0.55, beat: 'X.X.X.X.', fill: 'X.X.X.xx' },
    snare: { instrument: 'crack', gain: 0.2, beat: '..X...X.|..X...Xo', fill: '..X.x.XX' },
    hammer: { instrument: 'cowbell', gain: 0.08, pan: -0.25, beat: 'X...x...' },
    tick: { instrument: 'wood', gain: 0.1, pan: 0.3, beat: 'x.x.x.x.' },
    hat: { instrument: 'hat', gain: 0.1, pan: -0.2, beat: '.x.x.x.x' },
    steam: { instrument: 'shaker', gain: 0.13, pan: 0.35, from: 0.35, beat: '..X..xX.' },
    ratchet: { instrument: 'bongo', gain: 0.13, pan: -0.4, from: 0.55, beat: 'x.xx.xx.|x.xx.xxx' },
    clap: { instrument: 'clap', gain: 0.13, pan: -0.15, from: 0.7, beat: '..X...X.' },
    tom: { instrument: 'tom', gain: 0.3, pan: -0.2, from: 0.8, beat: '.......x|.....x.x', fill: 'x.xxxxXX' },
    crash: { instrument: 'crash', gain: 0.12, pan: 0.25, beat: 'X|.|.|.|.|.|.|.' },
    sweep: { instrument: 'sweep', gain: 0.11, beat: '.' },
  },
  sections: {
    start: {
      chords: 'Dm7 | Am7',
      lines: { melody: 'D5e r F5 r A5 r F5 r | E5e r G5 r A5q r' },
      plays: { kick: 'X...X...|X.X.X.X.', snare: '.|x.x.xxXX', hat: '.', bass: '1q rh. | 1q 5 8 5' },
    },
    tune: {
      chords: 'Dm7 | G7 | Dm7 | G7 | F | C | Em7 Am7 | Dm7',
      lines: {
        ...both(`A4e D5 F5 D5 r A4 C5 D5 | B4q. G4e B4 D5 rq | A4e D5 F5 D5 r A5 G5 F5 | G5q. F5e D5q r
          | A5e F5 r C5 A5 F5 r C5 | G5e E5 r C5 G5q E5 | G5e E5 D5 B4 C5 E5 A4 C5 | D5q r D5e D5 rq`),
        bass: 'D2q F2 A2 C3 | B2q G2 B2 D3 | D3q C3 A2 F2 | G2q A2 B2 D3 | F2q A2 C3 A2 | C3q G2 E2 G2 | E2q G2 A2 C3 | D2q A2 D3 r',
      },
    },
    belt: {
      chords: 'F | C | G | Dm | F | C | Em7 | Am',
      lines: {
        ...both('A4q. C5e F5h | E5q. D5e C5h | D5q. B4e G5h | F5h D5q r | A5q. G5e F5q C5 | E5q G5 C6h | B5q. G5e E5q D5 | E5h. rq'),
        answer: 'rw | rh G4e C5 E5 r | rw | rh A4e D5 F5 r | rw | rh E5e G5 r C5 | rw | rh A4e C5 E5 r',
      },
      plays: { chop: '[b c]q. [b c]e r [b c]q.', hits: 'rw' },
    },
    // The machines alone, and the band that answers them.
    cogwheels: {
      chords: 'Dm7 | Dm7 | G7 | G7 | Dm7 | Dm7 | Em7 | Am7',
      lines: {
        melody: 'D5e D5 r F5 r D5 rq | rw | D5e D5 r G5 r D5 rq | rw | D5e F5 r A5 r F5 r D5 | F5e F5 r C5 r A4 rq | E5e E5 G5 G5 B5 B5 G5 E5 | A5q A5 A5e A5 A5q',
        answer: `rw | rq [F4 A4]e r [F4 A4] r [A4 C5]q | rw | rq [G4 B4]e r [G4 B4] r [B4 D5]q | rw | rw | rw
          | [E4 A4]q [E4 A4] [E4 A4]e [E4 A4] [E4 A4]q`,
      },
      plays: {
        kick: 'X...X...|X...X...|X...X...|X...X...|X.X.X.X.|X.X.X.X.|X.X.X.X.|XxXxXXXX', snare: '.|......xx|.|......xx|..X...X.|..X...X.|x.x.x.x.|xxxxXXXX',
        hammer: 'X...X.x.', ratchet: 'x.xx.xx.', bass: '1q rh. | 1q rh. | 1q rh. | 1q rh. | 1q 3 5 8 | 8q 5 3 5 | 1q 1 1 1 | 1q 1 1e 1 1q', chop: 'rw', hits: 'rw', sweep: '.|.|.|.|.|.|.|X',
      },
    },
    chase: {
      chords: 'Dm | Em | F | G | Am | G | F Em | Dm',
      lines: both(`D5e F5 A5 F5 D5 F5 A5q | E5e G5 B5 G5 E5 G5 B5q | F5e A5 C6 A5 F5 A5 C6q | G5e B5 D6 B5 G5 B5 D6q
        | E5e A5 C6 A5 E6q C6 | D6e B5 G5 B5 D6q B5 | C6e A5 F5 A5 B5 G5 E5 G5 | D5q A5 D6 r`),
      plays: { bass: '1e 1 8 1 5 1 8 5' },
    },
    last: {
      chords: 'Dm F | Am',
      lines: { ...both('D5e F5 A5q F5e A5 C6q | A5e A5 A5 A5 A5 A5 A5q'), bass: 'D2e D2 D3q F2e F2 F3q | A2e A2 A2 A2 A2 A2 A2q' },
      plays: { kick: 'X.X.X.X.|XXXXX...', snare: 'x.x.xxxx|xxxxXXX.', sweep: 'X|.', chop: 'rw', hits: 'rw', hammer: 'X.X.X.X.' },
    },
  },
  opening: { section: 'start', melody: 'marimba' },
  form: [
    { section: 'tune', melody: 'reed' },
    { section: 'tune', melody: 'marimba', lift: 0.2 },
    { section: 'belt', melody: 'glide', answer: 'marimba', lift: 0.15 },
    { section: 'chase', melody: 'reed', lift: 0.25 },
    { section: 'cogwheels', melody: 'marimba', answer: 'brass', rest: ['hat', 'clap', 'pad'] },
    { section: 'tune', melody: 'brass', rest: ['hits'], lift: 0.4 },
    { section: 'belt', melody: 'reed', answer: 'marimba', lift: 0.35 },
    { section: 'chase', melody: 'brass', rest: ['hits'], lift: 0.5 },
  ],
  turns: [0, 2, -2, 1, -1, -3],
  rise: { from: 1, step: { section: 'last', melody: 'reed' }, up: 2, then: 5 },
  figures: {
    won: {
      chords: 'G C | F | F',
      lines: {
        reed: 'B4e D5 G5q C5e E5 G5q | A5e F5 C5 F5 A5q r | [C5 F5 A5]h. rq',
        brass: '[G4 B4 D5]q r [G4 C5 E5] r | [A4 C5]e [A4 C5] r [A4 C5]q. rq | [F4 A4 C5]h. rq',
        bass: 'G2q B2 C3 E3 | F3q C3e A2 F2q A2e C3 | F2h. rq',
      },
      plays: { kick: 'X.X.X.X.|X..X....|X', snare: '..X...X.|x..xxxXX|X', crash: '.|.|X', hammer: 'X...X...|X..X....|X' },
    },
    lost: {
      chords: 'Am G | F',
      lines: { glide: 'E5q. C5e B4q. G4e | A4h. rq', chop: '[C4 E4 A4]h [B3 D4 G4] | [A3 C4 F4]h. rq', bass: 'A2q E3 G2 B2 | F2h. rq' },
    },
    done: {
      chords: 'G C | F',
      lines: { reed: 'D5e D5 G5q E5e E5 C5q | F5h. rq', brass: '[G4 B4]q r [G4 C5] r | [F4 A4 C5]h. rq', bass: 'G2q D3 C3 E3 | F2h. rq' },
      plays: { kick: 'X.X.X.X.|X', snare: '..X.xxXX|X' },
    },
  },
};
