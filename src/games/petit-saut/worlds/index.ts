/**
 * Every world, in the order of the game page. One of them opens on the path, the others are open from the start. The game itself never imports
 * this file: it has the garden, and each other world is a part (../parts), so that a round downloads no more than its own.
 */
import { jardin } from './jardin';
import marche from '../parts/marche';
import midi from '../parts/midi';
import port from '../parts/port';
import toits from '../parts/toits';
import vallee from '../parts/vallee';
import village from '../parts/village';
import type { WorldId } from './ids';
import type { PlayWorld } from './world';

export const WORLDS: readonly PlayWorld[] = [jardin, village, port, vallee, marche, midi, toits];

export const worldOf = (id: string | undefined): PlayWorld => WORLDS.find((world) => world.id === (id as WorldId)) ?? WORLDS[0];
