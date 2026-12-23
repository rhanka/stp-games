/** Plays a world: one beat at a time, a little ahead of the clock, so that every change of the game falls on a beat. */
import { INSTRUMENTS } from './instruments';
import type { Mixer, Take } from './mixer';
import type { Samples } from './samples';
import { arrange, arrangeFigure, barsOf, type Figure, type Note, type Rise, type Step, type World } from './score';

/** Seconds written ahead of the clock. Longer than the slowest frame, short enough to answer the game. */
export const AHEAD = 0.25;
/** Milliseconds between two looks at the clock. */
export const TICK = 60;

export interface Player {
  readonly world: World;
  /** From 0 to 1, taken at the next beat. */
  tension: number;
  /** Stops writing: no timer runs any more. The mixer stops what is already written. */
  rest(): void;
  /** Goes on after a rest, from the start of the bar that was heard. */
  go(): void;
  /** Ends the music on the next beat with a short figure. */
  finish(figure: Figure): void;
  /** Fades out, without an end of its own. */
  close(): void;
  /** Semitones added to the written key now. */
  readonly transpose: number;
}

/** Does nothing before `go`. */
export function createPlayer(context: BaseAudioContext, mixer: Mixer, samples: Samples, world: World): Player {
  let take: Take | null = null; // none at rest
  let step = -1; // the opening
  let turn = 0;
  let beat = 0; // next one to write, in the section
  let next = 0;
  let current: Step = world.opening;
  let notes = arrange(world, current);
  let cursor = 0;
  let over = false;
  let risen = 0; // semitones, once the last lap has begun
  let timer: ReturnType<typeof setInterval> | undefined;

  const transpose = () => (step < 0 && !risen ? 0 : world.turns[turn % world.turns.length] + risen);
  const seconds = () => 60 / (world.tempo * (1 + (world.rush ?? 0) * player.tension));

  const start = (next: Step) => {
    beat = 0;
    cursor = 0;
    current = next;
    notes = arrange(world, current, transpose());
  };
  const enter = () => {
    step++;
    if (step === world.form.length) {
      step = 0;
      turn++;
    }
    start(world.form[step]);
  };
  const climb = ({ up, then, step: way }: Rise) => {
    risen = up;
    step = then - 1;
    start(way);
  };

  const play = (to: Take, { track, start, length, pitch, velocity }: Note, from: number, at: number, pace: number) => {
    const { instrument, gain, pan = 0, echo, push, yields } = world.tracks[track];
    const { release, held, range } = INSTRUMENTS[instrument];
    const { buffer, rate } = samples.note(instrument, pitch);
    const voice = {
      buffer, rate, pan, release, held, yields,
      at: at + (start - from) * pace,
      // Soft notes are a little softer still: the ear hears levels as ratios.
      level: world.gain * gain * velocity ** 1.4,
      length: range === null ? undefined : length * pace,
    };
    to.play(voice);
    if (echo) to.play({ ...voice, at: voice.at + echo[0] * pace, level: voice.level * echo[1], pan: -pan });
    if (push !== undefined) to.push(voice.at, push);
  };

  const writeBeat = () => {
    if (world.rise && !risen && step >= 0 && beat % world.beats === 0 && player.tension >= world.rise.from) climb(world.rise);
    else if (beat >= barsOf(world.sections[current.section]) * world.beats) enter();
    const pace = seconds();
    const high = player.tension >= 1;
    const level = Math.min(1, player.tension + (current.lift ?? 0));
    for (; cursor < notes.length && notes[cursor].start < beat + 1 - 1e-6; cursor++) {
      const note = notes[cursor];
      const { from = 0, aloft = high } = world.tracks[note.track];
      if (from <= level && aloft === high) play(take!, note, beat, next, pace);
    }
    beat++;
    next += pace;
  };

  const write = () => {
    const now = context.currentTime;
    // The page was busy for too long: go on from now, rather than play the late notes together.
    if (next < now) next = now + 0.02;
    while (next < now + AHEAD) writeBeat();
  };

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    take = null;
  };
  /** Goes back from the last beat written to the one that is heard, then to the start of its bar. */
  const rewind = () => {
    const heard = Math.max(0, beat - Math.ceil((next - context.currentTime) / seconds()));
    beat = heard - (heard % world.beats);
    cursor = notes.findIndex(({ start }) => start >= beat - 1e-6);
    if (cursor < 0) cursor = notes.length;
  };

  const player: Player = {
    world,
    tension: 0,
    get transpose() {
      return transpose();
    },
    rest() {
      if (!take) return;
      rewind();
      stop();
    },
    go() {
      if (take || over) return;
      take = mixer.nextMusic();
      next = context.currentTime + 0.05;
      write();
      timer = setInterval(write, TICK);
    },
    finish(figure: Figure) {
      if (over) return;
      over = true;
      const at = Math.max(next, context.currentTime + 0.02);
      const pace = 60 / world.tempo;
      const last = arrangeFigure(world, figure, transpose());
      take?.fade(at, 0.4);
      stop();
      const end = mixer.nextMusic();
      for (const note of last) play(end, note, 0, at, pace);
    },
    close() {
      over = true;
      take?.fade(context.currentTime, 0.9);
      stop();
    },
  };
  return player;
}

/** Every key that a round can reach, those of the last lap at the end. */
export const turnsOf = ({ turns, rise }: World) => (rise ? [...turns, ...turns.map((turn) => turn + rise.up)] : turns);

/** Every sound that a world needs, the first time through the form before the others. */
export function* notesOf(world: World, turns: readonly number[] = turnsOf(world)) {
  const instruments = Object.fromEntries(Object.entries(world.tracks).map(([name, track]) => [name, track.instrument]));
  const { opening, form, rise } = world;
  const steps = rise ? [...form, rise.step] : form;
  for (const transpose of turns) {
    for (const step of transpose === 0 ? [opening, ...steps] : steps) {
      for (const { track, pitch } of arrange(world, step, transpose)) yield [instruments[track], pitch] as const;
    }
    for (const figure of ['won', 'lost', 'done'] as const) {
      for (const { track, pitch } of arrangeFigure(world, figure, transpose)) yield [instruments[track], pitch] as const;
    }
  }
}
