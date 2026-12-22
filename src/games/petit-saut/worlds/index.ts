/** The worlds that can be played, in the order of the game page. */
import type { WorldId } from './ids';
import { jardin } from './jardin';
import type { WorldData } from './world';

export const WORLDS: readonly WorldData[] = [jardin];

export const worldOf = (id: string | undefined): WorldData => WORLDS.find((world) => world.id === (id as WorldId)) ?? WORLDS[0];
