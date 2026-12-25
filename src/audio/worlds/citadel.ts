import type { Piece } from '../score';

/**
 * Down a citadel under the sea, on foot, by the light of a lantern: slow, with much room, never a fright. The tension is the tide.
 * At slack water only a flute, far bells and the drops are left; the ebb brings the current and the low strings, and the flood a deep drum, then the chains.
 * Original, written for stp-games directly in this format: no existing work, theme or recording was transcribed or imitated.
 */
export const citadel: Piece = {
  id: 'citadelle',
  title: 'La citadelle engloutie',
  tempo: 63,
  rush: 0.06,
  beats: 4,
  key: 'D',
  mode: 'minor',
  gain: 0.6,
  tracks: {
    flute: { instrument: 'hollow', gain: 0.4, pan: -0.1, echo: [1.5, 0.3] },
    harp: { instrument: 'pluck', gain: 0.55, pan: 0.2, echo: [0.75, 0.35] },
    horn: { instrument: 'horns', gain: 0.34, pan: -0.2 },
    bells: { instrument: 'bells', gain: 0.24, pan: 0.4, echo: [2, 0.4] },
    sea: { instrument: 'pad', gain: 0.22, pan: -0.25, low: 'A3', pattern: '[a c]w' },
    drops: { instrument: 'marimba', gain: 0.2, pan: 0.45, low: 'D5', echo: [0.5, 0.4], pattern: 'rq. ce rh | rh. re ae | rw | rq be r rh' },
    current: { instrument: 'pluck', gain: 0.24, pan: -0.35, from: 0.2, low: 'D4', pattern: 'ae b c b d c b c' },
    deep: { instrument: 'bass', gain: 0.42, from: 0.3, low: 'D2', pattern: '1h. 5q | 1w' },
    drum: { instrument: 'tom', gain: 0.4, from: 0.4, beat: 'X.......|x.....o.' },
    strings: { instrument: 'pad', gain: 0.14, pan: 0.3, from: 0.5, low: 'D4', pattern: '[b]h [c]' },
    chains: { instrument: 'shaker', gain: 0.12, pan: 0.35, from: 0.6, beat: '..x...xo|......x.' },
    heart: { instrument: 'punch', gain: 0.3, from: 0.7, beat: 'x..o....' },
    rise: { instrument: 'piano', gain: 0.26, pan: 0.1, from: 0.8, low: 'D3', pattern: '1e 5 8 5 10 8 5 8' },
    wave: { instrument: 'sweep', gain: 0.09, pan: -0.3, from: 0.1, beat: 'x|.|.|.' },
  },
  sections: {
    door: { chords: 'Dm | Dm', lines: { melody: 'rh A4 | D5h. rq' } },
    nave: {
      chords: 'Dm | Dm | Bbmaj7 | Am7 | Gm7 | Dm | C | Am',
      lines: { melody: 'rh A4q D5 | E5h. rq | D5h F5q D5 | C5h. rq | rq Bb4 D5 F5 | E5h D5 | E5q G5 E5 C5 | A4h. rq' },
    },
    arches: {
      chords: 'F | C | Dm | Am | Bb | F | Gm7 | Dm',
      lines: {
        melody: 'C5h. A4q | G4h. rq | F4h A4 | E4h. rq | rq F4 Bb4 D5 | C5h A4 | Bb4h. G4q | A4h. rq',
        answer: 'rw | rh C6q G5 | rw | rh A5 | rw | rh C6 | rw | rq D6h rq',
      },
    },
    still: {
      chords: 'Dm7 | Bbmaj7 | Gm7 | Am | Dm7 | Fadd9 | Gm7 | Am',
      lines: {
        melody: 'rh D5 | F5h. rq | rh D5 | C5h. rq | rh A4 | C5h. rq | rq Bb4h D5q | E5h. rq',
        answer: 'A5h rh | rw | D6h rh | rw | F5h rh | rw | Bb5h rh | rw',
      },
    },
    toll: {
      chords: 'Dm | Gm | Dm | Am | Bb | C | Dm | Am',
      lines: { melody: 'D5h. A4q | Bb4h D5 | F5h. E5q | C5h. rq | D5q F5 Bb5 A5 | G5h E5 | F5q E5 D5h | E5h. rq' },
    },
    flood: {
      chords: 'Dm | Bb | Gm | Am | Dm | Bb | C | Dm',
      lines: { melody: 'A4q D5 F5h | F5q D5 Bb4h | G4q Bb4 D5h | C5q A4 E4h | A4q D5 A5h | F5h. D5q | E5q C5 G4 E4 | D4h. rq' },
    },
  },
  opening: { section: 'door', melody: 'flute' },
  form: [
    { section: 'nave', melody: 'flute' },
    { section: 'still', melody: 'harp', answer: 'bells' },
    { section: 'arches', melody: 'horn', answer: 'bells', lift: 0.1 },
    { section: 'flood', melody: 'harp' },
    { section: 'toll', melody: 'flute', lift: 0.1 },
    { section: 'still', melody: 'flute', answer: 'bells', rest: ['drum'] },
    { section: 'nave', melody: 'harp', lift: 0.1 },
    { section: 'flood', melody: 'horn', lift: 0.15 },
    { section: 'arches', melody: 'flute', answer: 'harp' },
  ],
  turns: [0, 1, -2, -4],
  figures: {
    won: { chords: 'Bb C | F', lines: { harp: 'D5q F5 E5 G5 | [A4 C5 F5]h. rq', horn: 'Bb4h C5 | [A4 C5]h. rq', deep: 'Bb2h C3 | F2h. rq', bells: 'rw | rq C6h rq' } },
    lost: { chords: 'Gm Am | Dm', lines: { flute: 'D5q Bb4 C5 A4 | F4h. rq', deep: 'G2h A2 | D2h. rq' } },
    done: { chords: 'Bb C | F', lines: { flute: 'F5q D5 E5 C5 | [A4 C5]h. rq', deep: 'Bb2h C3 | F2h. rq' } },
  },
};
