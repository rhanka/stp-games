/**
 * Shared live story state for Hansel and Gretel across 3D and 2D: the two wafer roof leaves opening 70° in 0.35 s, the iron cage lifting 0.85
 * on the second lock, the white duck gliding across the moonlit stream to carry each child once, the two crossing notches, and the second
 * footprint settling beside the first under Father's lit home window in 0.6 s when told. Both views read from here so 3D and 2D stay in sync.
 */
import { lerp } from '../kit';
import { arch, left, smooth } from '../motion';
import type { Ball } from '../physics';
import table from '../tables/hansel-and-gretel';
import type { Place } from '../tables/types';
import type { TableView } from './types';

export type Hansel = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'on' | 'left' | 'riding'>
  & Partial<Pick<TableView, 'reached'>>;

/** Key playfield coordinates shared by 3D and 2D. */
export const CRUMB: Place = [-4.58, 11.98];
export const BIRD: Place = [3.84, 11.82];
export const CRUST_MID: Place = [(-2.95 + -0.97) / 2, (9.35 + 8.6) / 2];
export const CRUST_ANGLE = Math.atan2(9.35 - 8.6, -0.97 - -2.95);
export const CRUST_LEN = Math.hypot(-0.97 - -2.95, 8.6 - 9.35);
export const HOUSE: Place = [-1.97, 8.2];
export const BOLT_MID: Place = [(-1.95 + 0.05) / 2, (5.94 + 5.55) / 2];
export const BOLT_ANGLE = Math.atan2(5.94 - 5.55, 0.05 - -1.95);
export const BOLT_LEN = Math.hypot(0.05 - -1.95, 5.55 - 5.94);
export const STALL: Place = [-0.95, 4.91];
export const WEST_LANE: Place = [-4.5, 6.4];
export const DUCK_MOUTH: Place = [1.62, 8.8];
export const NUTS = ['a', 'b', 'c'] as const;
export const NUT_PLACES: readonly Place[] = NUTS.map((id) => table.parts[id].at);

/** Behind-the-arch diorama coordinates (all strictly z <= -0.82, clear of playfield rails and balls). */
export const GABLE_AT: Place = [0, -2.55];
export const FATHER_AT: Place = [-4.15, -2.15];
export const DUCK_BANK: Place = [3.25, -0.82];
export const DUCK_HOME: Place = [-2.55, -0.82];

/** Two crossing progress notches (one per child: west lane and duck ramp) drawn in both views. */
export const STREAM_MARKS: readonly Place[] = [-0.72, -0.08].map((x): Place => [x, 15.6]);
export const MARK_INDICES = [0, 1] as const;

/**
 * How open the wafer roof leaves are (0 closed, 1 open 70° in 0.35 s).
 * Opens as soon as `crust` is unlocked (exposing `house`) and stays open through the house & cage chapters.
 */
export function roofOpen(view: Hansel): number {
  if (view.on('crust')) return 0;
  return smooth(view.age('crust') / 0.35);
}

/**
 * How high the iron cage has lifted on the second lock (0 down, 1 lifted 0.85 units in 0.35 s).
 * Closed during step 2 until `bolt` opens to expose `stall`, then lifts cleanly away.
 */
export function cageLift(view: Hansel): number {
  if (view.step < 2 && view.told < 0) return 0;
  if (view.on('bolt')) return 0;
  return smooth(view.age('bolt') / 0.35);
}

/**
 * How far a one-way door stands open, from 0 to 1, for a ball that comes from behind: it opens before the ball is there, and closes once it is out. A ball from
 * the front finds it closed.
 */
export function wayOut([x0, z0]: Place, angle: number, long: number) {
  let out: Ball | null = null;
  let open = 0;
  let last = 0;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  /** How far before the door, towards the player. */
  const beyond = ({ x, z }: Ball) => (x - x0) * sin + (z - z0) * cos;
  return ({ balls, time }: Pick<TableView, 'balls' | 'time'>): number => {
    if (out && (!out.live || out.rail || out.hole || Math.abs(beyond(out)) > 1.3)) out = null;
    for (const b of balls) {
      const far = beyond(b);
      if (!b.rail && !b.hole && far < 0 && far > -1.3 && Math.abs((b.x - x0) * cos - (b.z - z0) * sin) < long / 2) out = b;
    }
    open = out ? Math.max(open, smooth((beyond(out) + 1.3) / 0.7)) : Math.max(0, open - (time > last ? (time - last) * 5 : 1));
    last = time;
    return open;
  };
}

