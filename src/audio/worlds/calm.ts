import type { Piece } from '@sentropic/sound/score';

/** Heard least in a calm round, and the first to go. */
const LOUD = new Set(['crash', 'sweep', 'hat']);

/** The same music for a calm round: slower, without its cymbals. It comes from the file of the lively one. */
export const calmer = (world: Piece, tempo: number): Piece => ({
  ...world, id: `${world.id}-calme`, tempo, tracks: Object.fromEntries(Object.entries(world.tracks).filter(([name]) => !LOUD.has(name))),
});
