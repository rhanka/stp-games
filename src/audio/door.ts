/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is the package `@sentropic/sound`, an exact dependency: its files know nothing of this site. This door, `effects`, `held`, `pitched`,
 * `platform`, `guitar-amp`, `recorded` (with `recorded-loops.ts`, made by `scripts/music/loops.mjs`) and `worlds/` stay here and import from the
 * package only the six entries it gives — `engine`, `instruments`, `notes`, `score`, `synthesis`, `testing`; `samples`, `mixer`, `player` and
 * `random` are private to it. `door.test.ts` checks that no file of the site imports a private entry, and that the version in `package.json` is
 * exact. The package `connectEffect` returns the function that detaches the route, and `pitched` calls it for its shared outputs when it drops
 * them on a cut, and when the instrument is released (`releaseInstrument` here), as when its engine is replaced on the same context. A recorded
 * loop is not a score, so the package cannot play it: `recorded.ts` owns its chain and this door joins it to the engine — open, volumes, ducking
 * under the effects that duck, pause, end and close. Make future changes in the package first.
 * `src/core/random.ts` stays the generator of the rounds: the noise of the sounds has its own copy, inside the package.
 */
import { createEngine as createSoundEngine, type Ending, type Engine as SoundEngine, type Figure } from '@sentropic/sound/engine';
import type { Piece } from '@sentropic/sound/score';
import type { HeldSound, Outcome, PitchedEffect, SoundEffect } from '../core/contract';
import type { MusicId } from '../core/look';
import { EFFECTS } from './effects';
import { HELD } from './held';
import { createPitchedEffects } from './pitched';
import { createRecorded } from './recorded';
import { loadRecording } from './recorded-file';
import { isRecorded, RECORDED_LOOPS } from './recorded-loops';
import { loadWorld, type WorldId } from './worlds';

export type { WorldId } from './worlds';
export type { RecordedId } from './recorded-loops';

type Result = Outcome['result'];

export interface Engine extends Omit<SoundEngine<Exclude<SoundEffect, PitchedEffect>, WorldId, HeldSound>, 'end' | 'effect' | 'connectEffect' | 'open'> {
  /** Opens the music of a round: a score world, or a recorded loop of `recorded.ts`. */
  open(piece: MusicId): void;
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  end(result: Result): void;
  effect(name: SoundEffect | Ending, after?: number, note?: number, force?: number): void;
  prepareInstrument?(name: PitchedEffect): void;
  /** Forgets the game page's instrument buffers, cancels its downloads and detaches its shared outputs. */
  releaseInstrument?(): void;
  note?(name: PitchedEffect, pitch: number): (() => void) | undefined;
}

const FIGURE_OF: Readonly<Record<Result, Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };

/** What is left of the music under an effect that has something to say, by the name of the effect: the
 *  `duck` of `effects.ts`. The engine lowers its own music by itself; a recorded loop is lowered here,
 *  which sees every effect that goes through, with the same share and the same time. */
const DUCKS: Readonly<Record<string, number>> = Object.fromEntries(
  Object.entries(EFFECTS).flatMap(([name, effect]) => (effect.duck === undefined ? [] : [[name, effect.duck]])),
);

/** Each world is a file of its own, asked for when a round opens it. `load` fetches and decodes a recorded
 *  file; the tests give one, as they give `worlds` for the scores. */
export function createEngine(
  context: BaseAudioContext,
  worlds: (id: WorldId) => Piece | Promise<Piece> = loadWorld,
  load?: (file: string, signal: AbortSignal) => Promise<AudioBuffer>,
): Engine {
  const engine = createSoundEngine(context, { effects: EFFECTS, held: HELD, pieces: worlds });
  const pitched = createPitchedEffects(context, engine.connectEffect);
  const recorded = createRecorded(context);
  let opening: AbortController | null = null;
  let usesRecording = false;
  let going = false;
  let effectsVolume = 1;
  const cancel = () => {
    opening?.abort();
    opening = null;
  };
  return {
    ...engine,
    get beat() { return engine.beat; },
    get voices() { return engine.voices + pitched.voices + recorded.voices; },
    open(piece) {
      cancel();
      recorded.close(0.4);
      if (!isRecorded(piece)) {
        usesRecording = false;
        engine.open(piece);
        return;
      }
      usesRecording = true;
      engine.close();
      const entry = RECORDED_LOOPS[piece];
      const request = (opening = new AbortController());
      void (async () => {
        try {
          const loop = await loadRecording(context, piece, request.signal, load);
          if (opening !== request) return;
          recorded.open(loop);
          opening = null;
          if (going) recorded.play();
        } catch (error) {
          if (opening !== request) return;
          opening = null;
          usesRecording = false;
          console.warn('The music cannot be loaded.', error);
          engine.open(entry.fallback);
          if (going) engine.play();
        }
      })();
    },
    prepareInstrument: pitched.prepare,
    releaseInstrument: pitched.unload,
    note: (name, pitch) => pitched.strike(name, pitch, 0, true),
    play() {
      going = true;
      engine.play();
      recorded.play();
    },
    effect(name, after = 0, note, force) {
      const delay = Number.isFinite(after) ? Math.max(0, after) : 0;
      switch (name) {
        case 'piano-note':
        case 'guitar-note':
        case 'electric-guitar-note':
          pitched.strike(name, note ?? 64, delay);
          break;
        default:
          engine.effect(name, delay, note, force);
      }
      const duck = DUCKS[name];
      if (usesRecording && effectsVolume > 0 && duck !== undefined) {
        // The share the engine gives its own music on a first hit: force says how hard the thing is hit.
        // The engine lessens a repeated duck by a heat it keeps private, which this door cannot see, so a
        // recorded loop is lowered the same way each time. An effect not made yet is left out by the engine
        // and still lowers the loop here; in a round the file outlasts the making of the effects.
        const hard = force === undefined || !Number.isFinite(force) ? 1 : Math.min(1, Math.max(0, force));
        recorded.duck(context.currentTime + delay, 1 - (1 - duck) * hard);
      }
    },
    pause(cut) {
      going = false;
      pitched.stop(cut);
      recorded.pause(cut);
      engine.pause(cut);
    },
    close() {
      going = false;
      cancel();
      usesRecording = false;
      pitched.stop();
      recorded.close();
      engine.close();
    },
    end(result) {
      going = false;
      cancel();
      pitched.stop();
      if (usesRecording) {
        usesRecording = false;
        engine.close();
        const after = recorded.end();
        engine.effect(result === 'won' ? 'win' : 'end', after);
      } else {
        engine.end(FIGURE_OF[result]);
      }
    },
    setVolumes(music, effects) {
      effectsVolume = effects;
      pitched.setMuted(effects <= 0);
      recorded.setVolume(music);
      engine.setVolumes(music, effects);
    },
  };
}
