/**
 * The first worlds, in the order of the game page: the path goes through all of them. They come just after the game, and are kept offline with it. This file is
 * nearly full: a new world is a part of its own (./parts), asked for when the player chooses it, and is not named here. See worlds/world.ts.
 */
import { marche } from './worlds/marche';
import { port } from './worlds/port';
import { vallee } from './worlds/vallee';
import { village } from './worlds/village';
import type { WorldData } from './worlds/world';

const others: readonly WorldData[] = [village, port, vallee, marche];
export default others;
