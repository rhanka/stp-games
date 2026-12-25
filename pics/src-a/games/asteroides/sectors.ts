/** The fifteen sectors, each made to teach one thing, the endless one, and what the three levels change. Data only. */

export type Level = 'facile' | 'moyen' | 'difficile';
export type Trip = 'proche' | 'anneaux' | 'large' | 'sansfin';
export type CometKind = 'ice' | 'clay' | 'hollow';
export type Size = 1 | 2 | 3;

export type SectorId =
  | 'drift' | 'hammer' | 'chain' | 'edges' | 'giant'
  | 'throw' | 'ice' | 'clay' | 'hollow' | 'current'
  | 'smuggler' | 'swirl' | 'wander' | 'shower' | 'convoy';

export interface Sector {
  id: SectorId;
  /** Crystals to bring to the lighthouse. */
  goal: number;
  /** Comets there at the start. */
  start: readonly (readonly [kind: CometKind, size: Size])[];
  /** Crystals that already float at the start. */
  loose?: number;
  /** What comes in later. */
  mix: readonly (readonly [kind: CometKind, size: Size])[];
  /** Sum of the sizes of the comets kept around. */
  keep: number;
  /** Seconds between two arrivals. */
  interval: number;
  lighthouse: readonly [x: number, y: number];
  /** The lighthouse walks around its place. */
  wander?: boolean;
  /** Metres per second given to all that drifts. */
  current?: readonly [x: number, y: number];
  /** Radians per second around the lighthouse. */
  swirl?: number;
  /** Seconds before the smuggler comes, then comes back. */
  smuggler?: number;
  /** Comets arrive in rows from one side. */
  shower?: boolean;
  pace?: number;
}

const I1 = ['ice', 1] as const;
const I2 = ['ice', 2] as const;
const I3 = ['ice', 3] as const;
const C1 = ['clay', 1] as const;
const C2 = ['clay', 2] as const;
const C3 = ['clay', 3] as const;
const H2 = ['hollow', 2] as const;

export const SECTORS: readonly Sector[] = [
  { id: 'drift', goal: 4, loose: 4, start: [I1, I1, I1, I2], mix: [I1], keep: 4, interval: 5, lighthouse: [5, 8], pace: 0.8 },
  { id: 'hammer', goal: 7, start: [I2, I2, I2, I1], mix: [I2, I1], keep: 7, interval: 3.8, lighthouse: [5, 5] },
  { id: 'chain', goal: 8, loose: 3, start: [I2, I2, I2, I2], mix: [I2, I2, I1], keep: 8, interval: 3.8, lighthouse: [5, 2.4] },
  { id: 'edges', goal: 9, loose: 1, start: [I2, I2, I2, I1, I1], mix: [I2, I1], keep: 9, interval: 3.2, lighthouse: [1.6, 8], current: [0.7, 0] },
  { id: 'giant', goal: 10, start: [I3, I2, I2], mix: [I3, I2], keep: 8, interval: 4, lighthouse: [5, 8] },

  { id: 'throw', goal: 9, start: [I3, I2, I1, I1, I1], mix: [I1, I1, I3], keep: 7, interval: 3.6, lighthouse: [5, 6] },
  { id: 'ice', goal: 8, start: [I2, I2, I2, I2], mix: [I2, I3], keep: 7, interval: 3.8, lighthouse: [5, 9], pace: 1.06 },
  { id: 'clay', goal: 9, start: [C3, C2, C2, I1], mix: [C2, C3, I1], keep: 8, interval: 3.8, lighthouse: [5, 6] },
  { id: 'hollow', goal: 10, start: [H2, H2, I2, I2], mix: [H2, I2, C2], keep: 9, interval: 3.6, lighthouse: [7.4, 8] },
  { id: 'current', goal: 10, start: [I2, I2, C2, I1, I1], mix: [I2, C2, I1], keep: 9, interval: 3.4, lighthouse: [5, 3], current: [0, 1.1] },

  { id: 'smuggler', goal: 9, loose: 2, start: [I2, I2, C2, H2], mix: [I2, C2, H2], keep: 8, interval: 3.8, lighthouse: [5, 7], smuggler: 7 },
  { id: 'swirl', goal: 9, start: [I2, I2, I3, C1], mix: [I2, C2, I1], keep: 8, interval: 3.8, lighthouse: [5, 8], swirl: 0.24 },
  { id: 'wander', goal: 10, start: [I2, C2, H2, I2], mix: [I2, C2, H2], keep: 9, interval: 3.6, lighthouse: [5, 7], wander: true },
  { id: 'shower', goal: 9, start: [I2, I2, I1], mix: [I1, I2], keep: 9, interval: 6, lighthouse: [5, 11], shower: true },
  { id: 'convoy', goal: 10, start: [I3, C2, H2, I2], mix: [I3, C3, H2, I2], keep: 9, interval: 3.6, lighthouse: [5, 7], smuggler: 11 },
];

export interface TripInfo { first: number; count: number | null }
export const TRIPS: Readonly<Record<Trip, TripInfo>> = {
  proche: { first: 0, count: 5 },
  anneaux: { first: 5, count: 5 },
  large: { first: 10, count: 5 },
  sansfin: { first: 15, count: null },
};

/** Sector number `index` of a trip. The endless one goes through all the lessons, in an order of its own, a little fuller each time. */
export function sectorOf(trip: Trip, index: number): Sector {
  const { first, count } = TRIPS[trip];
  if (count !== null) return SECTORS[first + index];
  const sector = SECTORS[(1 + index * 4) % SECTORS.length];
  const more = Math.min(6, Math.floor(index / 2));
  return { ...sector, keep: sector.keep + more, interval: Math.max(1.8, sector.interval - more * 0.25), pace: (sector.pace ?? 1) * (1 + Math.min(0.8, index * 0.05)) };
}

export interface Tuning {
  /** Share of the crystals asked by the sector. */
  goal: number;
  /** Hits that the hull takes once the shield is gone. The last one sends the tug home. */
  hull: number;
  /** Plates of the hull put back after each sector. */
  repair: number;
  /** Seconds without a hit before the shield is back. */
  recharge: number;
  /** Speed of the comets. */
  pace: number;
  /** Number of comets around. */
  crowd: number;
  interval: number;
  /** Smallest comet that cuts the line. */
  cuts: Size;
  /** Seconds between two blows of the hammer. */
  reload: number;
  /** Seconds before a crystal melts. */
  melt: number;
}

export const TUNING: Readonly<Record<Level, Tuning>> = {
  facile: { goal: 0.8, hull: 4, repair: 2, recharge: 5, pace: 0.9, crowd: 0.9, interval: 1.2, cuts: 2, reload: 0.38, melt: 30 },
  moyen: { goal: 1.1, hull: 2, repair: 0, recharge: 16, pace: 1.8, crowd: 1.85, interval: 0.5, cuts: 1, reload: 0.61, melt: 18 },
  difficile: { goal: 1.2, hull: 2, repair: 0, recharge: 16, pace: 2.05, crowd: 2.2, interval: 0.4, cuts: 1, reload: 0.61, melt: 13 },
};
