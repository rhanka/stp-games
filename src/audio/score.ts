/**
 * The score format. A piece is data: tracks, sections written as short texts, and the order in which they are played.
 * The README of the package explains how to write one.
 */
import type { InstrumentId } from './instruments.js';
import { type Chord, type Mode, MODES, parseChord, parseClass, parsePitch, placeAbove } from './notes.js';

export interface Track {
  readonly instrument: InstrumentId;
  /** Loudness beside the other tracks. */
  readonly gain: number;
  /** From -1, left, to 1, right. */
  readonly pan?: number;
  /** Silent under this tension, from 0 to 1. */
  readonly from?: number;
  /** Full tension can be kept for a moment apart, such as a flight. True: heard only then. False: silent then. */
  readonly aloft?: boolean;
  /** Each note comes back once, so many beats later, at this share of its strength, from the other side. */
  readonly echo?: readonly [beats: number, share: number];
  /** For a kick: what is left, at each hit, of the tracks that yield. */
  readonly push?: number;
  readonly yields?: boolean;
  /** Octaves added to the written parts, for a track that plays the melody of the others. */
  readonly octave?: number;
  /** Accompaniment that follows the chords, repeated for the whole section. */
  readonly pattern?: string;
  /** Lowest pitch of the pattern. */
  readonly low?: string;
  /** Rhythm of a drum, repeated for the whole section. Each bar is cut in as many equal parts as it has signs. */
  readonly beat?: string;
  /** Takes the place of the pattern or of the beat in the last bar of a section. */
  readonly fill?: string;
}

export interface Section {
  readonly chords: string;
  /** Written parts, by name: `melody` and `answer` go to the tracks chosen by the step, any other name is a track. */
  readonly lines: Readonly<Record<string, string>>;
  /** Patterns and beats of this section only, by track, in the place of those of the track and of its fill. */
  readonly plays?: Readonly<Record<string, string>>;
}

/** One section of the form, with the tracks that play its written parts. */
export interface Step {
  readonly section: string;
  readonly melody?: string;
  readonly answer?: string;
  /** Tracks that stay silent. */
  readonly rest?: readonly string[];
  /** Added to the tension of the game. */
  readonly lift?: number;
}

/** The last lap, or the last seconds: a short step, once in a round, then the form goes on higher. */
export interface Rise {
  /** Tension that calls it, at the next bar. */
  readonly from: number;
  readonly step: Step;
  /** Semitones added from this step to the end of the round. */
  readonly up: number;
  /** Place in the form of the section that follows. */
  readonly then: number;
}

export const FIGURES = ['won', 'lost', 'done'] as const;
export type Figure = (typeof FIGURES)[number];

export interface Piece {
  readonly id: string;
  readonly title: string;
  /** Beats per minute without any tension. */
  readonly tempo: number;
  /** Share of the tempo added at full tension. */
  readonly rush?: number;
  /** Beats per bar. */
  readonly beats: number;
  /** Place of the second eighth note in the beat: 0.5 is straight, 0.66 a triplet. */
  readonly swing?: number;
  /** The swing moves the second sixteenth of each half beat, not the second eighth of the beat. */
  readonly tight?: boolean;
  readonly key: string;
  readonly mode: Mode;
  /** Brings every piece to the same loudness. */
  readonly gain: number;
  readonly tracks: Readonly<Record<string, Track>>;
  readonly sections: Readonly<Record<string, Section>>;
  /** Played once, when the round opens. */
  readonly opening: Step;
  /** Then played again and again. */
  readonly form: readonly Step[];
  /** Semitones added each time through the form. */
  readonly turns: readonly number[];
  readonly rise?: Rise;
  /** Short ends, where only the written tracks play, and those named in `plays`. They end on the first chord of the key. */
  readonly figures: Readonly<Record<Figure, Section>>;
}

export interface Note {
  readonly track: string;
  /** From the start of the section, in beats. */
  readonly start: number;
  /** In beats. */
  readonly length: number;
  /** Null for a drum. */
  readonly pitch: number | null;
  /** From 0 to 1. */
  readonly velocity: number;
}

