import type { Piece } from '../score';
import { calmer } from './calm';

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
  sautille: async () => (await import('./dance')).dance,
  abordage: async () => (await import('./buccaneer')).buccaneer,
  poudreuse: async () => (await import('./powder')).powder,
  atelier: async () => (await import('./workshop')).workshop,
  phare: async () => (await import('./lighthouse')).lighthouse,
  citadelle: async () => (await import('./citadel')).citadel,
  'canyon-calme': async () => calmer((await import('./canyon')).canyon, 112),
  'abordage-calme': async () => calmer((await import('./buccaneer')).buccaneer, 126),
  'poudreuse-calme': async () => calmer((await import('./powder')).powder, 126),
} as const satisfies Record<string, () => Promise<Piece>>;

export type WorldId = keyof typeof SCORES;

export const WORLD_IDS = Object.keys(SCORES) as readonly WorldId[];

export const loadWorld = (id: WorldId): Promise<Piece> => SCORES[id]();
