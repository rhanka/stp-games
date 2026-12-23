/** The music and the effects of the site. This module is loaded apart, once a sound is needed. */
import type { GameMusic, Outcome, SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
import { createMixer } from './mixer';
import { createPlayer, notesOf, type Player } from './player';
import { createSamples } from './samples';
import { type Figure, tonicOf } from './score';
import { chooseWorld } from './worlds';

export interface Scene {
  /** From 0 to 1. */
  readonly tension: number;
  readonly paused: boolean;
}

export interface Engine {
  /** Starts the music of a game from its beginning. */
  open(music: GameMusic): void;
  setScene(scene: Scene): void;
  /** Ends the music with a short figure. Without any music, a win still has its effect. */
  finish(result: Outcome['result']): void;
  /** Leaves the music with a short fade. */
  close(): void;
  effect(name: SoundEffect): void;
  /** From 0 to 1 each. */
  setVolumes(music: number, effects: number): void;
  /** Stops every sound now. */
  silence(): void;
  /** Sounds that play or wait to play. */
  readonly voices: number;
}

const FIGURE_OF: Readonly<Record<Outcome['result'], Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };
/** Seconds between two identical effects: closer ones would add up to a loud one. */
const APART = 0.05;

export function createEngine(context: BaseAudioContext): Engine {
  const mixer = createMixer(context);
  const samples = createSamples(context);
  const latest = new Map<SoundEffect, number>();
  let player: Player | null = null;
  let scene: Scene = { tension: 0, paused: false };
  let opening: object | null = null; // the last call of `open`, while its sounds are being made
  let tonic = 0;

  const apply = () => {
    if (!player) return;
    player.tension = Math.min(1, Math.max(0, scene.tension || 0));
    player.murmur = scene.paused;
  };
  const leave = () => {
    opening = null;
    player?.close();
    player = null;
  };

  const engine: Engine = {
    open(music) {
      leave();
      const world = chooseWorld(music);
      const mine = (opening = {});
      const wanted = () => opening === mine;
      tonic = tonicOf(world);
      samples.keep(new Set(Object.values(world.tracks).map(({ instrument }) => instrument)));
      void samples.prepare(notesOf(world, [0]), wanted).then(() => {
        if (!wanted()) return;
        player = createPlayer(context, mixer, samples, world);
        apply();
        void samples.prepare(notesOf(world, world.turns.slice(1)), wanted);
      });
    },
    setScene(next) {
      scene = next;
      apply();
    },
    finish(result) {
      if (player) {
        player.finish(FIGURE_OF[result]);
        player = null;
        opening = null;
      } else {
        leave();
        if (result === 'won') engine.effect('win');
      }
    },
    close: leave,
    effect(name) {
      const now = context.currentTime;
      if (now - (latest.get(name) ?? -1) < APART) return;
      latest.set(name, now);
      const { level, tuned } = EFFECTS[name];
      const key = tonic + (player?.transpose ?? 0);
      const shift = tuned ? ((((key + 6) % 12) + 12) % 12) - 6 : 0;
      mixer.effects.play({ buffer: samples.effect(name), at: now, level, rate: 2 ** (shift / 12) });
    },
    setVolumes: mixer.setVolumes,
    silence() {
      opening = null;
      player?.stop();
      player = null;
      mixer.cut();
    },
    get voices() {
      return mixer.voices;
    },
  };
  return engine;
}
