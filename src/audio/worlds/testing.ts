/** Test helper: every music at once. */
import type { World } from '../score';
import { loadWorld, WORLD_IDS, type WorldId } from '.';

export const WORLDS = Object.fromEntries(await Promise.all(WORLD_IDS.map(async (id) => [id, await loadWorld(id)] as const))) as Readonly<Record<WorldId, World>>;
/** For an engine whose clock is a false one, which does not wait for files. */
export const scoreOf = async (id: WorldId) => WORLDS[id];
