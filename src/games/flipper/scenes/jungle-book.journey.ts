/**
 * Where the story of The Jungle Book is at each moment: Kaa turning his head left or right after each ride, the four monkeys swinging along the
 * aerial toss, the three wolves on Council Rock, the closing lotus petals, the three ordered Red Flower torches, and Shere Khan stepping back by
 * 0.5 at each hit (at every pace) before leaping over the far wall when told. Both views read from here so 3D and 2D stay in sync.
 */
import { trackOf } from '../kit';
import { arch, left, smooth } from '../motion';
import { LEVELS } from '../physics';
import table from '../tables/jungle-book';
import type { Place, Point } from '../tables/types';
import type { TableView } from './types';

export type Jungle = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'on' | 'left' | 'riding'>;

/** Where the fire pot, Baloo, the monkey well, Council Rock, Kaa's head and Shere Khan stand on the table. */
export const POT: Place = [-4.58, 11.98];
export const BEAR: Place = [3.84, 11.82];
export const LAIRS: Place = [2, 5.35];
export const COUNCIL: Place = [-0.9, 6.4];
export const KAA_HEAD: readonly [number, number, number] = [-2.35, 1.38, -0.28];
/** Where the beacon marks Kaa's live exit during step 2 (inside the playfield arch, legible on 26° wide low screens). */
export const KAA_LEFT_CUE: readonly [number, number, number] = [-3.65, 2.15, 2.05];
export const KAA_RIGHT_CUE: readonly [number, number, number] = [-0.2, 2.05, 1.35];
export const WOLVES = ['wolf1', 'wolf2', 'wolf3'] as const;
export const WOLF_PLACES: readonly Place[] = WOLVES.map((id) => {
  const [a, b] = table.parts[id].p;
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
});
export const LOTUSES = ['lotus1', 'lotus2', 'lotus3'] as const;
export const TORCHES = ['torch1', 'torch2', 'torch3'] as const;
export const TORCH_PLACES: readonly Place[] = [[-1.9, 10.4], [0.35, 9.2], [2, 9.6]];
/** Midpoint of Shere Khan's target plate `[[-0.4, 8.1], [0.9, 8.45]]` and unit direction straight back between Council Rock and the ruins. */
export const TIGER: Place = [0.25, 8.275];
export const TIGER_BACK: Place = [0.26, -0.966];

/** Four monkeys perched on ruined stone arches outside the playfield rim along `toss`, with the ride share where each swings. */
export const MONKEYS: readonly { readonly x: number; readonly y: number; readonly z: number; readonly turn: number; readonly at: number }[] = [
  { x: 3.85, y: 1.5, z: 0.9, turn: -1.1, at: 0.24 },
  { x: 0.2, y: 1.62, z: -1.42, turn: 0.08, at: 0.48 },
  { x: -1.95, y: 1.72, z: -0.95, turn: 0.65, at: 0.66 },
  { x: -3.65, y: 1.45, z: 0.72, turn: 1.2, at: 0.82 },
];

/** The 4.2 s aerial path of the four monkeys tossing the ball across the ruins. */
export const TOSS = trackOf(table.parts.toss.path as readonly Point[]);

/** Which exit Kaa will take now: `'kaaL'` (left) or `'kaaR'` (right), matching the active ride or live rail. */
export const kaaExit = (view: Jungle): 'kaaL' | 'kaaR' => (
  view.riding('kaaL') ? 'kaaL' : view.riding('kaaR') ? 'kaaR' : view.on('kaaL') ? 'kaaL' : 'kaaR'
);

/**
 * Where Kaa's head points: `-1` toward the left exit (`kaaL`), `+1` toward the right exit (`kaaR`).
 * After each ride he turns his head smoothly in 600 ms toward the next exit so the player can always read it before shooting.
 */
export function kaaAim(view: Jungle): number {
  const leftNow = kaaExit(view) === 'kaaL';
  const turn = smooth(view.age(leftNow ? 'kaaR' : 'kaaL') / 0.6);
  return leftNow ? 1 - 2 * turn : -1 + 2 * turn;
}

/** Whether a ball is currently sliding along Kaa (`1` left, `2` right, `0` neither). */
export const kaaRiding = (view: Jungle) => (view.riding('kaaL') ? 1 : view.riding('kaaR') ? 2 : 0);

