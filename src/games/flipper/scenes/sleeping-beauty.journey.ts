/**
 * Shared live story state for Sleeping Beauty across 3D and 2D: the briar hedge blooming rose by rose, the two one-way rose gates tipping
 * their petals back 50° for 0.22 s on a crossing and folding down cleanly in 0.35 s when court begins, the three sleeping-court spots waking
 * one by one while the castle animals stay asleep until told, and on told all three shutters opening and the doves lifting their heads 0.25
 * in 0.6 s. Zero per-frame allocations.
 */
import { arch, left, smooth } from '../motion';
import table from '../tables/sleeping-beauty';
import type { Place } from '../tables/types';
import type { TableView } from './types';

export type Belle = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'on' | 'left' | 'riding'>
  & Partial<Pick<TableView, 'reached'>>;

/** Key playfield coordinates shared by 3D and 2D. */
export const KEY: Place = [-4.58, 11.98];
export const WHEEL: Place = [3.84, 11.82];
export const SPINDLE: Place = [-1.43, 9.9];
export const THORN_L_A: Place = [-2.98, 8.5];
export const THORN_L_B: Place = [-1.74, 7.85];
export const THORN_L_MID: Place = [(THORN_L_A[0] + THORN_L_B[0]) / 2, (THORN_L_A[1] + THORN_L_B[1]) / 2];
export const THORN_L_ANGLE = Math.atan2(THORN_L_A[1] - THORN_L_B[1], THORN_L_B[0] - THORN_L_A[0]);
export const THORN_L_LEN = Math.hypot(THORN_L_B[0] - THORN_L_A[0], THORN_L_B[1] - THORN_L_A[1]);

export const THORN_R_A: Place = [-1.25, 6.8];
export const THORN_R_B: Place = [0.12, 7.5];
export const THORN_R_MID: Place = [(THORN_R_A[0] + THORN_R_B[0]) / 2, (THORN_R_A[1] + THORN_R_B[1]) / 2];
export const THORN_R_ANGLE = Math.atan2(THORN_R_A[1] - THORN_R_B[1], THORN_R_B[0] - THORN_R_A[0]);
export const THORN_R_LEN = Math.hypot(THORN_R_B[0] - THORN_R_A[0], THORN_R_B[1] - THORN_R_A[1]);

export const ROSE_L_MID: Place = [(-3.18 + -1.8) / 2, (7.8 + 7.05) / 2];
export const ROSE_R_MID: Place = [(-1.19 + 0.39) / 2, (6 + 6.8) / 2];
export const HORSE: Place = [-2.6, 9];
export const HOUND: Place = [-1.7, 7.2];
export const DOVE: Place = [-0.2, 8.45];
export const WEST_LANE: Place = [-4.5, 6.4];
export const TOWER_MOUTH: Place = [1.62, 8.8];

export const URN_IDS = ['a', 'b', 'c'] as const;
export const URN_PLACES: readonly Place[] = URN_IDS.map((id) => table.parts[id].at);
export const COURT_IDS = ['horse', 'hound', 'dove'] as const;
export type CourtId = (typeof COURT_IDS)[number];
export const COURT_PLACES: Readonly<Record<CourtId, Place>> = { horse: HORSE, hound: HOUND, dove: DOVE };

/** Three court-awakening medallions inside the lower-center castle crest (horse, hound, dove). */
export const COURT_MARKS: readonly Place[] = [[-0.9, 15.65], [-0.4, 15.42], [0.1, 15.65]];
export const COURT_INDICES = [0, 1, 2] as const;

/** Behind-the-arch castle & briar-hedge diorama coordinates (strictly z <= -0.88, clear of all rails and balls). */
export const CASTLE_AT: Place = [0, -2.55];
export const HEDGE_Z = -0.94;
export const HEDGE_ROSES: readonly [x: number, y: number, z: number, stage: number][] = [
  [-3.35, 0.56, -0.96, 0],
  [-2.25, 0.72, -0.92, 1],
  [-1.15, 0.64, -0.90, 2],
  [0.0, 0.86, -0.92, 5],
  [1.15, 0.66, -0.90, 3],
  [2.25, 0.74, -0.92, 4],
  [3.35, 0.56, -0.96, 0],
];

/**
 * How open the one-way rose hedge gates' petals tip back on a crossing (0 to 1, multiplied by 50° / 0.873 rad over 0.22 s).
 * Triggered by an uphill crossing of `roseL`/`roseR` or a brush against `thornL`/`thornR`.
 */
export function petalTip(view: Belle, side: 'L' | 'R'): number {
  const laneAge = view.age(side === 'L' ? 'roseL' : 'roseR');
  const gateAge = view.age(side === 'L' ? 'thornL' : 'thornR');
  return arch(left(Math.min(laneAge, gateAge), 0.22));
}

/**
 * Fold-down progress of the two one-way rose gates (0 standing upright in step 1, 0 -> 1 over 0.35 s when step 2 begins).
 * Keeps the gates visibly folding away rather than vanishing in a single frame.
 */
export function gateFold(view: Belle): number {
  if (view.on('thornL') || view.on('thornR')) return 0;
  if (view.step === 2 && view.told < 0) return smooth(view.since / 0.35);
  return 1;
}

