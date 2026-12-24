/** The obstacles of the first worlds, drawn by the game itself: ../later.ts has no room for them. Those of a newer world come with it. */
import { obstacles as jardin } from './jardin';
import { obstacles as marche } from './marche';
import type { Obstacles } from './obstacle';
import { obstacles as port } from './port';
import { obstacles as vallee } from './vallee';
import { obstacles as village } from './village';

export const FIRST: Obstacles = { ...jardin, ...village, ...port, ...vallee, ...marche };
