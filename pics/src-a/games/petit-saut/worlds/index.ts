/**
 * Every world, in the order of the game page. One of them opens on the path, the others are open from the start. The game itself never imports
 * this file: it has the garden, and each other world is a part (../parts), so that a round downloads no more than its own.
 */
import { jardin } from './jardin';
import others from '../later';
import type { WorldId } from './ids';
import { midi } from './midi';
import { toits } from './toits';
import type { WorldData } from './world';

export const WORLDS: readonly WorldData[] = [jardin, ...others, midi, toits];

export const worldOf = (id: string | undefined): WorldData => WORLDS.find((world) => world.id === (id as WorldId)) ?? WORLDS[0];
