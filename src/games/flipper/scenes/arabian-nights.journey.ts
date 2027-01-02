/**
 * Where the story of The Thousand and One Nights is at each moment: the three signs, the rock of the cave, the turquoise smoke of the lamp, the
 * flying carpet on its loop, the blinking jar and the egg of the Roc. Both views read it here, so that one can take the place of the other mid-flight.
 */
import { trackOf } from '../kit';
import { left, smooth } from '../motion';
import { LEVELS } from '../physics';
import table from '../tables/arabian-nights';
import type { Place, Point } from '../tables/types';
import type { TableView } from './types';

export type Night = Pick<TableView, 'time' | 'pace' | 'step' | 'since' | 'told' | 'age' | 'on' | 'left' | 'riding'>;

/** Seconds that the carpet needs to fly back empty to the terrace. */
const BACK = 2.4;

/** Where the lamp, the monkey, the cave and the egg stand on the table. */
export const LAMP: Place = [-4.58, 11.98];
export const MONKEY: Place = [3.84, 11.82];
export const CAVE: Place = [-1.35, 4.25];
export const EGG: Place = [-2.75, 9.9];
export const JARS = ['jar1', 'jar2', 'jar3'] as const;
/** Three palace towers behind the arch, one for each exit of the carpet: x, y, z. */
export const TOWERS: readonly [number, number, number][] = [[-3.15, 0, -0.8], [-0.3, 0, -1.65], [3.05, 0, -0.95]];

/** The flight loop of the carpet, from the terrace over the domes to the three towers. */
export const CARPET = trackOf(table.parts.carpet.path as readonly Point[]);

/** Distance along `CARPET`: directly under the carried ball, then back to the terrace without a jump. */
export function flown(view: Night): number {
  const ball = view.riding('carpet');
  return CARPET.long * (ball ? ball.s / ball.rail!.len : 1 - smooth(view.age('carpet') / BACK));
}

/** How far the carpet is unrolled on the terrace, from 0.38 (rolled at rest) to 1 (ready, flying, or before a ball that climbs to it). */
export const unrolled = (view: Night) => (
  view.riding('carpet') || view.told >= 0 || view.step > 2 ? 1
    : 0.38 + 0.62 * smooth(Math.max(flown(view), view.step === 2 ? view.since / 0.8 : 0, (view.riding('terrace')?.s ?? 0) / 6))
);

/** Index (0..2) of the tower that the carpet step currently asks for, or -1 outside that step. */
export function wantedTower(view: Night): number {
  if (view.told >= 0 || view.step !== 2) return -1;
  if (view.left('tower2') > 0) return 1;
  if (view.left('tower1') > 0) return 0;
  if (view.left('tower3') > 0) return 2;
  return -1;
}

/** How many of the three ordered signs (`moon`, `star`, `sun`) are lit, from 0 to 3. */
export const signs = (view: Night) => (
  view.told >= 0 || view.step > 0 ? 3 : 3 - (view.left('moon') > 0 ? 1 : 0) - (view.left('star') > 0 ? 1 : 0) - (view.left('sun') > 0 ? 1 : 0)
);

/** How far the rock slab before the cave has slid up, from 0 to 1 in 700 ms. */
export const opened = (view: Night) => (view.on('rock') ? 0 : smooth(view.age('rock') / 0.7));

/** Small tremble of the rock right after the three signs are completed (400 ms). */
export const shiver = (view: Night) => (
  view.step === 1 && view.told < 0 && view.since < 0.4 ? Math.sin(view.since * 60) * left(view.since, 0.4) : 0
);

/** Turquoise smoke rising from the lamp when rubbed or as step 2 ends. */
export const smoke = (view: Night) => Math.max(
  left(view.age('lamp'), 1.6),
  view.step === 2 && view.told < 0 ? left(view.since, 2.2) : 0,
);

/** How open the peeking eyes in the middle oil jar are: 0 hidden/closed, 1 wide open. */
export function blink(time: number, hitAge: number): number {
  const hit = left(hitAge, 0.6);
  if (time === 0) return hit;
  const phase = time % 4.6;
  const peek = phase < 2.2 ? smooth(phase / 0.35) * smooth((2.2 - phase) / 0.35) : 0;
  // A quick blink right in the middle of the peek.
  const wink = phase > 0.98 && phase < 1.16 ? 0.1 : 1;
  return Math.max(hit, peek * wink);
}

const eggGoal = table.story[3].goals[0];
const EGG_COUNTS = ('count' in eggGoal && Array.isArray(eggGoal.count) ? eggGoal.count : [2, 3, 4]) as readonly [number, number, number];
const eggTotal = (pace: number) => (
  pace < (LEVELS.calm.pace + LEVELS.classic.pace) / 2 ? EGG_COUNTS[0]
    : pace > (LEVELS.classic.pace + LEVELS.quick.pace) / 2 ? EGG_COUNTS[2]
    : EGG_COUNTS[1]
);

/** Cracks of light on the Roc's egg during step 4, from 0 to 3. */
export function cracks(view: Night): number {
  if (view.told >= 0) return 3;
  if (view.step < 3) return 0;
  return Math.min(3, Math.max(0, eggTotal(view.pace) - view.left('egg')));
}

/** Opening of the egg shell and appearance of the Roc chick once the story is told. */
export const hatched = (view: Night) => (view.told >= 0 ? smooth(view.told / 0.65) : 0);

/** Progress (0 to 1) of the giant Roc wing shadow sweeping over the table in 700 ms when told; -1 otherwise. */
export const wing = (view: Night) => (view.told >= 0 && view.told < 0.7 ? view.told / 0.7 : -1);

/** The sky of each hour of the night, from top to horizon: twilight, cave, starlit carpet, silver moonrise, dawn of night 1002. */
export const SKIES = [
  ['1a1842', '342c66', '784c74'],
  ['1a143a', '3b265a', '8a4f66'],
  ['121c4a', '273a76', '5e6292'],
  ['16244f', '324d82', '7e88ad'],
  ['2a2256', '6c4578', 'c98774'],
] as const;