/** How many of the two children have crossed the stream in step 4 (0, 1, or 2; 2 once told). */
export function crossedCount(view: Hansel): number {
  if (view.told >= 0) return 2;
  if (view.step < 3) return 0;
  return (view.left('west') === 0 ? 1 : 0) + (view.left('duck') === 0 ? 1 : 0);
}

/** Whether each crossing notch is filled (`[westDone, duckDone]`). */
export const childCrossed = (view: Hansel, index: 0 | 1): boolean => (
  view.told >= 0 || (view.step === 3 && view.left(index === 0 ? 'west' : 'duck') === 0)
);

/**
 * White duck position `(x, z, heading)` gliding behind the arch on the moonlit stream.
 * Rests near the right bank during steps 0–2, glides to mid-stream on step 3 / first crossing, rides across when a ball climbs `duck`,
 * and settles near Father's cottage once both children cross!
 */
export function duckPose(view: Hansel, out: [number, number, number]): [number, number, number] {
  let share = 0.14;
  if (view.step === 3) {
    const west = childCrossed(view, 0) ? smooth((view.reached?.('west') ?? view.age('west')) / 0.7) : 0;
    const complete = childCrossed(view, 1);
    const riding = complete ? undefined : view.riding('duck');
    const duck = complete ? 1 : riding ? Math.min(1, riding.s / riding.rail!.len) : 0;
    // The first crossing reaches midstream. Each contribution carries through its goal event, in either order.
    share += 0.4 * (west + duck) + 0.06 * west * duck;
  }
  out[0] = lerp(DUCK_BANK[0], DUCK_HOME[0], share);
  out[1] = DUCK_BANK[1] - 0.14 * Math.sin(Math.PI * share);
  // Angled 3/4 toward the player-left so the snow-white silhouette and bright orange bill read immediately.
  out[2] = -Math.PI / 2 + 0.56 + 0.12 * Math.cos(Math.PI * share);
  return out;
}

/** Homecoming settle (0 to 1 in 0.6 s on `told`): second footprint settles beside the first under Father's lit window. */
export const homeSettle = (view: Hansel) => (view.told >= 0 ? smooth(view.told / 0.6) : 0);

/** Active goal cue across all four steps so the player reads the exact next shot at a glance (upright and wide). */
export type WantedCue = 'crumb' | 'crust' | 'house' | 'bolt' | 'stall' | 'west' | 'duck' | null;
export const CUES = {
  crumb: { at: CRUMB, lift: 1.48 },
  crust: { at: CRUST_MID, lift: 1.25 },
  house: { at: HOUSE, lift: 1.15 },
  bolt: { at: BOLT_MID, lift: 1.28 },
  stall: { at: STALL, lift: 1.18 },
  west: { at: WEST_LANE, lift: 1.28 },
  duck: { at: DUCK_MOUTH, lift: 1.35 },
} satisfies Record<NonNullable<WantedCue>, { at: Place; lift: number }>;
export function wantedCue(view: Hansel): WantedCue {
  if (view.told >= 0) return null;
  if (view.step === 0) return view.left('crumb') > 0 ? 'crumb' : null;
  if (view.step === 1) {
    if (view.left('crust') > 0) return 'crust';
    if (view.left('house') > 0) return 'house';
    return null;
  }
  if (view.step === 2) {
    if (view.left('bolt') > 0) return 'bolt';
    if (view.left('stall') > 0) return 'stall';
    return null;
  }
  if (view.step === 3) {
    if (view.left('west') > 0) return 'west';
    if (view.left('duck') > 0) return 'duck';
    return null;
  }
  return null;
}

/** Songbird wing flutter after kicking the ball back on the right side. */
export const birdFlutter = (view: Hansel) => arch(left(view.age('bird'), 0.42));

/** Woodland night-to-dawn skies across the four steps and Father's warm lantern dawn once told. */
export const SKIES = [
  ['0c1f24', '1e4544', '5b6e5c'],
  ['13252a', '2f4f4a', '9c6c46'],
  ['0d1c24', '213b42', '6d5948'],
  ['0e2330', '224a5e', '7fa8a8'],
  ['182d36', '4a6054', 'e5b868'],
] as const;
