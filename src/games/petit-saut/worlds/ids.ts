export const WORLD_IDS = ['jardin', 'village', 'port', 'vallee', 'marche', 'midi', 'toits'] as const;
/** Those that the camp shows along its path: the garden and later.ts. The next ones are not on the device before they are chosen. */
export const PATH_WORLD_IDS = WORLD_IDS.slice(0, 5);
export type WorldId = (typeof WORLD_IDS)[number];
