/** The worlds that are here now: the garden, then the others once later.ts has come. */
import { jardin } from './jardin';
import type { WorldId } from './ids';
import type { WorldData } from './world';

let worlds: readonly WorldData[] = [jardin];
export const knownWorlds = () => worlds;
export const areWorldsMissing = () => worlds.length === 1;
export const addWorlds = (others: readonly WorldData[]) => {
  worlds = [jardin, ...others];
};
/** The garden stands in for a world that is still on its way. */
export const knownWorld = (id: WorldId): WorldData => worlds.find((world) => world.id === id) ?? jardin;
