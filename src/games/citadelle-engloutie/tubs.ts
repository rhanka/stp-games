/** Two tubs on one chain: the heavier one goes down, and the other one goes up as much. They are floors, and who stands on one counts. The rule alone: no room has them yet. */
import { clamp, DT } from '../../platform/maths';

/** `travel`: metres from the lowest place of a tub to its highest one. `speed`: the most that they do in a second. `body`: what she weighs, in tiles of water. */
export interface Tubs { readonly travel: number; readonly speed: number; readonly body: number }
/** On the first tub, on the second one, or on neither. */
export type Rider = 0 | 1 | null;

/**
 * One step: how high the first tub is now; the second one is at `travel` less that. A small difference moves them slowly, so that they slow down before they turn back, and
 * an equal weight stops them where they are. The height never changes a weight: without a hand on the wheel or a foot on a tub, they go one way, then rest.
 */
export function stepTubs({ travel, speed, body }: Tubs, high: number, [first, second]: readonly number[], rider: Rider): number {
  const more = second + (rider === 1 ? body : 0) - first - (rider === 0 ? body : 0);
  return clamp(high + clamp(more, -1, 1) * speed * DT, 0, travel);
}
