/** Where the voyage to the Moon is at each moment: the sky, the gun that loads, the Moon that comes down. Both views read it here, so that one can take the place of the other at any time. */
import { hour, left, smooth } from '../motion';
import type { Place } from '../tables/types';
import type { TableView } from './types';

export type Voyage = Pick<TableView, 'time' | 'step' | 'since' | 'told' | 'on' | 'age' | 'riding' | 'ball' | 'left'>;

export const FORGES = ['forge1', 'forge2', 'forge3', 'forge4'] as const;
export const GLOBES = ['globe1', 'globe2', 'globe3'] as const;
export const CRATERS = ['crater1', 'crater2', 'crater3'] as const;

/** The Moon over the table, where the ball plays on it: the middle of its floor, how high that floor is, and its radius. */
export const MOON = { x: 0, y: 2.6, z: 3, r: 3.35 } as const;
/** How far it has come down, from 0 in the sky to 1: during the flight of the ball, then up again behind it. */
export function moonDown(view: Voyage): number {
  const flight = view.riding('flight');
  if (flight) return view.time === 0 ? 1 : smooth(flight.s / (0.62 * flight.rail!.len));
  const back = view.riding('fall');
  if (back) return view.time === 0 ? 0 : 1 - smooth((back.s - 0.6) / (0.45 * back.rail!.len));
  const ball = view.ball();
  return ball && ball.floor === 1 && !ball.rail ? 1 : 0;
}
/** The rings of the gun that are lit while it holds the ball, from the bottom: 0 to 3. */
export function rings(view: Voyage): number {
  const ball = view.ball();
  if (ball?.hole?.part.id !== 'gun') return 0;
  return Math.min(3, 1 + Math.floor(3 * (1 - ball.wait / (ball.hole.part.def.hold ?? 1)) + 1e-6));
}
/** The fire at its mouth, from 1 when the ball leaves, over the first units of its way. */
export function blast(view: Voyage): number {
  const ball = view.riding('flight');
  return ball ? left(ball.s, 5) : 0;
}
/** The metal in the grooves: a furnace that is open lets it run. The gun is hot until the end of the first step, then it cools down in two seconds. */
export const runs = (view: Voyage, forge: string) => (view.step > 0 || view.told >= 0 ? heat(view) : view.on(forge) ? 0 : smooth(view.age(forge) / 0.6));
export const heat = (view: Voyage) => (view.step === 0 ? 1 : view.step === 1 ? left(view.since, 2) : 0);
/** The telescope looks at the Moon once it has been hit as often as asked. */
export const aims = (view: Voyage) => (view.step > 1 || view.told >= 0 ? 1 : view.step === 1 && view.left('telescope') === 0 ? smooth(view.age('telescope') / 0.4) : 0);
/** The Earth rises when the three craters are touched; at the end the shell floats on the sea. */
export const earthrise = (view: Voyage) => smooth(hour(view) - 2);
export const splash = (view: Voyage) => smooth(hour(view) - 3);

/** The sky of each hour, from its top to its foot: the fires of the foundry, a clear night, space, the light of the Earth, a dawn over the sea. */
export const SKIES = [['050818', '1d1546', 'c2502c'], ['040a24', '12336e', '3f93b8'], ['03030f', '1a0d48', '6a34a0'], ['051030', '0f4c80', '56c4d6'], ['16285e', 'c05a80', 'ffc47c']] as const;
/** Craters that are only painted on the Moon: place from its middle, radius. */
export const MARKS: readonly (readonly [...Place, number])[] = [[-2.3, 0.4, 0.42], [2.35, 0.7, 0.36], [-0.7, 1.7, 0.3], [0.9, 1.5, 0.44], [0.2, -2.3, 0.5], [-1.1, -0.1, 0.2], [2.1, -1.5, 0.3], [-2.2, -1.2, 0.26], [0.75, 0.2, 0.17]];
