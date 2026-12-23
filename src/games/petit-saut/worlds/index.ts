/** The worlds that can be played, in the order of the game page. The first four are open from the start, the others on the path. */
import type { WorldId } from './ids';
import { jardin } from './jardin';
import { marche } from './marche';
import { port } from './port';
import { vallee } from './vallee';
import { village } from './village';
import type { WorldData } from './world';

export const WORLDS: readonly WorldData[] = [jardin, village, port, vallee, marche];

export const worldOf = (id: string | undefined): WorldData => WORLDS.find((world) => world.id === (id as WorldId)) ?? WORLDS[0];