/** Active goal needing a visible beacon across all four steps: current wolf, lairs/Kaa live exit, pot/torches, and the tiger plate. */
export type WantedCue = 'wolf1' | 'wolf2' | 'wolf3' | 'lairs' | 'kaaL' | 'kaaR' | 'pot' | 'torch1' | 'torch2' | 'torch3' | 'tiger' | null;
export function wantedCue(view: Jungle): WantedCue {
  if (view.told >= 0) return null;
  if (view.step === 0) {
    for (let i = 0; i < WOLVES.length; i++) if (view.left(WOLVES[i]) > 0) return WOLVES[i];
    return null;
  }
  if (view.step === 1) {
    if (view.left('lairs') > 0) return 'lairs';
    if (view.left('kaaL') > 0) return kaaExit(view);
    return null;
  }
  if (view.step === 2) {
    if (view.left('pot') > 0) return 'pot';
    for (let i = 0; i < TORCHES.length; i++) if (view.left(TORCHES[i]) > 0) return TORCHES[i];
    return null;
  }
  if (view.step === 3 && view.left('tiger') > 0) return 'tiger';
  return null;
}

/** Arm swing of monkey `index` (0..3): swings sharply as the tossed ball arcs past it, sways gently at rest. */
export function monkeySwing(view: Jungle, index: number): number {
  const ball = view.riding('toss');
  if (ball) {
    const share = ball.s / ball.rail!.len;
    return arch((share - (MONKEYS[index].at - 0.14)) / 0.28);
  }
  return view.time > 0 ? 0.12 * Math.sin(view.time * 1.9 + index * 1.7) : 0;
}

/** How closed a lotus bumper's petals are after a hit: 0 open, 1 closed. */
export const lotusClose = (age: number) => arch(age / 0.36);

/** Whether torch `index` (0..2) is lit: done in step 3, or burning bright through step 4 and told. */
export const torchLit = (view: Jungle, index: number) => (
  view.told >= 0 || view.step >= 3 || (view.step === 2 && view.left(TORCHES[index]) === 0)
);

/** Ignition progress of torch `index` (0..1 in 200 ms once lit). */
export const torchLight = (view: Jungle, index: number) => (
  !torchLit(view, index) ? 0 : view.step === 2 && view.told < 0 ? smooth(view.age(TORCHES[index]) / 0.2) : 1
);

/** Extra flame flare across the three torches whenever Shere Khan is driven back. */
export const torchFlare = (view: Jungle) => left(view.age('tiger'), 0.45);

const tigerGoal = table.story[3].goals[0];
const TIGER_COUNTS = ('count' in tigerGoal && Array.isArray(tigerGoal.count) ? tigerGoal.count : [2, 3, 4]) as readonly [number, number, number];
const tigerTotal = (pace: number) => (
  pace < (LEVELS.calm.pace + LEVELS.classic.pace) / 2 ? TIGER_COUNTS[0]
    : pace > (LEVELS.classic.pace + LEVELS.quick.pace) / 2 ? TIGER_COUNTS[2]
    : TIGER_COUNTS[1]
);

/** How many times Shere Khan has been driven back in step 4, right at every pace (calm 2, classic 3, quick 4). */
export function tigerHits(view: Jungle): number {
  if (view.told >= 0) return tigerTotal(view.pace);
  if (view.step < 3) return 0;
  return Math.max(0, tigerTotal(view.pace) - view.left('tiger'));
}

/** Distance (in table units) Shere Khan has stepped back: bounded to 0.5 total so he never walks far from his plate at any pace. */
export const tigerStepBack = (view: Jungle) => (0.5 * tigerHits(view)) / tigerTotal(view.pace);

/** Emergence of Shere Khan from the parted leaves when step 3 completes (0 to 1 in 500 ms). */
export const tigerEmerge = (view: Jungle) => (
  view.told >= 0 ? 1 : view.step < 3 ? 0 : smooth(view.since / 0.5)
);

/** Progress (0 to 1 in 700 ms) of Shere Khan turning and leaping over the far wall unharmed when told. */
export const tigerLeap = (view: Jungle) => (view.told >= 0 ? smooth(view.told / 0.7) : 0);

/** Wolves on Council Rock lifting their heads when the story is told. */
export const wolfCheer = (view: Jungle) => (view.told >= 0 ? smooth(view.told / 0.6) : 0);

/** Post-rain golden mist skies across the four steps and the sunlit clearing once told. */
export const SKIES = [
  ['123224', '3d6234', 'd6a446'],
  ['183c2c', '4e743c', 'e0b454'],
  ['1d2728', '6a4a2c', 'e08a38'],
  ['122024', '324230', 'ad6430'],
  ['1a4036', '5e8a48', 'efc45c'],
] as const;
