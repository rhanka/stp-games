/** One module graph for the race measures of scripts/cities/paris-race-measure.mjs:
 * the circuit registry must be the same one the race rules read. */
export * from '../../src/cities/tiles/grandRace';
export { assist } from '../../src/games/degringolade/assist';
export { addCircuit, trackOf } from '../../src/games/degringolade/circuits';
export { PARIS_ROAD } from '../../src/games/degringolade/parisRoad';
export { createRace, step } from '../../src/games/degringolade/rules';
