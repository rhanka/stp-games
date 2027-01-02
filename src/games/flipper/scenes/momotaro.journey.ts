import { ENDED, since, smooth } from '../motion';
import table from '../tables/momotaro';
import type { TableView } from './types';

export const COMPANIONS = ['dog', 'monkey', 'bird'] as const;
export const CUPS = COMPANIONS.map((id) => ({ id, ...table.parts[id] }));
export const GATE = table.parts.gate.p;
export const PEACH = table.parts.peach.at;
export const CHEST = table.parts.chest.at;

type Moment = Pick<TableView, 'step' | 'since' | 'told' | 'left'>;
export const peachOpen = (view: Moment) => smooth(since(view, 0) / 0.45);
export const gateDown = (view: Moment) => smooth(since(view, 2) / 0.32);
export const leafOpen = (view: Moment & Partial<Pick<TableView, 'reached'>>, id: typeof COMPANIONS[number]) => {
  if (!view.step || (view.step === 1 && view.left(id))) return 0;
  return smooth((view.reached?.(id) ?? Infinity) / 0.36);
};

/** The first dash is outside the cup; the last points along the physical release. */
export const RELEASES = CUPS.map(({ at: [x, z], out: [dx, dz], r }) => {
  const length = Math.hypot(dx, dz);
  return Array.from({ length: 3 }, (_, i) => {
    const at = (distance: number) => [x + (distance * dx) / length, z + (distance * dz) / length] as const;
    return [at(r + 0.11 + i * 0.21), at(r + 0.23 + i * 0.21)] as const;
  });
});

export const PARTY = ['child', ...COMPANIONS] as const;
export const BANK_HEIGHT = 0.44;
export const ISLAND_Z = -2.45;
const BANK_X = [-3.42, -2.07, -0.72, 0.57] as const;
const SHORE_Z = [-1.32, -1.5, -1.88, -2.22] as const;
const FACING = [0.05, 0.53, -0.14, 1.1] as const;
const ARRIVAL = 1.35;
const CROSSING = 2.4;
const RETURN = 2.8;
const DISTANCE = 3.44;
type Walk = Moment & Partial<Pick<TableView, 'reached'>>;

export interface FriendPose {
  x: number;
  z: number;
  direction: number;
  /** Rest, left foot forward, right foot forward. */
  gait: 0 | 1 | 2;
}

/** The friends arrive on separate paths before walking together on the boardwalk. */
export function friendPose(view: Walk, index: number, pose: FriendPose): boolean {
  const startX = BANK_X[index];
  const startZ = SHORE_Z[index];
  pose.gait = 0;
  if (!view.step) return false;
  if (view.step === 1 && index && view.left(COMPANIONS[index - 1])) return false;
  const islandAge = since(view, 1);
  if (view.step === 1 || islandAge < ARRIVAL) {
    const age = index === 3 ? islandAge : index ? view.reached?.(COMPANIONS[index - 1]) ?? ENDED : ENDED;
    const remaining = index ? 1 - smooth(age / ARRIVAL) : 0;
    pose.x = startX - 1.1 * remaining;
    pose.z = startZ - 1.3 * remaining;
    pose.direction = FACING[index] * (1 - remaining) + 0.98 * remaining;
    if (remaining > 0) pose.gait = Math.floor(Math.max(0, age) * 6) % 2 ? 1 : 2;
    return true;
  }

  const returning = smooth(view.told / RETURN);
  const crossing = smooth((islandAge - ARRIVAL) / CROSSING);
  const away = crossing * (1 - returning);
  pose.x = startX + DISTANCE * away;
  pose.z = startZ + (ISLAND_Z - startZ) * away - 0.22 * Math.sin(Math.PI * away);
  pose.direction = returning > 0 && returning < 1 ? -1.23 : (crossing < 1 ? 1.25 : FACING[index]);
  if ((away > 0 && crossing < 1) || (returning > 0 && returning < 1)) {
    pose.gait = (Math.floor((view.told >= 0 ? view.told : view.since) * 6) + index) % 2 ? 1 : 2;
  }
  return true;
}

export const treasureX = (view: Moment) => 3.43 - 6.2 * smooth(view.told / RETURN);

/** Refresh the shadow map when a walking figure reaches its new place. */
export function restingParty(view: Walk): number {
  if (view.step === 1) {
    const resting = (id: string) => +(!view.left(id) && (view.reached?.(id) ?? ENDED) >= ARRIVAL);
    return resting('dog') + 2 * resting('monkey');
  }
  if (view.told >= RETURN) return 8;
  return since(view, 1) >= ARRIVAL + CROSSING ? 4 : 0;
}
