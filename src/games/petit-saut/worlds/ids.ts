export const WORLD_IDS = ['jardin', 'village', 'port', 'vallee', 'marche', 'midi'] as const;
export type WorldId = (typeof WORLD_IDS)[number];
