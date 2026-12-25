/**
 * What the seed turns a hero into: one creature for each world, drawn from animals and plants, big, round and good-natured. None of them
 * has teeth, fire or a name from a film: see ../model.ts for what we avoid and for how to read the drawings. Each one is in the part of its world.
 */
import type { Head } from '../hats';
import type { HeroArt } from '../heroes';

export interface Creature extends HeroArt {
  /** Metres for one metre of the drawing. */
  readonly size: number;
  /** Where the hat of the hero goes. */
  readonly crown: Head;
}
