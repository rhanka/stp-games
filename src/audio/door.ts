/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is the package `@sentropic/sound`, an exact dependency: its files know nothing of this site. This door, `effects`, `held`, `pitched`,
 * `platform`, `guitar-amp` and `worlds/` stay here and import from the package only the six entries it gives — `engine`, `instruments`, `notes`,
 * `score`, `synthesis`, `testing`; `samples`, `mixer`, `player` and `random` are private to it. `door.test.ts` checks that no file of the site imports
 * a private entry, and that the version in `package.json` is exact. The package `connectEffect` returns the function that detaches the route, and
 * `pitched` calls it for its shared outputs when it drops them on a cut, and when the instrument is released (`releaseInstrument` here), as when its
 * engine is replaced on the same context. Make future changes in the package first.
 * `src/core/random.ts` stays the generator of the rounds: the noise of the sounds has its own copy, inside the package.
 */
import { createEngine as createSoundEngine, type Ending, type Engine as SoundEngine, type Figure } from '@sentropic/sound/engine';
import type { Piece } from '@sentropic/sound/score';
import type { HeldSound, Outcome, PitchedEffect, SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
import { HELD } from './held';
import { createPitchedEffects } from './pitched';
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
