import type { World } from '../score';

/** Heard least in a calm round, and the first to go. */
const LOUD = new Set(['crash', 'sweep', 'hat']);

/** The same music for a calm round: slower, without its cymbals. It comes from the file of the lively one. */
export const calmer = (world: World, tempo: number): World => ({
  ...world, id: `${world.id}-calme`, tempo, tracks: Object.fromEntries(Object.entries(world.tracks).filter(([name]) => !LOUD.has(name))),
});
