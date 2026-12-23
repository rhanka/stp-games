import type { World } from '../score';

/** Racing: horns and marimba over a light street-band groove. */
export const fanfare: World = {
  id: 'fanfare',
  title: 'La fanfare des lampions',
  mood: 'dynamic',
  tempo: 126,
  rush: 0.08,
  beats: 4,
  key: 'F',
  mode: 'major',
  gain: 0.42,
  tracks: {
    horns: { instrument: 'horns', gain: 0.4, pan: -0.15 },
    mallet: { instrument: 'marimba', gain: 0.55, pan: 0.3 },
    bells: { instrument: 'bells', gain: 0.35, pan: 0.4, octave: 1 },
    // Three, three and two: the heart of the groove.
    riff: { instrument: 'marimba', gain: 0.32, pan: -0.35, murmur: true, low: 'C4', pattern: 'd!e b c d! b c d! c | d!e c b d! c b c! b' },
    bass: { instrument: 'bass', gain: 0.52, murmur: true, low: 'E2', pattern: '1q. 5e rq 8e 5 | 1q. 5e rq 5q', fill: '1q. 5e 8q 5q' },
    stabs: { instrument: 'horns', gain: 0.16, pan: 0.15, from: 0.25, low: 'A3', pattern: 're [a b c]e rq re [a b c]e rq | rq. [a b c]e rq [a b c]e r' },
    kick: { instrument: 'kick', gain: 0.42, beat: 'X.....x.x.......|X.....x.x.....o.', fill: 'X...x...x...x...' },
    snare: { instrument: 'snare', gain: 0.17, beat: '....x..o....x...|....x..o....x..o', fill: '....x..ox.x.xxXX' },
    shaker: { instrument: 'shaker', gain: 0.11, pan: 0.25, beat: 'xoooxoooxoooxooo' },
    wood: { instrument: 'wood', gain: 0.13, pan: -0.4, from: 0.5, beat: 'x..x..x...x.x...' },
    hat: { instrument: 'hat', gain: 0.07, pan: -0.2, from: 0.65, beat: '..x...x...x...x.' },
    tom: { instrument: 'tom', gain: 0.28, pan: 0.2, from: 0.8, beat: '..............x.|..........x...x.', fill: '........x.x.x.xx' },
  },
  sections: {
    start: {
      chords: 'F | Bb C',
      lines: { melody: 'rh C5e F4 A4 C5 | D5e Bb4 D5q E5e C5 E5q' },
    },
    tune: {
      chords: 'F | F | Bb | C | F | Dm | Gm7 C7 | F',
      lines: {
        melody: `C4e F4 G4 A4q F4e C5q | C5e A4q G4e F4h | D5e Bb4 F4 G4q Bb4e D5q | C5e D5q C5e G4h
          | C4e F4 G4 A4q C5e A4q | F4e A4q D5e C5h | Bb4e D5 Bb4 G4 E4 G4 Bb4 G4 | F4q. A4e F4q r`,
      },
    },
    bridge: {
      chords: 'Dm | Am | Bb | F | Gm7 | Dm | Bb | C7',
      lines: {
        melody: `A4q. F4e D4q F4 | E4q. A4e C5h | D5q. C5e Bb4q F4 | A4q. G4e F4h
          | G4e A4 Bb4 D5q Bb4e G4q | F4e A4q F4e D4h | Bb4e D5q Bb4e F4q Bb4 | G4q Bb4 C5h`,
        answer: `rh D5e F5 A5 F5 | rh C5e E5 A5 E5 | rh D5e F5 Bb5 F5 | rh C5e F5 A5 F5
          | rh D5e G5 Bb5 G5 | rh D5e F5 A5 F5 | rh F5e D5 F5 Bb5 | rh E5e G5 Bb5 G5`,
      },
    },
    dance: {
      chords: 'Bb | C | Am | Dm | Bb | C | F | F',
      lines: {
        melody: `F4s G4 Bb4 C5 D5e Bb4 C5s Bb4 G4e F4q | G4s A4 C5 D5 E5e C5 D5s C5 A4e G4q | E5e C5 A4 C5 E5q C5 | F5e D5 A4 D5 F5q D5
          | D5s F5 D5 Bb4 F4e Bb4 D5s Bb4 F4e D5q | E5s G5 E5 C5 G4e C5 E5s C5 G4e E5q | F5e C5 A4 C5 F4 A4 C5 A4 | F4q A4e C5 F5h`,
      },
    },
    parade: {
      chords: 'F | Bb | C | Dm | Bb | F | Gm7 | C',
      lines: {
        melody: 'C5h. A4q | Bb4h D5 | C5h. G4q | A4w | Bb4h. F4q | A4h F4 | G4h Bb4 | C5h. rq',
        answer: `F5e C5 A4 C5 F5 C5 A4 C5 | F5e D5 Bb4 D5 F5 D5 Bb4 D5 | G5e E5 C5 E5 G5 E5 C5 E5 | F5e D5 A4 D5 F5 D5 A4 D5
          | F5e D5 Bb4 D5 F5 D5 Bb4 D5 | F5e C5 A4 C5 F5 C5 A4 C5 | G5e D5 Bb4 D5 G5 D5 Bb4 D5 | G5e E5 C5 E5 G5 E5 G5 C6`,
      },
    },
  },
  opening: { section: 'start', melody: 'horns' },
  form: [
    { section: 'tune', melody: 'horns' },
    { section: 'tune', melody: 'mallet', rest: ['riff'], lift: 0.1 },
    { section: 'bridge', melody: 'horns', answer: 'mallet' },
    { section: 'tune', melody: 'horns', lift: 0.25 },
    { section: 'dance', melody: 'mallet', rest: ['stabs', 'riff'] },
    { section: 'parade', melody: 'horns', answer: 'mallet', rest: ['riff', 'stabs'], lift: 0.1 },
    { section: 'dance', melody: 'horns', lift: 0.3 },
    { section: 'bridge', melody: 'mallet', answer: 'bells', rest: ['snare', 'kick'] },
    { section: 'tune', melody: 'bells', rest: ['snare'], lift: 0.1 },
    { section: 'parade', melody: 'horns', answer: 'bells', rest: ['stabs'], lift: 0.3 },
    { section: 'dance', melody: 'mallet', rest: ['riff'], lift: 0.5 },
    { section: 'tune', melody: 'horns', rest: ['riff'], lift: 0.3 },
  ],
  turns: [0, 2, -2, 3, 1],
  figures: {
    won: {
      chords: 'Bb C | F',
      lines: {
        horns: 'D5e Bb4 D5q E5e C5 E5q | F5h. rq',
        mallet: '[Bb4 D5]e F4 [Bb4 D5]q [C5 E5]e G4 [C5 E5]q | [A4 C5 F5]h. rq',
        bass: 'Bb2q Bb2 C3 C3 | F2h. rq',
      },
    },
    lost: {
      chords: 'Gm7 C7 | F',
      lines: { mallet: 'Bb4q G4 E4 G4 | [F4 A4]h. rq', bass: 'G2h C3 | F2h. rq' },
    },
    done: {
      chords: 'Bb C | F',
      lines: { horns: 'D4h E4 | F4h. rq', mallet: 'D5q Bb4 C5 G4 | [A4 C5]h. rq', bass: 'Bb2h C3 | F2h. rq' },
    },
  },
};
