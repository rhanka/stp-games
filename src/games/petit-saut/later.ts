/** The other worlds, in the order of the game page: the path goes through all of them. They come just after the game, and are kept offline with it. */
import { marche } from './worlds/marche';
import { midi } from './worlds/midi';
import { port } from './worlds/port';
import { vallee } from './worlds/vallee';
import { village } from './worlds/village';
import type { WorldData } from './worlds/world';

const others: readonly WorldData[] = [village, port, vallee, marche, midi];
export default others;
