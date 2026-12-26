/** Where the story of the Nine Worlds is at each moment. Both views read it here, so that one can take the place of the other at any time. */
import { times } from '../kit';
import { hour, left, smooth } from '../motion';
import type { Place } from '../tables/types';
import type { TableView } from './types';

export type Saga = Pick<TableView, 'time' | 'step' | 'since' | 'told' | 'age' | 'riding' | 'balls'>;

/** The nine worlds, in the branches and the roots of the ash that is carved in the ice: x and z. */
export const WORLDS: readonly Place[] = [[-1.7, 17], [0.9, 17], [-1.5, 15.2], [0.7, 15.2], [-2.7, 12.1], [1.9, 12.4], [-2, 10], [1.1, 10.1], [-0.4, 8.3]];
/** How many of them are lit: two or three for each step, all at the end. */
export const lit = (now: number) => Math.floor((now * 9) / 4 + 1e-6);
/** The globes in the crown of the tree over the table, one for each world: across, up. */
export const GLOBES: readonly Place[] = times(9, (i) => [(i - 4) * 0.5, 0.75 * Math.cos((i - 4) * 0.42) + 0.5 * (i % 2)]);

/** Sleipnir goes round behind the mountains: how far across, from -1 to 1, then how much of him is seen, less where he comes and goes. */
export function gallops(time: number, into: [number, number]) {
  const u = (time * 0.13 + 0.62) % 1;
  into[0] = 2 * u - 1;
  into[1] = smooth(9 * Math.min(u, 1 - u));
  return into;
}
/** His eight legs, in two waves of four: the angle of each one. */
export const stride = (time: number, i: number) => 0.55 * Math.sin(time * 9 + (i % 4) * 0.9 + (i > 3 ? 2.6 : 0));

/** The coils of the serpent around the table: x and z. */
export const COILS: readonly Place[] = [[-6.25, 3.2], [6.35, 5], [-6.35, 7], [6.35, 9.2], [-6.35, 11], [6.35, 13.4]];
/** How high each of them is over the ice, from 0 to 1. */
export const heaves = (time: number, i: number) => 0.8 + 0.2 * Math.sin(time * 1.3 + i * 1.7);

/** The lightning, while a rune still rings. */
export const flash = (view: Saga) => left(Math.min(view.age('rune1'), view.age('rune2'), view.age('rune3')), 0.45);
export const RUNES = ['rune1', 'rune2', 'rune3'] as const;
/** The wolf throws his head back when the ball is before him. */
export const howls = (view: Saga) => left(view.age('wolf'), 1.6);
/** The colours of the rainbow light up after the first step, one after the other: how many of the seven. All of them shine once more when a ball has crossed. */
export const colored = (view: Saga) => Math.floor(7 * smooth(hour(view) * 1.2) + 1e-6);
export const shines = (view: Saga) => 0.12 + 0.5 * left(view.age('bifrost'), 1.2);
/** How far the gate at the foot of the bridge is up, from 0 to 1: before the furthest ball on it comes, until it has gone. */
export function lifts(view: Saga) {
  let far = 0;
  for (let i = 0; i < view.balls.length; i++) {
    const b = view.balls[i];
    // One is still under it: from the front nobody comes so near.
    if (!b.rail && b.x > -4.1 && b.x < -2.7 && b.z > 6.85 && b.z < 7.72) return 1;
    if (b.rail?.part.id === 'bifrost') far = Math.max(far, smooth((b.s - b.rail.len + 2.4) / 1.2));
  }
  return Math.max(far, smooth(4 * left(view.age('bifrost'), 1)));
}

/** The seven colours, from the outside. */
export const RAINBOW = ['d9534f', 'e8894a', 'f2cf5b', '62b36b', '4aa3b8', '4a6fc0', '8a5bb0'] as const;
/** The sky of each hour, from its top to its foot: northern lights, a morning, a storm, the winter, then the lights again. */
export const SKIES = [['0b1830', '1d5560', '6fc79a'], ['4a5fa0', 'd592b0', 'ffe2b0'], ['12323e', '2c6f74', 'a9d8c4'], ['0a1024', '27366b', '8fa6d8'], ['10264c', '2a9a80', 'd9a6dc']] as const;