const LENGTHS: Readonly<Record<string, number>> = { w: 4, h: 2, q: 1, e: 0.5, t: 1 / 3, s: 0.25 };
const TOKEN = /\s*(\[[^\]]+\]|[A-G][#b]?\d|\d+|[a-d]|r)(!?)(?:([whqets])(\.?))?(?=\s|$)/y;
const TOLERANCE = 1e-6;

interface Token {
  readonly start: number;
  readonly length: number;
  /** Empty for a rest. */
  readonly names: readonly string[];
  readonly accent: boolean;
}

/** Splits a text in bars, and each bar in notes. Every bar must be exactly full. */
export function parseLine(text: string, beats: number): Token[][] {
  let length = 0;
  return text.split('|').map((bar, index) => {
    const place = `bar ${index + 1} of "${text}"`;
    const source = bar.trim();
    const tokens: Token[] = [];
    let start = 0;
    for (TOKEN.lastIndex = 0; TOKEN.lastIndex < source.length;) {
      const from = TOKEN.lastIndex;
      const match = TOKEN.exec(source);
      if (!match) throw new Error(`Cannot read "${source.slice(from)}", ${place}`);
      const [, what, accent, letter, dot] = match;
      if (letter) length = LENGTHS[letter] * (dot ? 1.5 : 1);
      if (!length) throw new Error(`No length yet, ${place}`);
      const names = what === 'r' ? [] : what.startsWith('[') ? what.slice(1, -1).trim().split(/\s+/) : [what];
      tokens.push({ start, length, names, accent: accent === '!' });
      start += length;
    }
    if (Math.abs(start - beats) > TOLERANCE) throw new Error(`${start} beats instead of ${beats}, ${place}`);
    return tokens;
  });
}

interface PlacedChord {
  readonly start: number;
  readonly end: number;
  readonly chord: Chord;
}

/** The chords of a section, in beats. Those of one bar share it equally. */
export function parseChords(text: string, beats: number): PlacedChord[] {
  return text.split('|').flatMap((bar, index) => {
    const names = bar.trim().split(/\s+/);
    const share = beats / names.length;
    return names.map((name, i) => ({ start: index * beats + i * share, end: index * beats + (i + 1) * share, chord: parseChord(name) }));
  });
}

export const barsOf = (section: Section) => section.chords.split('|').length;

/** Place of each degree in the tones of a chord, and octaves to add. */
const DEGREES: Readonly<Record<string, readonly [tone: number, octave: number]>> = {
  1: [0, 0], 3: [1, 0], 5: [2, 0], 7: [3, 0], 8: [0, 1], 10: [1, 1], 12: [2, 1],
};
/** Two degrees that are in no chord, in semitones over the root: for a bass that walks. */
const PASSING: Readonly<Record<string, number>> = { 4: 5, 6: 9 };

/**
 * A degree counts from the root, placed just above `low`. A letter counts from `low`: `a` is the lowest tone of the chord above it,
 * whichever it is, so that the voices hardly move from one chord to the next.
 */
export function chordPitch(chord: Chord, name: string, low: number): number {
  const degree = DEGREES[name];
  if (degree) {
    const [index, octave] = degree;
    // A chord of three tones has its octave in the place of the seventh.
    return placeAbove(low, chord.root) + (chord.tones[index] ?? 12) + 12 * octave;
  }
  if (PASSING[name]) return placeAbove(low, chord.root) + PASSING[name];
  const index = 'abcd'.indexOf(name);
  if (name.length !== 1 || index < 0) throw new Error(`Unknown tone of a chord: ${name}`);
  const voices = chord.tones.map((tone) => placeAbove(low, chord.root + tone)).sort((a, b) => a - b);
  return voices[index % voices.length] + 12 * Math.floor(index / voices.length);
}

const HITS: Readonly<Record<string, number>> = { X: 1, x: 0.75, o: 0.4 };

/** The first beat of a bar is a little stronger, what falls between the beats a little softer. */
function weight(start: number, beats: number, accent: boolean): number {
  if (accent) return 1;
  const inBar = start % beats;
  if (inBar < TOLERANCE) return 0.9;
  return Math.abs(inBar - Math.round(inBar)) < TOLERANCE ? 0.8 : 0.72;
}

/** Moves what falls between two beats. */
function swung(beat: number, swing: number): number {
  const whole = Math.floor(beat + TOLERANCE);
  const part = Math.max(0, beat - whole);
  return whole + (part <= 0.5 ? part * 2 * swing : swing + (part - 0.5) * 2 * (1 - swing));
}

/** The same, for the sixteenths of each half beat. */
const swungBy = ({ swing = 0.5, tight }: Piece) => (beat: number) => (tight ? swung(beat * 2, swing) / 2 : swung(beat, swing));

const isPlayed = (name: string, step: Step) => name !== 'melody' && name !== 'answer' ? name : step[name];

function readSection(piece: Piece, section: Section, step: Step, accompanied: boolean): Note[] {
  const { beats, tracks } = piece;
  const bars = barsOf(section);
  const chords = parseChords(section.chords, beats);
  const chordAt = (beat: number) => chords.find(({ end }) => beat < end - TOLERANCE) ?? chords[chords.length - 1];
  const notes: Note[] = [];

  for (const [part, text] of Object.entries(section.lines)) {
    const track = isPlayed(part, step);
    if (track === undefined) continue;
    if (!tracks[track]) throw new Error(`Unknown track: ${track}`);
    const up = 12 * (tracks[track].octave ?? 0);
    const written = parseLine(text, beats);
    if (written.length !== bars) throw new Error(`${written.length} bars instead of ${bars}: "${text}"`);
    written.forEach((bar, index) => {
      for (const { start, length, names, accent } of bar) {
        const at = index * beats + start;
        for (const name of names) notes.push({ track, start: at, length, pitch: parsePitch(name) + up, velocity: weight(at, beats, accent) });
      }
    });
  }

  for (const [track, { low, instrument, ...own }] of Object.entries(tracks)) {
    // A written part takes the place of the pattern.
    if (step.rest?.includes(track) || section.lines[track] !== undefined) continue;
    const here = section.plays?.[track];
    if (!accompanied && here === undefined) continue;
    const fill = here === undefined ? own.fill : undefined;
    const beat = own.beat === undefined ? undefined : here ?? own.beat;
    const pattern = own.pattern === undefined ? undefined : here ?? own.pattern;
    const barOf = <T>(all: readonly T[], last: readonly T[] | null, index: number) => (last && index === bars - 1 ? last[0] : all[index % all.length]);
    if (beat !== undefined) {
      const lines = beat.split('|');
      const last = fill === undefined ? null : [fill];
      for (let index = 0; index < bars; index++) {
        const signs = [...barOf(lines, last, index).trim()];
        signs.forEach((sign, i) => {
          if (sign === '.') return;
          if (!HITS[sign]) throw new Error(`Unknown hit: ${sign}`);
          notes.push({ track, start: (index + i / signs.length) * beats, length: beats / signs.length, pitch: null, velocity: HITS[sign] });
        });
      }
    } else if (pattern !== undefined) {
      const lines = parseLine(pattern, beats);
      const last = fill === undefined ? null : parseLine(fill, beats);
      const floor = parsePitch(low ?? 'C3');
      for (let index = 0; index < bars; index++) {
        for (const { start, length, names, accent } of barOf(lines, last, index)) {
          const end = index * beats + start + length;
          // A note never goes on over the next chord. Only a held sound is played again there.
          for (let at = index * beats + start; at < end - TOLERANCE;) {
            const { chord, end: change } = chordAt(at);
            const stop = Math.min(end, change);
            for (const name of names) {
              notes.push({ track, start: at, length: stop - at, pitch: chordPitch(chord, name, floor), velocity: weight(at, beats, accent) });
            }
            if (instrument !== 'pad') break;
            at = stop;
          }
        }
      }
    }
  }
  return notes;
}

function finishNotes(piece: Piece, notes: Note[], transpose: number): Note[] {
  const move = swungBy(piece);
  return notes
    .map((note) => {
      const start = move(note.start);
      return { ...note, start, length: move(note.start + note.length) - start, pitch: note.pitch === null ? null : note.pitch + transpose };
    })
    .sort((a, b) => a.start - b.start);
}

/** Every note of one step of the form, in order. The tension then chooses among the tracks. */
export function arrange(piece: Piece, step: Step, transpose = 0): Note[] {
  const section = piece.sections[step.section];
  if (!section) throw new Error(`Unknown section: ${step.section}`);
  return finishNotes(piece, readSection(piece, section, step, true), transpose);
}

export function arrangeFigure(piece: Piece, figure: Figure, transpose = 0): Note[] {
  return finishNotes(piece, readSection(piece, piece.figures[figure], { section: figure }, false), transpose);
}

/** The key of the effects, whose notes are those of a major scale: for a minor music, the major key that shares its notes. */
export const tonicOf = (piece: Piece) => parseClass(piece.key) + (MODES[piece.mode][2] === 3 ? 3 : 0);
