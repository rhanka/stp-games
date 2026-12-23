import type { World } from '../score';
import { clock } from './clock';
import { fanfare } from './fanfare';
import { garden } from './garden';
import { hearth } from './hearth';
import { stream } from './stream';

export type WorldId = 'ruisseau' | 'fanfare' | 'jardin' | 'horloge' | 'coin-du-feu';

export const WORLDS: Readonly<Record<WorldId, World>> = {
  ruisseau: stream, fanfare, jardin: garden, horloge: clock, 'coin-du-feu': hearth,
};
