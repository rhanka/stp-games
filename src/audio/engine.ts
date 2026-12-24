/** Plays music and effects that it is given: worlds, one at a time, and short sounds over them. */
import { createMixer, CUT, PAUSE } from './mixer';
import { type Beat, createPlayer, notesOf, type Player, type Pulse } from './player';
import { createSamples, type Effect, inSlices } from './samples';
import { type Figure, tonicOf, type World } from './score';

export type { Effect } from './samples';
export type { Beat, Pulse } from './player';
export type { Figure, World } from './score';

/** The effects of the end of a round without any music: `win`, and `end` for the others. */
export type Ending = 'win' | 'end';

/** What an engine can play. The effects are made in the order of their table. */
export interface Sounds<Name extends string, Id extends string> {
  readonly effects: Readonly<Record<Name | Ending, Effect>>;
  /** Gives a world when a round opens it: at hand, or in a file of its own that is still to be loaded. */
  readonly worlds: (id: Id) => World | Promise<World>;
}

/** `Name` is one of its effects, `Id` one of its worlds. */
export interface Engine<Name extends string = string, Id extends string = string> {
  /** Prepares the music of a world, from its beginning. It is heard once `go` is called. A world that cannot be loaded leaves the round without music, with a warning. */
  open(world: Id): void;
  /** From 0 to 1: how lively the music is. */
  setTension(tension: number): void;
  /** The clock that the music follows, now and in the next worlds. Null: none. */
  setPulse(pulse: Pulse | null): void;
  /** The beat of the music that is heard now, or null. */
  readonly beat: Beat | null;
  go(): void;
  /** A short fade, or a cut when the page itself is leaving, then silence. No timer is left running, and the music keeps its place for the next `go`. */
  rest(cut?: boolean): void;
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  finish(figure: Figure): void;
  /** Leaves the music with a short fade. */
  close(): void;
  /**
   * `after`: seconds to wait, for a sound that must fall together with what is seen. In the first moments of the engine, an effect that is not
   * made yet is left out: rounds call this inside a frame, which must not wait for its making.
   */
  /** `note`: how many steps higher, on a scale of five notes that agrees with any music; from 0 to 10, two octaves. */
  effect(name: Name | Ending, after?: number, note?: number): void;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /** Sounds that play or wait to play. */
  readonly voices: number;
}

/** Seconds between two identical effects: closer ones would add up to a loud one. */
const APART = 0.05;
/** An effect that comes back again and again gets softer, down to this part of its level, and is itself again after some seconds. */
const TIRED = 0.35;
const REST = 1.2;
/** Semitones of the notes that a game asks for. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function createEngine<Name extends string, Id extends string>(context: BaseAudioContext, { effects, worlds }: Sounds<Name, Id>): Engine<Name, Id> {
  const mixer = createMixer(context);
  const samples = createSamples(context, effects);
  const latest = new Map<string, { at: number; heat: number; count: number }>();
  let player: Player | null = null;
  let opening: object | null = null; // the last call of `open`, while its sounds are being made
  let going = false;
  let tension = 0;
  let pulse: Pulse | null = null;
  let tonic = 0;

  const apply = () => {
    if (!player) return;
    player.tension = tension;
    player.pulse = pulse;
    if (going) player.go();
  };
  const leave = () => {
    opening = null;
    player?.close();
    player = null;
  };
  const effect = (name: Name | Ending, after = 0, note?: number) => {
    const buffer = samples.effect(name);
    if (!buffer) return;
    const at = context.currentTime + after;
    // Another note is news: a scale that goes up does not get softer.
    const step = note === undefined ? undefined : Math.min(SCALE.length - 1, Math.max(0, Math.round(note) || 0));
    const heard = `${name} ${step}`;
    const last = latest.get(heard) ?? { at: -Infinity, heat: 0, count: 0 };
    if (Math.abs(at - last.at) < APART) return;
    const heat = last.heat * Math.exp(-Math.max(0, at - last.at) / REST) + 1;
    latest.set(heard, { at, heat, count: last.count + 1 });
    const { level, tuned, steps = [0], duck }: Effect = effects[name];
    const key = tonic + (player?.transpose ?? 0);
    const shift = (tuned ? ((((key + 6) % 12) + 12) % 12) - 6 : 0) + (step === undefined ? steps[last.count % steps.length] : SCALE[step]);
    // One that is tired is no news: it lowers the music less and less.
    if (duck !== undefined) mixer.duck(at, 1 - (1 - duck) / heat);
    mixer.effects.play({ buffer, at, level: level * Math.max(TIRED, heat ** -0.5), rate: 2 ** (shift / 12) });
  };
  /** The effects come first, before any music: the player can touch at once, and two makings never share the time between two frames. */
  const effectsMade = inSlices((function* () {
    for (const name of Object.keys(effects) as (Name | Ending)[]) yield samples.makeEffect(name);
  })(), () => true);

  return {
    open(id) {
      leave();
      mixer.hush(0.4); // the last phrase of the round before
      const mine = (opening = {});
      const wanted = () => opening === mine;
      const make = function* (world: World, turns?: readonly number[]) {
        for (const [instrument, pitch] of notesOf(world, turns)) yield samples.note(instrument, pitch);
      };
      tension = 0;
      void (async () => {
        const [world] = await Promise.all([worlds(id), effectsMade]);
        if (!wanted()) return;
        samples.keep(new Set(Object.values(world.tracks).map(({ instrument }) => instrument)));
        await inSlices(make(world, [0]), wanted);
        if (!wanted()) return;
        tonic = tonicOf(world);
        player = createPlayer(context, mixer, samples, world);
        apply();
        await inSlices(make(world), wanted);
      })().catch((error: unknown) => {
        // The round goes on without its music. The next one tries again.
        console.warn('The music cannot be loaded.', error);
      });
    },
    setTension(next) {
      tension = Math.min(1, Math.max(0, next || 0));
      apply();
    },
    setPulse(next) {
      pulse = next;
      if (player) player.pulse = next;
    },
    get beat() {
      return player?.heard ?? null;
    },
    go() {
      going = true;
      apply();
    },
    rest(cut = false) {
      going = false;
      player?.rest();
      mixer.hush(cut ? CUT : PAUSE);
    },
    finish(figure) {
      if (player) {
        player.finish(figure);
        player = null;
        opening = null;
      } else {
        leave();
        effect(figure === 'won' ? 'win' : 'end');
      }
    },
    close: leave,
    effect,
    setVolumes: mixer.setVolumes,
    get voices() {
      return mixer.voices;
    },
  };
}
