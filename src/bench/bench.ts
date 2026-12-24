/** What can be done with the things on the bench, without a picture: which face is seen, what is on it, what the hand does there. */
import type { Vec3 } from '../gl3d/types';
import type { Translated } from '../core/i18n';

type Words = Translated<string>;

export interface Face<S> {
  /** Where the eye goes, in radians: 0 is in front, a quarter turn to the right shows the right side. */
  readonly yaw: number;
  readonly pitch: number;
  readonly name: Words;
  /** What is seen there now, for who does not see it. */
  tells(state: S): Words;
}

export interface Spot<S> {
  readonly id: string;
  readonly face: number;
  readonly at: Vec3;
  readonly name: Words;
  /** Something to touch now. */
  open(state: S): boolean;
  /** What the hand does, with what is said. The same state: it was only looked at. */
  act(state: S): { readonly state: S; readonly says: Words };
}

export interface Thing<S> {
  readonly id: string;
  readonly name: Words;
  /** The faces, in the order of a turn to the right, then the one seen from above. */
  readonly faces: readonly Face<S>[];
  readonly spots: readonly Spot<S>[];
  /** Half its width and depth, and its height: what stays on the screen. */
  readonly size: Vec3;
}

export interface Held<S> { readonly state: S; readonly thing: number; readonly face: number }

export const spotsOf = <S>({ faces: _, spots }: Thing<S>, face: number, state: S) => spots.filter((spot) => spot.face === face && spot.open(state));

/** The next face: 1 to the right, -1 to the left, as the eye goes around. From above, it goes back to the front. */
export function turned<S>({ faces }: Thing<S>, face: number, by: number): number {
  const around = faces.length - 1;
  return face === around ? 0 : (face + by + around) % around;
}

/** The face that an eye at this yaw and pitch sees best. */
export function faceAt<S>({ faces }: Thing<S>, yaw: number, pitch: number): number {
  if (pitch > 0.98) return faces.length - 1;
  let best = 0;
  for (let i = 0; i < faces.length - 1; i++) if (Math.cos(yaw - faces[i].yaw) > Math.cos(yaw - faces[best].yaw)) best = i;
  return best;
}
