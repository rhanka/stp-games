/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is on its way to the design system, as `@sentropic/sound`, so its files know nothing of this site.
 * - They leave: `engine`, `samples`, `mixer`, `player`, `score`, `notes`, `synthesis`, `instruments`, `testing`, `../core/random`, and the tests
 *   `apart`, `player` and `score`.
 * - They stay: this door, `effects`, `held`, `worlds/`, and the tests `engine` and `instruments`, which use them. They import from the others only what
 *   the package gives: `engine`, `synthesis`, `notes`, `score`, `instruments`, `testing`, `../core/random`. `door.test.ts` checks both.
 */
import type { HeldSound, Outcome, SoundEffect } from '../core/contract';
import { EFFECTS } from './effects';
import { createEngine as createSoundEngine, type Engine as SoundEngine, type Figure } from './engine';
import { HELD } from './held';
import type { World } from './score';
import { loadWorld, type WorldId } from './worlds';

export type { WorldId } from './worlds';

type Result = Outcome['result'];

export interface Engine extends Omit<SoundEngine<SoundEffect, WorldId, HeldSound>, 'finish'> {
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  finish(result: Result): void;
}

const FIGURE_OF: Readonly<Record<Result, Figure>> = { won: 'won', lost: 'lost', draw: 'done', finished: 'done' };

/** Each world is a file of its own, asked for when a round opens it. */
export function createEngine(context: BaseAudioContext, worlds: (id: WorldId) => World | Promise<World> = loadWorld): Engine {
  const engine = createSoundEngine(context, { effects: EFFECTS, held: HELD, worlds });
  const { finish } = engine;
  // The engine itself is given, not a copy: its number of voices is counted when it is read.
  return Object.assign(engine, { finish: (result: Result) => finish(FIGURE_OF[result]) });
}
