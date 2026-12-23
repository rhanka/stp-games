/** The music and the effects of the site. This module is loaded apart, once a round with some sound is there. */
import type { Outcome, SoundEffect } from '../core/contract';
import { EFFECTS, type EffectName } from './effects';
import { createMixer, CUT, PAUSE } from './mixer';
import { createPlayer, notesOf, type Player } from './player';
import { createSamples, inSlices } from './samples';
import { type Figure, tonicOf } from './score';
import { type WorldId, WORLDS } from './worlds';

export type { WorldId } from './worlds';

export interface Engine {
  /** Prepares the music of a world, from its beginning. It is heard once `go` is called. */
  open(world: WorldId): void;
  /** From 0 to 1: how lively the music is. */
  setTension(tension: number): void;
  go(): void;
  /** A short fade, or a cut when the page itself is leaving, then silence. No timer is left running, and the music keeps its place for the next `go`. */
  rest(cut?: boolean): void;
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  finish(result: Outcome['result']): void;
  /** Leaves the music with a short fade. */
  close(): void;
  /**
   * `after`: seconds to wait, for a sound that must fall together with what is seen. In the first moments of the engine, an effect that is not
   * made yet is left out: games call this inside a frame, which must not wait for its making.
   */
  effect(name: SoundEffect, after?: number): void;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /** Sounds that play or wait to play. */
  readonly voices: number;
}

const FIGURE_OF: Readonly<Record<Outcome['result'], Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };
/** Seconds between two identical effects: closer ones would add up to a loud one. */
const APART = 0.05;
/** An effect that comes back again and again gets softer, down to this part of its level, and is itself again after some seconds. */
const TIRED = 0.35;
const REST = 1.2;

export function createEngine(context: BaseAudioContext): Engine {
  const mixer = createMixer(context);
  const samples = createSamples(context);
  const latest = new Map<EffectName, { at: number; heat: number; count: number }>();
  let player: Player | null = null;
  let opening: object | null = null; // the last call of `open`, while its sounds are being made
  let going = false;
  let tension = 0;
  let tonic = 0;

  const apply = () => {
    if (!player) return;
    player.tension = tension;
    if (going) player.go();
  };
  const leave = () => {
    opening = null;
    player?.close();
    player = null;
  };
  const effect = (name: EffectName, after = 0) => {
    const buffer = samples.effect(name);
    if (!buffer) return;
    const at = context.currentTime + after;
    const last = latest.get(name) ?? { at: -Infinity, heat: 0, count: 0 };
    if (Math.abs(at - last.at) < APART) return;
    const heat = last.heat * Math.exp(-Math.max(0, at - last.at) / REST) + 1;
    latest.set(name, { at, heat, count: last.count + 1 });
    const { level, tuned, steps = [0] } = EFFECTS[name];
    const key = tonic + (player?.transpose ?? 0);
    const shift = (tuned ? ((((key + 6) % 12) + 12) % 12) - 6 : 0) + steps[last.count % steps.length];
    mixer.effects.play({ buffer, at, level: level * Math.max(TIRED, heat ** -0.5), rate: 2 ** (shift / 12) });
  };
  /** The effects come first, before any music: the player can touch at once, and two makings never share the time between two frames. */
  const effectsMade = inSlices((function* () {
    for (const name of Object.keys(EFFECTS) as EffectName[]) yield samples.makeEffect(name);
  })(), () => true);

  return {
    open(id) {
      leave();
      mixer.hush(0.4); // the last phrase of the round before
      const world = WORLDS[id];
      const mine = (opening = {});
      const wanted = () => opening === mine;
      const make = function* (turns: readonly number[]) {
        for (const [instrument, pitch] of notesOf(world, turns)) yield samples.note(instrument, pitch);
      };
      tonic = tonicOf(world);
      tension = 0;
      samples.keep(new Set(Object.values(world.tracks).map(({ instrument }) => instrument)));
      void effectsMade.then(() => inSlices(make([0]), wanted)).then(() => {
        if (!wanted()) return;
        player = createPlayer(context, mixer, samples, world);
        apply();
        void inSlices(make(world.turns.slice(1)), wanted);
      });
    },
    setTension(next) {
      tension = Math.min(1, Math.max(0, next || 0));
      apply();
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
    finish(result) {
      if (player) {
        player.finish(FIGURE_OF[result]);
        player = null;
        opening = null;
      } else {
        leave();
        effect(result === 'won' ? 'win' : 'end');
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
