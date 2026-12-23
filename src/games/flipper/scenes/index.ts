import type { World } from '../physics';
import { plain } from './plain';
import { treasureIsland } from './treasure-island';
import type { Scenery } from './types';

/** The tables that somebody has drawn. The others get bare walls and the plain shapes of their parts, so that they can be played. */
const SCENES: Readonly<Record<string, (world: World) => Scenery>> = { 'ile-au-tresor': treasureIsland };

export const sceneOf = (world: World): Scenery => (SCENES[world.table.id] ?? plain)(world);
