/** Plays music and effects that it is given: pieces, one at a time, and short sounds over them. */
import { createMixer, CUT, type Held, PAUSE } from './mixer.js';
import { type Beat, createPlayer, notesOf, type Player, type Pulse } from './player.js';
import { createSamples, type Effect, inSlices } from './samples.js';
import { type Figure, tonicOf, type Piece } from './score.js';

export type { Effect } from './samples.js';
export type { Beat, Pulse } from './player.js';
export type { Figure, Piece } from './score.js';

/** The effects of the end of a round without any music: `win`, and `end` for the others. */
export type Ending = 'win' | 'end';

/** What an engine can play. The effects are made in the order of their table. */
export interface Sounds<Name extends string, Id extends string, Long extends string = never> {
  readonly effects: Readonly<Record<Name | Ending, Effect>>;
  /** Those that last: samples that go round, without beginning or end. They are made when a game first asks for one. */
  readonly held?: Readonly<Record<Long, Effect>>;
  /** Gives a piece when a round opens it: at hand, or in a file of its own that is still to be loaded. */
  readonly pieces: (id: Id) => Piece | Promise<Piece>;
}

/** `Name` is one of its effects, `Id` one of its pieces, `Long` one of the sounds that last. */
export interface Engine<Name extends string = string, Id extends string = string, Long extends string = string> {
  /** Prepares the music of a piece, from its beginning. It is heard once `play` is called. A piece that cannot be loaded leaves the round without music, with a warning. */
  open(piece: Id): void;
  /** From 0 to 1: how lively the music is. */
  setTension(tension: number): void;
  /** The clock that the music follows, now and in the next pieces. Null: none. */
  setPulse(pulse: Pulse | null): void;
  /** The beat of the music that is heard now, or null. */
  readonly beat: Beat | null;
  play(): void;
  /** A short fade, or a cut when the page itself is leaving, then silence. No timer is left running, and the music keeps its place for the next `play`. */
  pause(cut?: boolean): void;
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  end(figure: Figure): void;
  /** Leaves the music with a short fade. */
  close(): void;
  /**
   * `after`: seconds to wait, for a sound that must fall together with what is seen. In the first moments of the engine, an effect that is not
   * made yet is left out: rounds call this inside a frame, which must not wait for its making.
   * `note`: how many steps higher, on a scale of five notes that agrees with any music; from 0 to 10, two octaves.
   * `force`: how hard a thing is hit, from 0, a touch, to 1, its whole level, as without it. A light one tires the ear less, and lowers the music less.
   */
  effect(name: Name | Ending, after?: number, note?: number, force?: number): void;
  /** How loud a sound that lasts is now, from 0 to 1, and its pitch, 1 as made. To say again and again: without news it dies away. The first calls are left out, while it is made. */
  hold(name: Long, level: number, rate?: number): void;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /**
   * Routes a node from this context through the effects volume, compressor and ceiling.
   * The caller owns the node and silences it: `pause`, `open`, `end` and `close` leave its route in place.
   * The route lasts until the returned function is called, the source fires `ended`, or the context closes.
   * Another call with the same node connects it again if its owner disconnected it, and returns the same function.
   * Connect a one-shot source before its `start`, not to miss its `ended`. Detach a shared output when retiring it: it never fires one.
   */
  connectEffect(source: AudioNode): () => void;
  /** Engine sounds that play or wait to play. External nodes are counted by their owner. */
  readonly voices: number;
}

