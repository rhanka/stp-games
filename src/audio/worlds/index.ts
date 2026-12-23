import type { World } from '../score';

/** Each music is a file of its own, asked for by the round that plays it. The names are those of the table in docs/MUSIC.md. */
const SCORES = {
  ruisseau: async () => (await import('./stream')).stream,
  fanfare: async () => (await import('./fanfare')).fanfare,
  jardin: async () => (await import('./garden')).garden,
  horloge: async () => (await import('./clock')).clock,
  'coin-du-feu': async () => (await import('./hearth')).hearth,
  neons: async () => (await import('./neon')).neon,
  rivage: async () => (await import('./shore')).shore,
  canyon: async () => (await import('./canyon')).canyon,
} as const satisfies Record<string, () => Promise<World>>;

export type WorldId = keyof typeof SCORES;

export const WORLD_IDS = Object.keys(SCORES) as readonly WorldId[];

export const loadWorld = (id: WorldId): Promise<World> => SCORES[id]();
