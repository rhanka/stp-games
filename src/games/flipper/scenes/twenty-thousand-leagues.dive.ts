/** How deep the second table is at each moment. Both views read it here, so that one can take the place of the other in the middle of the dive. */
import { lerp, RAD } from '../kit';
import { smooth } from '../motion';
import type { TableView } from './types';

export type Dive = Pick<TableView, 'time' | 'step' | 'told' | 'on' | 'left' | 'riding'>;

/** Seconds: from the hatch to the deep, and back to the light. */
const [DOWN, UP] = [2.6, 1.6];

/** What a ride brings little by little; at once with reduced motion, where the time of the view stands still. */
export const aboard = ({ time }: Dive, share: number) => (time === 0 ? 1 : smooth(share));
/** From 0 to 1: it goes down with the ball in the salon, once the monster was found, and comes up at the end. */
export function depth(view: Dive): number {
  if (view.told >= 0) return 1 - smooth(view.told / UP);
  if (view.step > 0) return 1;
  const ball = view.left('plates') === 0 ? view.riding('salon') : undefined;
  return ball ? aboard(view, ball.wait / DOWN) : 0;
}
/** Angle of the needle of the gauge: the lagoon, the wonders, then deeper; mad in the whirlpool. */
export const needle = (view: Dive) => (225 - 270 * lerp(0.12, view.step === 1 ? 0.62 : 0.9, depth(view))) * RAD + (view.on('swirl') ? 0.25 * Math.sin(view.time * 5) : 0);
