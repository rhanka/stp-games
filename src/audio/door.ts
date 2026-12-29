/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is on its way to the design system, as `@sentropic/sound`, so its files know nothing of this site.
 * - The vendored package sources are `engine`, `samples`, `mixer`, `player`, `score`, `notes`, `synthesis`, `instruments`, `testing`, `random`, copied as they are from
 *   `@sentropic/sound` 0.1.2. There is no local extension any more: the package `connectEffect` returns the function that detaches the route, and `pitched`
 *   calls it for its shared outputs when it drops them on a cut, and when the instrument is released (`releaseInstrument` here), as when its engine is replaced
 *   on the same context. Refresh by copying the package files here and pinning their digest in `door.test.ts`. Make future changes in the package first.
 *   The tests `apart`, `player` and `score` go with them.
 * - They stay: this door, `effects`, `held`, `worlds/`, and the tests `engine`, `held` and `instruments`, which use them. They import from the others only
 *   what the package gives: `engine`, `synthesis`, `notes`, `score`, `instruments`, `testing`. `door.test.ts` checks both.
 * `src/core/random.ts` stays the generator of the rounds: the noise of the sounds has its own copy.
 */
import type { HeldSound, Outcome, PitchedEffect, SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
import { createEngine as createSoundEngine, type Ending, type Engine as SoundEngine, type Figure } from './engine';
import { HELD } from './held';
import { createPitchedEffects } from './pitched';
import type { Piece } from './score';
import { loadWorld, type WorldId } from './worlds';

export type { WorldId } from './worlds';

type Result = Outcome['result'];

export interface Engine extends Omit<SoundEngine<Exclude<SoundEffect, PitchedEffect>, WorldId, HeldSound>, 'end' | 'effect' | 'connectEffect'> {
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  end(result: Result): void;
  effect(name: SoundEffect | Ending, after?: number, note?: number, force?: number): void;
  prepareInstrument?(name: PitchedEffect): void;
  /** Forgets the game page's instrument buffers, cancels its downloads and detaches its shared outputs. */
  releaseInstrument?(): void;
  note?(name: PitchedEffect, pitch: number): (() => void) | undefined;
}

const FIGURE_OF: Readonly<Record<Result, Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };

/** Each world is a file of its own, asked for when a round opens it. */
export function createEngine(context: BaseAudioContext, worlds: (id: WorldId) => Piece | Promise<Piece> = loadWorld): Engine {
  const engine = createSoundEngine(context, { effects: EFFECTS, held: HELD, pieces: worlds });
  const pitched = createPitchedEffects(context, engine.connectEffect);
  return {
    ...engine,
    get beat() { return engine.beat; },
    get voices() { return engine.voices + pitched.voices; },
    prepareInstrument: pitched.prepare,
    releaseInstrument: pitched.unload,
    note: (name, pitch) => pitched.strike(name, pitch, 0, true),
    effect(name, after, note, force) {
      switch (name) {
        case 'piano-note':
        case 'guitar-note':
        case 'electric-guitar-note':
          pitched.strike(name, note ?? 64, after ?? 0);
          break;
        default:
          engine.effect(name, after, note, force);
      }
    },
    pause(cut) {
      pitched.stop(cut);
      engine.pause(cut);
    },
    close() {
      pitched.stop();
      engine.close();
    },
    end(result) {
      pitched.stop();
      engine.end(FIGURE_OF[result]);
    },
    setVolumes(music, effects) {
      pitched.setMuted(effects <= 0);
      engine.setVolumes(music, effects);
    },
  };
}
