/**
 * Every world, in the order of the game page. The first four are open from the start, the others on the path. The game itself never imports
 * this file: it has the garden, and each other world is a part (../parts), so that a round downloads no more than its own.
 */
import { jardin } from './jardin';
import others from '../later';
import type { WorldId } from './ids';
import type { WorldData } from './world';

export const WORLDS: readonly WorldData[] = [jardin, ...others];

export const worldOf = (id: string | undefined): WorldData => WORLDS.find((world) => world.id === (id as WorldId)) ?? WORLDS[0];
