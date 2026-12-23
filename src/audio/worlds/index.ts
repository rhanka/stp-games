import type { GameMusic } from '../../core/contract';
import type { World } from '../score';
import { clock } from './clock';
import { fanfare } from './fanfare';
import { garden } from './garden';
import { hearth } from './hearth';
import { stream } from './stream';

/** The first world of a mood is the one of the games that name none. */
export const WORLDS: readonly World[] = [stream, fanfare, garden, clock, hearth];

/** The world a game asks for, or the first one of its mood, or the calm one. */
export function chooseWorld({ mood, world }: GameMusic): World {
  return WORLDS.find(({ id }) => id === world) ?? WORLDS.find((candidate) => candidate.mood === mood) ?? hearth;
}
