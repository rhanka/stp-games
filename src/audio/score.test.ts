import { describe, expect, it } from 'vitest';
import { parseChord, parsePitch } from './notes';
import { arrange, barsOf, chordPitch, parseChords, parseLine, type Section, tonicOf, type World } from './score';

const world = (section: Section, tracks: World['tracks'], more: Partial<World> = {}): World => ({
  id: 'demo', title: 'Démo', tempo: 100, beats: 4, key: 'C', mode: 'major', gain: 1, tracks,
  sections: { a: section }, opening: { section: 'a' }, form: [{ section: 'a' }], turns: [0], figures: { won: section, lost: section, done: section }, ...more,
});
const played = (of: World) => arrange(of, { section: 'a', melody: 'lead' }).map(({ start, length, pitch }) => [start, length, pitch]);

it('reads pitches and chords', () => {
  expect(['C4', 'A4', 'Bb3', 'F#5', 'Eb5'].map(parsePitch)).toEqual([60, 69, 58, 78, 75]);
  expect(parseChord('F#m7')).toEqual({ name: 'F#m7', root: 6, tones: [0, 3, 7, 10] });
  expect(() => parsePitch('H4')).toThrow('Unknown pitch');
  expect(() => parseChord('C13')).toThrow('Unknown chord');
  expect(parseChords('C | F F G', 3).map(({ start, end, chord }) => [start, end, chord.name])).toEqual([[0, 3, 'C'], [3, 4, 'F'], [4, 5, 'F'], [5, 6, 'G']]);
});

it('reads a line: lengths that stay, dots, rests, accents and chords', () => {
  const [first, second] = parseLine('C4q. D4e r!q [C4 E4] | G4!e A4 B4h.', 4);
  expect(first.map(({ start, length, names }) => [start, length, names])).toEqual([[0, 1.5, ['C4']], [1.5, 0.5, ['D4']], [2, 1, []], [3, 1, ['C4', 'E4']]]);
  expect(second.map(({ start, accent }) => [start, accent])).toEqual([[0, true], [0.5, false], [1, false]]);
});

it('refuses a bar that is not exactly full, and what it cannot read', () => {
  expect(() => parseLine('C4q D4 E4', 4)).toThrow('3 beats instead of 4, bar 1');
  expect(() => parseLine('C4h | D4h. E4q', 2)).toThrow('4 beats instead of 2, bar 2');
  expect(() => parseLine('C4 D4', 2)).toThrow('No length yet');
  expect(() => parseLine('C4q ?q', 2)).toThrow('Cannot read');
  const short = { chords: 'C | F', lines: { melody: 'C4w' } };
  expect(() => played(world(short, { lead: { instrument: 'piano', gain: 1 } }))).toThrow('1 bars instead of 2');
});

it('places the tones of a chord from its root, or as close as possible', () => {
  const low = parsePitch('C3');
  const names = (chord: string, tones: string[]) => tones.map((tone) => chordPitch(parseChord(chord), tone, low));
  expect(names('G', ['1', '3', '5', '7', '8', '10', '12'])).toEqual([55, 59, 62, 67, 67, 71, 74]);
  expect(names('G7', ['7'])).toEqual([65]);
  expect(names('G', ['a', 'b', 'c', 'd'])).toEqual([50, 55, 59, 62]);
  expect(() => names('G', ['2'])).toThrow('Unknown tone');
});

describe('accompaniment', () => {
  const section = { chords: 'C F | G', lines: {} };
  it('never holds a note over the next chord, and plays a held sound again there', () => {
    const track = { gain: 1, low: 'C3', pattern: '1w' };
    expect(played(world(section, { part: { ...track, instrument: 'piano' } }))).toEqual([[0, 2, 48], [4, 4, 55]]);
    expect(played(world(section, { part: { ...track, instrument: 'pad' } }))).toEqual([[0, 2, 48], [2, 2, 53], [4, 4, 55]]);
  });
  it('repeats a beat, and ends the section with its fill', () => {
    const notes = played(world({ chords: 'C | C | C', lines: {} }, { drum: { instrument: 'kick', gain: 1, beat: 'x...|..x.', fill: 'xxxx' } }));
    expect(notes.map(([start]) => start)).toEqual([0, 6, 8, 9, 10, 11]);
  });
});

it('has patterns of a section, and written parts, that take the place of those of the track', () => {
  const tracks = { drum: { instrument: 'kick', gain: 1, beat: 'x...', fill: 'xxxx' }, low: { instrument: 'bass', gain: 1, low: 'C2', pattern: '1w' } } as const;
  const starts = (section: Section, wanted: string) => arrange(world(section, tracks), { section: 'a' }).filter(({ track }) => track === wanted).map(({ start }) => start);
  const one = { chords: 'C | C', lines: { low: 'C2h E2 | G2q A2 B2 C3' }, plays: { drum: '..x.' } };
  expect(starts(one, 'low')).toEqual([0, 2, 4, 5, 6, 7]);
  expect(starts(one, 'drum')).toEqual([2, 6]);
  expect(starts({ chords: 'C | C', lines: {}, plays: { low: '1h 5' } }, 'low')).toEqual([0, 2, 4, 6]);
});

it('swings the sixteenths alone when the music is tight', () => {
  const tight = world({ chords: 'C', lines: { melody: 'C4s D4 E4 F4 G4h.' } }, { lead: { instrument: 'piano', gain: 1 } }, { swing: 0.6, tight: true });
  expect(played(tight).map(([start]) => start)).toEqual([0, 0.3, 0.5, 0.8, 1]);
});

it('gives the effects the major key that shares the notes of a minor music', () => {
  const keyOf = (mode: World['mode']) => tonicOf(world({ chords: 'C', lines: {} }, {}, { mode }));
  expect([keyOf('major'), keyOf('blues'), keyOf('minor'), keyOf('dorian')]).toEqual([0, 0, 3, 3]);
});

it('moves the notes that fall between the beats, and nothing else', () => {
  const swinging = world({ chords: 'C', lines: { melody: 'C4e D4 E4q F4e G4 A4q' } }, { lead: { instrument: 'piano', gain: 1 } }, { swing: 0.6 });
  expect(played(swinging).map(([start]) => start)).toEqual([0, 0.6, 1, 2, 2.6, 3]);
  expect(barsOf(swinging.sections.a)).toBe(1);
});
