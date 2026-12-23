// What can be checked in a score without hearing it: time, range, key, and no harsh meeting of two long notes.
import { describe, expect, it } from 'vitest';
import { INSTRUMENTS } from '../instruments';
import { type Chord, chordClasses, MODES, parseClass, pitchClass } from '../notes';
import { arrange, arrangeFigure, barsOf, FIGURES, type Note, parseChords, type Section, type World } from '../score';
import { chooseWorld, WORLDS } from '.';

const scaleOf = (world: World) => MODES[world.mode].map((step) => pitchClass(step + parseClass(world.key)));
const chordOver = (world: World, section: Section, beat: number): Chord =>
  parseChords(section.chords, world.beats).find(({ end }) => beat < end - 1e-6)!.chord;
const steps = (world: World) => [world.opening, ...world.form];
const lastOf = (notes: readonly Note[]) => {
  const pitched = notes.filter(({ pitch }) => pitch !== null);
  const latest = Math.max(...pitched.map(({ start }) => start));
  return pitched.filter(({ start }) => start === latest).map(({ pitch }) => pitchClass(pitch!));
};

it('gives a world to every mood, even an unknown one', () => {
  expect(new Set(WORLDS.map(({ id }) => id)).size).toBe(WORLDS.length);
  for (const mood of ['dynamic', 'thoughtful', 'calm'] as const) expect(chooseWorld({ mood }).mood).toBe(mood);
  expect(chooseWorld({ mood: 'dynamic', world: 'fanfare' }).id).toBe('fanfare');
  expect(chooseWorld({ mood: 'dynamic', world: 'nowhere' }).mood).toBe('dynamic');
  expect(chooseWorld({ mood: 'odd' as never }).mood).toBe('calm');
});

describe.each(WORLDS.map((world) => [world.id, world] as const))('%s', (_, world) => {
  const scale = scaleOf(world);
  const sections = Object.entries(world.sections);

  it('fits every note in its section, in order', () => {
    for (const step of steps(world)) {
      const notes = arrange(world, step);
      const end = barsOf(world.sections[step.section]) * world.beats;
      expect(notes.length).toBeGreaterThan(0);
      let latest = 0;
      for (const { start, length, velocity } of notes) {
        expect(start).toBeGreaterThanOrEqual(latest);
        latest = start;
        expect(length).toBeGreaterThan(0);
        expect(start + length).toBeLessThanOrEqual(end + 1e-6);
        expect(velocity).toBeGreaterThan(0);
        expect(velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps every note in the range of its instrument, in every key', () => {
    for (const turn of world.turns) {
      const notes = [...steps(world).flatMap((step) => arrange(world, step, turn)), ...FIGURES.flatMap((figure) => arrangeFigure(world, figure, turn))];
      for (const { track, pitch } of notes) {
        const { range } = INSTRUMENTS[world.tracks[track].instrument];
        expect(pitch === null, track).toBe(range === null);
        if (pitch === null || range === null) continue;
        expect(pitch, track).toBeGreaterThanOrEqual(range[0]);
        expect(pitch, track).toBeLessThanOrEqual(range[1]);
      }
    }
  });

  it('stays in its key, and ends every section there', () => {
    const tonic = parseClass(world.key);
    const dominant = pitchClass(tonic + 7);
    for (const [name, section] of sections) {
      const chords = parseChords(section.chords, world.beats);
      const last = chords[chords.length - 1].chord;
      expect([tonic, dominant], `last chord of ${name}`).toContain(last.root);
      for (const { chord } of chords) for (const tone of chordClasses(chord)) expect(scale, chord.name).toContain(tone);
      for (const step of steps(world).filter((candidate) => candidate.section === name)) {
        const notes = arrange(world, step);
        for (const { pitch } of notes) if (pitch !== null) expect(scale).toContain(pitchClass(pitch));
        for (const tone of lastOf(notes)) expect(chordClasses(last), `end of ${name}`).toContain(tone);
      }
    }
  });

  it('ends its figures at home, soon enough to leave the player in peace', () => {
    for (const figure of FIGURES) {
      const section = world.figures[figure];
      const notes = arrangeFigure(world, figure);
      const home = chordOver(world, section, barsOf(section) * world.beats - 0.01);
      expect(home.root).toBe(parseClass(world.key));
      const final = notes.filter(({ start }) => start >= world.beats);
      expect(Math.min(...final.map(({ pitch }) => pitch!)) % 12).toBe(home.root);
      for (const { pitch } of notes) expect(scale).toContain(pitchClass(pitch!));
      expect((barsOf(section) * world.beats * 60) / world.tempo).toBeLessThan(8);
    }
  });

  it('has no long note a semitone over its chord, nor two voices a semitone apart on a beat', () => {
    for (const step of steps(world)) {
      const section = world.sections[step.section];
      const notes = arrange(world, step).filter(({ pitch }) => pitch !== null);
      const written = notes.filter(({ track }) => track === step.melody || track === step.answer || section.lines[track] !== undefined);
      for (const { start, length, pitch } of written) {
        const tones = chordClasses(chordOver(world, section, start));
        const harsh = !tones.includes(pitchClass(pitch!)) && tones.some((tone) => pitchClass(pitch! - tone) === 1);
        expect(harsh && length >= 1, `${step.section}: ${pitch} at beat ${start}`).toBe(false);
      }
      for (let beat = 0; beat < barsOf(section) * world.beats; beat++) {
        const heard = written.filter(({ start, length }) => start <= beat + 1e-6 && start + length > beat + 1e-6);
        for (const a of heard) for (const b of heard) expect(Math.abs(a.pitch! - b.pitch!), `${step.section} at beat ${beat}`).not.toBe(1);
      }
    }
  });

  it('plays for ten minutes without the same eight bars twice', () => {
    const seen = new Set<string>();
    let seconds = 0;
    for (let turn = 0; seconds < 600; turn++) {
      for (const step of world.form) {
        const bars = barsOf(world.sections[step.section]);
        seconds += (bars * world.beats * 60) / world.tempo;
        if (seconds > 600) break;
        const { lift = 0 } = step;
        const heard = arrange(world, step, world.turns[turn % world.turns.length]).filter(({ track }) => (world.tracks[track].from ?? 0) <= lift);
        const key = heard.map(({ track, start, pitch }) => `${track} ${start} ${pitch}`).join();
        expect(seen.has(key), `${step.section}, turn ${turn}`).toBe(false);
        seen.add(key);
      }
    }
  });

  it('keeps something to say during a pause, and more to say when the game gets tense', () => {
    const tracks = Object.values(world.tracks);
    expect(tracks.some(({ murmur }) => murmur)).toBe(true);
    expect(tracks.filter(({ from = 0 }) => from > 0).length).toBeGreaterThanOrEqual(3);
  });
});
