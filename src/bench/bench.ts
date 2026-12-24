/** The things of a bench as they are in space: which face is seen, and where the hand goes. src/narrative/ says what can be done with them. */
import type { Mood } from '../gl3d/moods';
import type { Lamp, Renderer3D, Vec3 } from '../gl3d/types';

export interface Thing {
  /** Half its width and depth, and its height: what stays on the screen. */
  readonly size: Vec3;
  /** Where each step is touched. */
  readonly at: Readonly<Record<string, Vec3>>;
  /** How far from above the four sides are seen, in radians. */
  readonly tilt?: number;
}

export interface BenchLook {
  readonly mood: Mood;
  readonly things: Readonly<Record<string, Thing>>;
  /** Where each part is, from 0 to 1, by what the player has done: it glides there. */
  places(has: (id: string) => boolean): readonly number[];
  draw(r3: Renderer3D, thing: string, places: readonly number[]): void;
  lamps(thing: string, places: readonly number[]): readonly Lamp[];
}

/** The front, the right side, the back, the left side, then the top. */
export const TOP = 4;
/** Where the eye goes for a face: a little aside of the front and of the back, which shows that they have a thickness. */
export const eyeAt = ({ tilt = 0.34 }: Thing, face: number): { yaw: number; pitch: number } =>
  (face === TOP ? { yaw: 0.2, pitch: 1.15 } : { yaw: (face * Math.PI) / 2 + (face % 2 ? 0 : 0.2), pitch: tilt });

/** The next face: 1 to the right, -1 to the left, as the eye goes around. From above, it goes back to the front. */
export const turned = (face: number, by: number): number => (face === TOP ? 0 : (face + by + TOP) % TOP);

/** The face that an eye at this yaw and pitch sees best. */
export const faceAt = (yaw: number, pitch: number): number => (pitch > 0.98 ? TOP : ((Math.round((yaw / Math.PI) * 2) % TOP) + TOP) % TOP);
