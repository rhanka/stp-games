/** Plays a world: one beat at a time, a little ahead of the clock, so that every change of the game falls on a beat. */
import { INSTRUMENTS } from './instruments';
import type { Mixer, Take } from './mixer';
import type { Samples } from './samples';
import { arrange, arrangeFigure, barsOf, type Figure, type Note, type Step, type World } from './score';

/** Seconds written ahead of the clock. Longer than the slowest frame, short enough to answer the game. */
export const AHEAD = 0.25;
/** Milliseconds between two looks at the clock. */
export const TICK = 60;
/** Bars of murmur during a pause, before the music goes quiet. */
export const MURMUR_BARS = 8;
/** Loudness of the music during a pause. */
export const MURMUR_LEVEL = 0.4;

export interface Player {
  readonly world: World;
  /** From 0 to 1, taken at the next beat. */
  tension: number;
  /** A pause: only the quiet tracks go on, for a while. */
  murmur: boolean;
  /** Ends the music on the next beat with a short figure. */
  finish(figure: Figure): void;
  /** Fades out, without an end of its own. */
  close(): void;
  /** Stops writing. The mixer stops what is already written. */
  stop(): void;
  /** Semitones added to the written key now. */
  readonly transpose: number;
}

export function createPlayer(context: BaseAudioContext, mixer: Mixer, samples: Samples, world: World): Player {
  const take: Take = mixer.nextMusic();
  let step = -1; // the opening
  let turn = 0;
  let beat = 0; // next one to write, in the section
  let next = context.currentTime + 0.05;
  let current: Step = world.opening;
  let notes = arrange(world, current);
  let cursor = 0;
  let quiet = false; // what the last beat did
  let quietBeats = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const transpose = () => (step < 0 ? 0 : world.turns[turn % world.turns.length]);
  const seconds = () => 60 / (world.tempo * (1 + (world.rush ?? 0) * player.tension));

  const enter = () => {
    beat = 0;
    cursor = 0;
    step++;
    if (step === world.form.length) {
      step = 0;
      turn++;
    }
    current = world.form[step];
    notes = arrange(world, current, transpose());
  };

  const play = (to: Take, { track, start, length, pitch, velocity }: Note, from: number, at: number, pace: number) => {
    const { instrument, gain, pan } = world.tracks[track];
    const { release, held, range } = INSTRUMENTS[instrument];
    const { buffer, rate } = samples.note(instrument, pitch);
    to.play({
      buffer, rate, pan, release, held,
      at: at + (start - from) * pace,
      // Soft notes are a little softer still: the ear hears levels as ratios.
      level: world.gain * gain * velocity ** 1.4,
      length: range === null ? undefined : length * pace,
    });
  };

  const writeBeat = () => {
    if (beat >= barsOf(world.sections[current.section]) * world.beats) enter();
    if (player.murmur !== quiet) {
      quiet = player.murmur;
      quietBeats = 0;
      mixer.setScene(quiet ? MURMUR_LEVEL : 1, next);
    }
    const pace = seconds();
    const level = Math.min(1, player.tension + (current.lift ?? 0));
    for (; cursor < notes.length && notes[cursor].start < beat + 1 - 1e-6; cursor++) {
      const note = notes[cursor];
      const { from = 0, murmur } = world.tracks[note.track];
      if (quiet ? murmur : from <= level) play(take, note, beat, next, pace);
    }
    beat++;
    if (quiet) quietBeats++;
    next += pace;
  };

  const write = () => {
    const now = context.currentTime;
    if (quiet && player.murmur && quietBeats >= MURMUR_BARS * world.beats) {
      next = now + 0.05; // asleep until the end of the pause
      return;
    }
    // The page was busy for too long: go on from now, rather than play the late notes together.
    if (next < now) next = now + 0.02;
    while (next < now + AHEAD) writeBeat();
  };

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };

  const player: Player = {
    world,
    tension: 0,
    murmur: false,
    get transpose() {
      return transpose();
    },
    finish(figure: Figure) {
      if (timer === undefined) return;
      stop();
      const at = Math.max(next, context.currentTime + 0.02);
      const pace = 60 / world.tempo;
      const last = arrangeFigure(world, figure, transpose());
      take.fade(at, 0.06);
      mixer.setScene(1, at);
      const end = mixer.nextMusic();
      for (const note of last) play(end, note, 0, at, pace);
    },
    close() {
      if (timer === undefined) return;
      stop();
      take.fade(context.currentTime, 0.15);
    },
    stop,
  };
  mixer.setScene(1, context.currentTime);
  write();
  timer = setInterval(write, TICK);
  return player;
}

/** Every sound that a world needs, the first time through the form before the others. */
export function* notesOf(world: World, turns: readonly number[] = world.turns) {
  const instruments = Object.fromEntries(Object.entries(world.tracks).map(([name, track]) => [name, track.instrument]));
  for (const transpose of turns) {
    for (const step of transpose === 0 ? [world.opening, ...world.form] : world.form) {
      for (const { track, pitch } of arrange(world, step, transpose)) yield [instruments[track], pitch] as const;
    }
    for (const figure of ['won', 'lost', 'done'] as const) {
      for (const { track, pitch } of arrangeFigure(world, figure, transpose)) yield [instruments[track], pitch] as const;
    }
  }
}
