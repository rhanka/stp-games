/** Plays a piece: one beat at a time, a little ahead of the clock, so that every change of the game falls on a beat. */
import { INSTRUMENTS } from './instruments.js';
import type { Mixer, Take } from './mixer.js';
import type { Samples } from './samples.js';
import { arrange, arrangeFigure, barsOf, type Figure, type Note, type Rise, type Step, type Piece } from './score.js';

/** Seconds written ahead of the clock. Longer than the slowest frame, short enough to answer the game. */
export const AHEAD = 0.25;
/** Milliseconds between two looks at the clock. */
export const TICK = 60;

/** A clock that the music follows. `now` is in beats, whole numbers on the beat, 0 on the first of a bar. It never goes back while the music goes. */
export interface Pulse {
  /** Beats per minute. */
  readonly tempo: number;
  now(): number;
}

/** What is heard now. `place` is in beats from the start of the bar: 0 on its first beat, 1.5 between the second and the third. It waits at the next
 * whole number while a beat is late: at `beats` when that is the first of a bar. */
export interface Beat {
  readonly tempo: number;
  /** Beats per bar. */
  readonly beats: number;
  readonly place: number;
}

/** Share of a gap with the clock that one beat takes back, and the most that a beat can be longer or shorter for it: too little to be heard. */
const PULL = 0.2;
const BEND = 0.03;
/** A larger gap, in beats, comes from a page that was stuck: the music jumps with the game, once. */
const SLIP = 0.15;

export interface Player {
  readonly piece: Piece;
  /** From 0 to 1, taken at the next beat. */
  tension: number;
  /** The clock to follow, with its tempo. Null: the tempo of the piece. A clock that is behind the one before it, as in a game made again during its round, is met at the next beat. */
  pulse: Pulse | null;
  /** Null before the first beat is heard, at rest and once the music has ended. The same object at each call: a game asks for it at each picture. */
  readonly heard: Beat | null;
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
export function createPlayer(context: BaseAudioContext, mixer: Mixer, samples: Samples, piece: Piece): Player {
  let take: Take | null = null; // none at rest
  let step = -1; // the opening
  let turn = 0;
  let beat = 0; // next one to write, in the section
  let next = 0;
  let current: Step = piece.opening;
  let notes = arrange(piece, current);
  let cursor = 0;
  let over = false;
  let risen = 0; // semitones, once the last lap has begun
  let written: { at: number; place: number; pace: number }[] = []; // the last beats
  let timer: ReturnType<typeof setInterval> | undefined;
  let pulse: Pulse | null = null;
  const sounding = { tempo: piece.tempo, beats: piece.beats, place: 0 };

  const transpose = () => (step < 0 && !risen ? 0 : piece.turns[turn % piece.turns.length] + risen);
  /** What the clock of the game says, or null when it says nothing that a music can follow: that must not cost the round its music. */
  const lead = () => {
    if (!pulse) return null;
    const { tempo } = pulse;
    const now = pulse.now();
    return Number.isFinite(now) && tempo >= piece.tempo / 2 && tempo <= piece.tempo * 2 ? { tempo, now } : null;
  };
  const seconds = () => 60 / (lead()?.tempo ?? piece.tempo * (1 + (piece.rush ?? 0) * player.tension));
  /** Seconds from the time of the context to the ear, as the device tells them. */
  const delay = () => (context as Partial<AudioContext>).outputLatency || (context as Partial<AudioContext>).baseLatency || 0;
  const inBar = (at: number) => ((at % piece.beats) + piece.beats) % piece.beats;
  /** Where the clock of the game will be when a sound written for this time is heard. */
  const clockAt = ({ tempo, now }: { tempo: number; now: number }, at: number) => now + ((at + delay() - context.currentTime) * tempo) / 60;

  const start = (next: Step) => {
    beat = 0;
    cursor = 0;
    current = next;
    notes = arrange(piece, current, transpose());
  };
  const enter = () => {
    step++;
    if (step === piece.form.length) {
      step = 0;
      turn++;
    }
    start(piece.form[step]);
  };
  const climb = ({ up, then, step: way }: Rise) => {
    risen = up;
    step = then - 1;
    start(way);
  };

  const play = (to: Take, { track, start, length, pitch, velocity }: Note, from: number, at: number, pace: number) => {
    const { instrument, gain, pan = 0, echo, push, yields } = piece.tracks[track];
    const { release, held, range } = INSTRUMENTS[instrument];
    const { buffer, rate } = samples.note(instrument, pitch);
    const voice = {
      buffer, rate, pan, release, held, yields,
      at: at + (start - from) * pace,
      // Soft notes are a little softer still: the ear hears levels as ratios.
      level: piece.gain * gain * velocity ** 1.4,
      length: range === null ? undefined : length * pace,
    };
    to.play(voice);
    if (echo) to.play({ ...voice, at: voice.at + echo[0] * pace, level: voice.level * echo[1], pan: -pan });
    if (push !== undefined) to.push(voice.at, push);
  };

  const writeBeat = () => {
    if (piece.rise && !risen && step >= 0 && beat % piece.beats === 0 && player.tension >= piece.rise.from) climb(piece.rise);
    else if (beat >= barsOf(piece.sections[current.section]) * piece.beats) enter();
    let pace = seconds();
    const led = lead();
    if (led) {
      const place = clockAt(led, next);
      const late = place - Math.round(place);
      // The game has lost whole beats: the next bar starts where the one of the game is.
      if (beat % piece.beats === 0) meet(Math.round(place));
      if (Math.abs(late) > SLIP) next = Math.max(context.currentTime + 0.02, next - late * pace);
      else pace *= 1 - Math.min(BEND, Math.max(-BEND, late * PULL));
    }
    written = [...written.slice(-7), { at: next, place: beat % piece.beats, pace }];
    const high = player.tension >= 1;
    const level = Math.min(1, player.tension + (current.lift ?? 0));
    for (; cursor < notes.length && notes[cursor].start < beat + 1 - 1e-6; cursor++) {
      const note = notes[cursor];
      const { from = 0, aloft = high } = piece.tracks[note.track];
      if (from <= level && aloft === high) play(take!, note, beat, next, pace);
    }
    beat++;
    next += pace;
  };

  /** The next beat falls at this time, or with the next beat of the clock, at the same place in the bar. */
  const begin = (at: number) => {
    next = at;
    const led = lead();
    if (!led) return;
    const place = clockAt(led, at);
    const first = Math.ceil(place - 1e-6);
    next += ((first - place) * 60) / led.tempo;
    meet(first);
  };

  const write = () => {
    const now = context.currentTime;
    // The page was busy for too long: go on from now, rather than play the late notes together.
    if (next < now) begin(now + 0.02);
    while (next < now + AHEAD) writeBeat();
  };

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    take = null;
    written = [];
  };
  const seek = (to: number) => {
    beat = to;
    cursor = notes.findIndex(({ start }) => start >= beat - 1e-6);
    if (cursor < 0) cursor = notes.length;
  };
  /** Goes on to the next beat that has the same place in its bar as this one of the game: what has been heard is not played again. */
  const meet = (place: number) => {
    let to = beat + inBar(place - beat);
    const length = barsOf(piece.sections[current.section]) * piece.beats;
    if (to >= length) {
      enter();
      to -= length;
    }
    seek(to);
  };
  /** Goes back from the last beat written to the one that is heard, then to the start of its bar. */
  const rewind = () => {
    const heard = Math.max(0, beat - Math.ceil((next - context.currentTime) / seconds()));
    seek(heard - (heard % piece.beats));
  };