/** Seconds between two identical effects: closer ones would add up to a loud one. */
const APART = 0.05;
/** Seconds between two orders to a sound that lasts: the ear hears no steps. */
const NEWS = 0.04;
/** An effect that comes back again and again gets softer, down to this part of its level, and is itself again after some seconds. */
const TIRED = 0.35;
const REST = 1.2;
/** What the lightest touch leaves of the level of an effect: 18 decibels under a full hit. */
const TOUCH = 0.125;
/** The highest rate of a sound that lasts: two octaves up. */
const FASTEST = 4;
/** Semitones of the notes that a game asks for. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function createEngine<Name extends string, Id extends string, Long extends string = never>(context: BaseAudioContext, { effects, held, pieces }: Sounds<Name, Id, Long>): Engine<Name, Id, Long> {
  const mixer = createMixer(context);
  const samples = createSamples<Name | Ending | Long>(context, { ...effects, ...held! });
  const holding = new Map<Long, { voice: Held; at: number; silent: boolean }>();
  let asked = false; // for the sounds that last
  const latest = new Map<string, { at: number; heat: number; count: number; hard: number }>();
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
  const letGo = () => {
    for (const { voice } of holding.values()) voice.leave();
    holding.clear();
  };
  const leave = () => {
    letGo();
    opening = null;
    player?.close();
    player = null;
  };
  const effect = (name: Name | Ending, after = 0, note?: number, force = 1) => {
    const buffer = samples.effect(name);
    if (!buffer) return;
    const at = context.currentTime + after;
    const hard = Number.isFinite(force) ? Math.min(1, Math.max(0, force)) : 1;
    // Another note is news: a scale that goes up does not get softer.
    const step = note === undefined ? undefined : Math.min(SCALE.length - 1, Math.max(0, Math.round(note) || 0));
    const heard = `${name} ${step}`;
    const last = latest.get(heard) ?? { at: -Infinity, heat: 0, count: 0, hard: 0 };
    if (Math.abs(at - last.at) < APART && hard <= 2 * last.hard) return; // a hit more than twice as hard is heard even right after the other
    const heat = last.heat * Math.exp(-Math.max(0, at - last.at) / REST) + hard;
    latest.set(heard, { at, heat, count: last.count + 1, hard });
    const { level, tuned, steps = [0], duck }: Effect = effects[name];
    const key = tonic + (player?.transpose ?? 0);
    const shift = (tuned ? ((((key + 6) % 12) + 12) % 12) - 6 : 0) + (step === undefined ? steps[last.count % steps.length] : SCALE[step]);
    // One that is tired is no news: it lowers the music less and less.
    if (duck !== undefined) mixer.duck(at, 1 - ((1 - duck) * hard) / Math.max(1, heat));
    mixer.effects.play({ buffer, at, level: level * (TOUCH + (1 - TOUCH) * hard ** 1.5) * Math.max(TIRED, Math.max(1, heat) ** -0.5), rate: 2 ** (shift / 12) });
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
      const make = function* (piece: Piece, turns?: readonly number[]) {
        for (const [instrument, pitch] of notesOf(piece, turns)) yield samples.note(instrument, pitch);
      };
      tension = 0;
      void (async () => {
        const [piece] = await Promise.all([pieces(id), effectsMade]);
        if (!wanted()) return;
        samples.keep(new Set(Object.values(piece.tracks).map(({ instrument }) => instrument)));
        await inSlices(make(piece, [0]), wanted);
        if (!wanted()) return;
        tonic = tonicOf(piece);
        player = createPlayer(context, mixer, samples, piece);
        apply();
        await inSlices(make(piece), wanted);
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
    play() {
      going = true;
      apply();
    },
    pause(cut = false) {
      going = false;
      player?.rest();
      mixer.hush(cut ? CUT : PAUSE);
    },
    end(figure) {
      letGo();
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
    hold(name, level, rate = 1) {
      if (!held || !Object.hasOwn(held, name)) return; // a short effect would go round for ever
      if (!asked) {
        asked = true;
        void inSlices((function* () {
          for (const one of Object.keys(held) as Long[]) yield samples.makeEffect(one);
        })(), () => true);
      }
      const buffer = samples.effect(name);
      const now = context.currentTime;
      const silent = !(level > 0);
      let one = holding.get(name);
      if (!one || one.voice.over) {
        if (!buffer || silent) return;
        holding.set(name, (one = { voice: mixer.effects.hold(buffer), at: -Infinity, silent }));
      }
      // Silence is said once: then there is no more news, and the source ends.
      if (now - one.at < NEWS || (silent && one.silent)) return;
      Object.assign(one, { at: now, silent });
      one.voice.set(silent ? 0 : Math.min(1, level) * held[name].level, rate > 0 && rate < Infinity ? Math.min(FASTEST, rate) : 1);
    },
    setVolumes: mixer.setVolumes,
    connectEffect: mixer.connectEffect,
    get voices() {
      return mixer.voices;
    },
  };
}