/** Smooth scale-down of the floor spindle when step 2 turns it off (0 full, 1 gone in 0.3 s). */
export function spindleFade(view: Belle): number {
  if (view.on('spindle')) return 0;
  if (view.step === 2 && view.told < 0) return smooth(view.since / 0.3);
  return 1;
}

/** Whether a rose lane goal (`roseL` or `roseR`) has been crossed in step 1 (or any later step). */
export const roseCrossed = (view: Belle, side: 'L' | 'R'): boolean => (
  view.told >= 0 || view.step > 1 || (view.step === 1 && view.left(side === 'L' ? 'roseL' : 'roseR') === 0)
);

/**
 * How open each of the seven briar-hedge roses behind the arch is (0 tight bud in blue sleep, 1 full crimson-blush bloom).
 * Opens rose by rose across step 1 (outer pair on entry, left pair on `roseL`, right pair on `roseR`, crown rose when both are crossed).
 */
export function hedgeBloom(view: Belle, index: number): number {
  if (view.told >= 0 || view.step >= 2) return 1;
  if (view.step === 0) return 0.12;
  const stage = HEDGE_ROSES[index][3];
  const lDone = roseCrossed(view, 'L');
  const rDone = roseCrossed(view, 'R');
  if (stage === 0) return 0.12 + 0.88 * smooth(view.since / 0.55);
  if (stage === 1 || stage === 2) {
    if (!lDone) return 0.28 + 0.18 * smooth(view.since / 0.6);
    const t = view.reached?.('roseL') ?? view.age('roseL');
    return 0.46 + 0.54 * smooth((t - (stage === 2 ? 0.12 : 0)) / 0.45);
  }
  if (stage === 3 || stage === 4) {
    if (!rDone) return 0.28 + 0.18 * smooth(view.since / 0.6);
    const t = view.reached?.('roseR') ?? view.age('roseR');
    return 0.46 + 0.54 * smooth((t - (stage === 4 ? 0.12 : 0)) / 0.45);
  }
  // Crown rose (stage 5): swells as each gap is crossed and blooms fully when both are open.
  const both = (lDone ? 0.45 : 0) + (rDone ? 0.45 : 0);
  return 0.18 + both;
}

/** Whether a court animal spot (`horse`, `hound`, `dove`) has been found in step 2 (or later). */
export const courtFound = (view: Belle, id: CourtId): boolean => (
  view.told >= 0 || view.step > 2 || (view.step === 2 && view.left(id) === 0)
);

/** How many of the three sleeping-court spots have been found (0..3). */
export function courtCount(view: Belle): number {
  return (courtFound(view, 'horse') ? 1 : 0) + (courtFound(view, 'hound') ? 1 : 0) + (courtFound(view, 'dove') ? 1 : 0);
}

/**
 * Castle awakening on `told` (0 asleep until told, 1 fully awake in 0.6 s).
 * Drives the three castle shutters opening and the doves lifting their heads 0.25 units in 0.6 s (keeping animals asleep until told).
 */
export const wakeReveal = (view: Belle) => (view.told >= 0 ? smooth(view.told / 0.6) : 0);
export const doveHeadLift = (view: Belle) => 0.25 * wakeReveal(view);

/** Wooden spinning wheel spin angle on right kickback hit. */
export const wheelSpin = (view: Belle) => arch(left(view.age('wheel'), 0.55)) * 2.4;

/** Active goal cue across all four chapters so the next shot reads at once in both upright and wide views. */
export type WantedCue = 'key' | 'spindle' | 'roseL' | 'roseR' | 'horse' | 'hound' | 'dove' | 'west' | 'tower' | null;
export const CUES = {
  key: { at: KEY, lift: 1.48 },
  spindle: { at: SPINDLE, lift: 1.15 },
  roseL: { at: THORN_L_MID, lift: 1.32 },
  roseR: { at: THORN_R_MID, lift: 1.32 },
  horse: { at: HORSE, lift: 1.15 },
  hound: { at: HOUND, lift: 1.15 },
  dove: { at: DOVE, lift: 1.15 },
  west: { at: WEST_LANE, lift: 1.28 },
  tower: { at: TOWER_MOUTH, lift: 1.35 },
} satisfies Record<NonNullable<WantedCue>, { at: Place; lift: number }>;

export function wantedCue(view: Belle): WantedCue {
  if (view.told >= 0) return null;
  if (view.step === 0) {
    if (view.left('key') > 0) return 'key';
    if (view.left('spindle') > 0) return 'spindle';
    return null;
  }
  if (view.step === 1) {
    if (view.left('roseL') > 0) return 'roseL';
    if (view.left('roseR') > 0) return 'roseR';
    return null;
  }
  if (view.step === 2) {
    if (view.left('horse') > 0) return 'horse';
    if (view.left('hound') > 0) return 'hound';
    if (view.left('dove') > 0) return 'dove';
    return null;
  }
  if (view.step === 3) {
    if (view.left('west') > 0) return 'west';
    if (view.left('tower') > 0) return 'tower';
    return null;
  }
  return null;
}

/** Sky palette from blue century of sleep through rose-bloom dusk and dawn to radiant gold morning on `told`. */
export const SKIES = [
  ['112034', '243c54', '586174'],
  ['1a2338', '423854', '9c4e64'],
  ['1d3048', '4b5c72', 'c98c6e'],
  ['26415a', '6c7c88', 'e6b472'],
  ['355874', '889c94', 'f3c689'],
] as const;
