/** Immutable manifest for all eight worlds and 64 slots: ids, revisions, gear bounds and published masks. Pure data, no rows or meshes. */

export const WORLD_IDS = ['atelier', 'sechoir', 'corderie', 'etain', 'decoupe', 'lanternes', 'toits', 'parterre'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const WORLDS_COUNT = 8;
export const SLOTS_PER_WORLD = 8;
export const SLOT_COUNT = WORLDS_COUNT * SLOTS_PER_WORLD;

/** Published classic course ids mapped to their fixed 0-based slot index in world 1. */
export const CLASSIC_SLOTS: Readonly<Record<'etabli' | 'horloge' | 'train' | 'boite', number>> = {
  etabli: 1,
  horloge: 3,
  train: 5,
  boite: 7,
};
export type ClassicId = keyof typeof CLASSIC_SLOTS;

export const PILOT_ID = 'billet' as const;
export const PILOT_SLOT = 0;

export interface WorldManifest {
  readonly id: WorldId;
  /** 1-based world number (1..8). */
  readonly world: number;
  readonly revision: number;
  /** Bitmask of slots (bit 0 = slot 1 .. bit 7 = slot 8) published in the adventure part. */
  readonly publishedMask: number;
  readonly slots: readonly [string, string, string, string, string, string, string, string];
  readonly gears: readonly [number, number, number, number, number, number, number, number];
}

const laterSlots = (w: number): readonly [string, string, string, string, string, string, string, string] => {
  const prefix = `w0${w}n0`;
  return [`${prefix}1`, `${prefix}2`, `${prefix}3`, `${prefix}4`, `${prefix}5`, `${prefix}6`, `${prefix}7`, `${prefix}8`];
};
/** Gear counts for worlds 2..8 (5, 6, 6, 7, 7, 7, 8, 9 spans x 4 gears). */
const LATER_GEARS = [20, 24, 24, 28, 28, 28, 32, 36] as const;

export const MANIFEST: readonly WorldManifest[] = [
  {
    id: 'atelier',
    world: 1,
    revision: 1,
    // Lot 1 publishes slot 1 (billet) in the atelier part; slots 2, 4, 6, 8 remain on the classic loader.
    publishedMask: 0b00000001,
    slots: [PILOT_ID, 'etabli', 'w01n03', 'horloge', 'w01n05', 'train', 'w01n07', 'boite'],
    gears: [16, 30, 20, 24, 24, 80, 24, 102],
  },
  ...WORLD_IDS.slice(1).map((id, i): WorldManifest => ({
    id,
    world: i + 2,
    revision: 1,
    publishedMask: 0,
    slots: laterSlots(i + 2),
    gears: LATER_GEARS,
  })),
];

/** Flat 64-entry table of maximum gear counts per 0-based slot index. */
export const SLOT_GEARS: readonly number[] = MANIFEST.flatMap((world) => world.gears);

/** Flat 64-entry table of stable slot ids per 0-based slot index. */
export const SLOT_IDS: readonly string[] = MANIFEST.flatMap((world) => world.slots);

/** 0-based slot index from 1-based world (1..8) and slot (1..8), or -1 if out of range. */
export const slotIndexOf = (world: number, slot: number): number =>
  Number.isInteger(world) && Number.isInteger(slot) && world >= 1 && world <= WORLDS_COUNT && slot >= 1 && slot <= SLOTS_PER_WORLD
    ? (world - 1) * SLOTS_PER_WORLD + (slot - 1)
    : -1;

/** 0-based slot index from a stable slot id, or -1 if unknown. */
export const slotIndexById = (id: string): number => SLOT_IDS.indexOf(id);

export const worldManifest = (world: number): WorldManifest | undefined =>
  Number.isInteger(world) && world >= 1 && world <= WORLDS_COUNT ? MANIFEST[world - 1] : undefined;

export const worldById = (id: string): WorldManifest | undefined => MANIFEST.find((one) => one.id === id);

/** Whether 1-based slot `slot` is published in `publishedMask`. */
export const isSlotPublished = (mask: number, slot: number): boolean =>
  Number.isInteger(slot) && slot >= 1 && slot <= SLOTS_PER_WORLD && (mask & (1 << (slot - 1))) !== 0;

/** Gold scalloped edge threshold: half the gears rounded up in a single completed run. */
export const goldThreshold = (slotIndex: number): number => Math.ceil((SLOT_GEARS[slotIndex] ?? 0) / 2);

/** Sum of gear totals for 1-based slots in `[start, end)` of `world`. */
export function priorGearsCap(world: number, start: number, end: number): number {
  const entry = worldManifest(world);
  if (!entry) return 0;
  let total = 0;
  for (let slot = start; slot < end; slot++) total += entry.gears[slot - 1] ?? 0;
  return total;
}
