/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is on its way to the design system, as `@sentropic/sound`, so its files know nothing of this site.
 * - They leave, and are already the very files of the package: `engine`, `samples`, `mixer`, `player`, `score`, `notes`, `synthesis`, `instruments`,
 *   `testing`, `random`. To change one, change the package first, then copy it here. The tests `apart`, `player` and `score` go with them.
 * - They stay: this door, `effects`, `held`, `worlds/`, and the tests `engine`, `held` and `instruments`, which use them. They import from the others only
 *   what the package gives: `engine`, `synthesis`, `notes`, `score`, `instruments`, `testing`. `door.test.ts` checks both.
 * `src/core/random.ts` stays the generator of the rounds: the noise of the sounds has its own copy.
 */
import type { HeldSound, Outcome, SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
import { createEngine as createSoundEngine, type Engine as SoundEngine, type Figure } from './engine';
import { HELD } from './held';
import type { Piece } from './score';
import { loadWorld, type WorldId } from './worlds';

export type { WorldId } from './worlds';

type Result = Outcome['result'];

export interface Engine extends Omit<SoundEngine<SoundEffect, WorldId, HeldSound>, 'end'> {
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  end(result: Result): void;
}

const FIGURE_OF: Readonly<Record<Result, Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };

/** Each world is a file of its own, asked for when a round opens it. */
export function createEngine(context: BaseAudioContext, worlds: (id: WorldId) => Piece | Promise<Piece> = loadWorld): Engine {
  const engine = createSoundEngine(context, { effects: EFFECTS, held: HELD, pieces: worlds });
  const { end } = engine;
  // The engine itself is given, not a copy: its number of voices is counted when it is read.
  return Object.assign(engine, { end: (result: Result) => end(FIGURE_OF[result]) });
}