  const player: Player = {
    piece,
    tension: 0,
    get pulse() {
      return pulse;
    },
    set pulse(clock) {
      const before = lead();
      pulse = clock;
      const led = lead();
      if (take && before && led && led.now < before.now) begin(next);
    },
    get heard() {
      const now = context.currentTime - delay();
      let i = written.length - 1;
      while (i >= 0 && written[i].at > now) i--;
      if (i < 0) return null;
      const { at, place, pace } = written[i];
      sounding.tempo = 60 / pace;
      sounding.place = place + Math.min(1, (now - at) / pace);
      return sounding;
    },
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
      begin(context.currentTime + 0.05);
      write();
      timer = setInterval(write, TICK);
    },
    finish(figure: Figure) {
      if (over) return;
      over = true;
      const at = Math.max(next, context.currentTime + 0.02);
      const pace = 60 / (lead()?.tempo ?? piece.tempo);
      const last = arrangeFigure(piece, figure, transpose());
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
export const turnsOf = ({ turns, rise }: Piece) => (rise ? [...turns, ...turns.map((turn) => turn + rise.up)] : turns);

/** Every sound that a piece needs, the first time through the form before the others. */
export function* notesOf(piece: Piece, turns: readonly number[] = turnsOf(piece)) {
  const instruments = Object.fromEntries(Object.entries(piece.tracks).map(([name, track]) => [name, track.instrument]));
  const { opening, form, rise } = piece;
  const steps = rise ? [...form, rise.step] : form;
  for (const transpose of turns) {
    for (const step of transpose === 0 ? [opening, ...steps] : steps) {
      for (const { track, pitch } of arrange(piece, step, transpose)) yield [instruments[track], pitch] as const;
    }
    for (const figure of ['won', 'lost', 'done'] as const) {
      for (const { track, pitch } of arrangeFigure(piece, figure, transpose)) yield [instruments[track], pitch] as const;
    }
  }
}
