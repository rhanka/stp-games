/**
 * The path of rewards: steps opened one after the other by playing. A footprint is worth ten rows of one outing, a lantern two
 * footprints, a mission ten. Footprints only add up: nothing is bought with them, nothing is drawn by chance, nothing runs out,
 * and no day counts. The next step is always shown, with what it brings and how far it is.
 */
import { HERO_IDS, type HeroId } from './heroes';
import type { WorldId } from './worlds/ids';

export const HAT_IDS = ['paille', 'bonnet', 'fleurs', 'bateau', 'toque', 'feuille', 'helice', 'champignon'] as const;
export type HatId = (typeof HAT_IDS)[number];
export const TRAIL_IDS = ['petales', 'bulles', 'feuilles', 'flocons', 'confettis', 'notes', 'plumes', 'etoiles'] as const;
export type TrailId = (typeof TRAIL_IDS)[number];
/** What fills the little house. */
export const THING_IDS = [
  'tapis', 'lampe', 'lit', 'plante', 'table', 'theiere', 'tableau', 'etagere', 'coussin', 'poele', 'horloge', 'jardiniere', 'guirlande', 'musique', 'globe', 'lunette',
] as const;
export type ThingId = (typeof THING_IDS)[number];

export type Reward =
  | { type: 'hero'; id: HeroId }
  | { type: 'hat'; id: HatId }
  | { type: 'trail'; id: TrailId }
  | { type: 'thing'; id: ThingId }
  | { type: 'world'; id: WorldId };
export type RewardType = Reward['type'];

const hero = (id: HeroId): Reward => ({ type: 'hero', id });
const hat = (id: HatId): Reward => ({ type: 'hat', id });
const trail = (id: TrailId): Reward => ({ type: 'trail', id });
const thing = (id: ThingId): Reward => ({ type: 'thing', id });
const world = (id: WorldId): Reward => ({ type: 'world', id });

/** Every kind of reward comes back often, and no two in a row are of the same kind. */
const REWARDS: readonly Reward[] = [
  thing('tapis'), trail('petales'), hat('paille'), thing('lampe'), world('marche'), hero('girafe'), thing('lit'), hat('bonnet'), trail('bulles'), thing('plante'),
  hat('fleurs'), thing('table'), hero('cactus'), thing('theiere'), trail('feuilles'), thing('tableau'), hat('bateau'), thing('etagere'), hero('flamant'),
  trail('flocons'), thing('coussin'), hat('toque'), thing('poele'), trail('confettis'), thing('horloge'), hero('pieuvre'), hat('feuille'), thing('jardiniere'),
  trail('notes'), thing('guirlande'), hat('helice'), hero('bonhomme'), thing('musique'), trail('plumes'), thing('globe'), hat('champignon'), trail('etoiles'),
  thing('lunette'),
];

export interface PathStep {
  readonly reward: Reward;
  /** Footprints since the first round that open it. */
  readonly at: number;
}

/** The first step takes one or two outings, the last ones four or five. */
const costOf = (index: number) => 8 + index;
let sum = 0;
export const PATH: readonly PathStep[] = REWARDS.map((reward, i) => ({ reward, at: (sum += costOf(i)) }));

export const PRINTS = { rows: 10, lantern: 2, mission: 10, tossed: 10 } as const;
/** Footprints of one outing, missions aside. */
export const printsOf = (row: number, lanterns: number): number => Math.floor(row / PRINTS.rows) + lanterns * PRINTS.lantern;

/** Number of steps already opened: also the place of the next one. */
export function stepsDone(prints: number): number {
  let done = 0;
  while (done < PATH.length && PATH[done].at <= prints) done++;
  return done;
}

/** Place of a reward on the path, or -1. */
export const stepOf = (type: RewardType, id: string): number => PATH.findIndex(({ reward }) => reward.type === type && reward.id === id);

/** The ids of one kind, in the order of the lists above. */
export const IDS: Readonly<Record<Exclude<RewardType, 'world'>, readonly string[]>> = { hero: HERO_IDS, hat: HAT_IDS, trail: TRAIL_IDS, thing: THING_IDS };
