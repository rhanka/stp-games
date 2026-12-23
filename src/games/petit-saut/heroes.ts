/** Who can be played, and what opens each of them. Only playing opens a hero: nothing is sold, and nothing depends on luck. */
import type { WorldId } from './worlds/ids';

export const HERO_IDS = ['herisson', 'lapin', 'tortue', 'girafe', 'cactus', 'flamant', 'pieuvre', 'bonhomme'] as const;
export type HeroId = (typeof HERO_IDS)[number];

export type Unlock =
  | { by: 'given' }
  /** Furthest row of one outing, in one world or in any of them. */
  | { by: 'row'; goal: number; world: WorldId | null }
  /** Lanterns gathered since the first round. */
  | { by: 'lanterns'; goal: number };

export const UNLOCKS: Readonly<Record<HeroId, Unlock>> = {
  herisson: { by: 'given' },
  lapin: { by: 'given' },
  tortue: { by: 'given' },
  girafe: { by: 'row', goal: 25, world: null },
  cactus: { by: 'lanterns', goal: 15 },
  flamant: { by: 'row', goal: 50, world: null },
  pieuvre: { by: 'row', goal: 20, world: 'port' },
  bonhomme: { by: 'row', goal: 20, world: 'village' },
};
