/**
 * Where the player looks, for both views. The kart stays at the same place on the screen and the world turns around it, at a
 * limited speed, without any roll. A second, calmer eye serves reduced motion: it follows the road and not the hands.
 */
import type { Kart, Race } from './rules';
import { ahead, clamp, wrap } from './track';

export interface Eye {
  x: number;
  z: number;
  /** Direction of the look, as a heading. */
  yaw: number;
  /** Speed of the turn, in radians per second. */
  turn: number;
}

interface EyeRules {
  /** Share of the heading of the kart, the rest being the road. */
  hands: number;
  /** Metres ahead at which the road is read. */
  ahead: number;
  /** Largest speed of the turn, in radians per second, and how fast it gets there. */
  fastest: number;
  ease: number;
}

export const LIVELY: EyeRules = { hands: 0.45, ahead: 7, fastest: 1.5, ease: 6 };
export const CALM: EyeRules = { hands: 0, ahead: 10, fastest: 1.2, ease: 3 };

export const createEye = (kart: Kart): Eye => ({ x: kart.x, z: kart.z, yaw: kart.heading, turn: 0 });

/** Follows the player, once per step of the rules. */
export function followKart(eye: Eye, race: Race, rules: EyeRules, dt: number): void {
  const kart = race.karts[0];
  eye.x = kart.x;
  eye.z = kart.z;
  const { heading } = race.track;
  const here = heading[kart.at];
  const next = here + wrap(heading[ahead(race.track, kart.at, rules.ahead)] - here);
  const goal = next + wrap(kart.heading - here) * rules.hands;
  const wanted = clamp(wrap(goal - eye.yaw) * 4, -rules.fastest, rules.fastest);
  eye.turn += (wanted - eye.turn) * (1 - Math.exp(-rules.ease * dt));
  eye.yaw = wrap(eye.yaw + eye.turn * dt);
}
