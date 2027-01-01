/**
 * Where the story of The Jungle Book is at each moment: Kaa turning his head left or right after each ride, the four monkeys who catch the ball and
 * throw it on, the three wolves on Council Rock, the closing lotus petals, the three ordered Red Flower torches, and Shere Khan stepping back by
 * 0.5 at each hit (at every pace) before leaping over the far wall when told. Both views read from here so 3D and 2D stay in sync.
 */
import { lerp } from '../kit';
import { arch, left, smooth } from '../motion';
import { BALL, LEVELS } from '../physics';
import table, { CATCH, GIVE, HOLD, THROW } from '../tables/jungle-book';
import type { Place } from '../tables/types';
import type { TableView } from './types';

export type Jungle = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'on' | 'left' | 'riding' | 'balls'>;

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

/** The four monkeys who toss the ball, each on a column outside the rim: its place, the way it faces at rest, and the beats when it catches and lets go. */
export const MONKEYS = ([[4.03, 1.5, 0.5, -0.9], [1.07, 1.5, -0.95, 0.1], [-1.52, 1.6, -0.86, -0.1], [-3.52, 1.75, 0.16, 0.9]] as const).map(([x, y, z, turn], i) => (
  { x, y, z, turn, from: CATCH[i], to: CATCH[i] + GIVE + HOLD + THROW }));
/** Seen from the feet of a monkey: height of its shoulders, and how far they are from its middle. */
export const [SHOULDER, ACROSS] = [0.76, 0.27];
/** What a monkey does: where it faces, how far the weight of the ball bends it, the middle of its two hands, and how far they are from it. */
export interface Hands { turn: number; bent: number; x: number; y: number; z: number; wide: number }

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
  // While the monkeys have the ball there is nothing to aim at, and the next beacon would stand before the last of them.
  if (view.told >= 0 || view.riding('toss')) return null;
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

/**
 * Monkey `index` while the ball is on its way. Its hands are open where the ball will come two beats before it is there, stay on it from the catch to
 * the throw, and go on after it for a beat and a half. Before and after they hang beside its knees.
 */
export function hands(view: Jungle, index: number, out: Hands): Hands {
  const { x, y, z, turn, from, to } = MONKEYS[index];
  const beat = view.riding('toss')?.s ?? -99;
  const busy = smooth((beat - from + 10) / 8) * smooth((to + 11 - beat) / 8);
  const path = table.parts.toss.path;
  const on = Math.min(to + 1.5, Math.max(from, beat));
  const [i, t] = [Math.floor(on), on % 1];
  const at = (axis: 0 | 1 | 2) => lerp(path[i][axis], path[i + 1][axis], t);
  const [bx, bz] = [at(0), at(2)];
  const sway = view.time > 0 ? 0.05 * Math.sin(view.time * 1.9 + index * 1.7) : 0;
  out.turn = lerp(turn, Math.atan2(bx - x, bz - z), busy);
  out.bent = smooth((beat - from) / GIVE) * smooth((to - beat) / THROW);
  out.x = lerp(x + 0.36 * Math.sin(turn + sway), bx, busy);
  out.y = lerp(y + 0.34 + sway, at(1) + BALL - 0.08, busy);
  out.z = lerp(z + 0.36 * Math.cos(turn + sway), bz, busy);
  out.wide = lerp(0.36, BALL + 0.05 + 0.07 * Math.min(2, Math.max(0, from - beat, beat - to)), busy);
  return out;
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

/** The most that a ball on the floor asks, from 0 to 1. */
const asked = ({ balls }: Jungle, by: (x: number, z: number) => number) => balls.reduce((most, { x, z, rail, hole }) => (rail || hole ? most : Math.max(most, by(x, z))), 0);

/**
 * How high Shere Khan leaps, from 0 to 1, for a ball that rolls where he stands: it comes from the side or from behind, and goes under him. His plate stops those that
 * come from the front, and he stays on his paws before them.
 */
export const tigerHop = (view: Jungle) => asked(view, (bx, bz) => {
  const [x, z] = [bx - TIGER[0], bz - TIGER[1]];
  const behind = x * TIGER_BACK[0] + z * TIGER_BACK[1];
  return smooth(behind * 2 + 0.6) * smooth(1.9 - Math.abs(x * TIGER_BACK[1] - z * TIGER_BACK[0])) * smooth(3.1 + tigerStepBack(view) - behind);
});

/** How low the flames of torch `index` lie, from 0 to 1, under a ball that rolls over them. */
export const pressed = (view: Jungle, index: number) => asked(view, (x, z) => smooth(2.4 - 2 * Math.hypot(x - TORCH_PLACES[index][0], z - TORCH_PLACES[index][1])));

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
