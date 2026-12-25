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

/** The least distance between two places for a finger, in CSS px. */
export const LEAST = 44;
/** Moves the places of one face away from each other, until a finger can tell them apart, and keeps them in the free part of the view. View.tsx draws a line from each one to its part. */
export function apart(points: readonly (readonly number[])[], { x, y, width, height }: { x: number; y: number; width: number; height: number }): (readonly [number, number])[] {
  const all = points.map(([a, b]): [number, number] => [a, b]);
  for (let turn = 0, moved = all.length > 1; moved && turn < 200; turn++) {
    moved = false;
    for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) {
      const far = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (far >= LEAST) continue;
      moved = true;
      // A little aside of their line: else two places could stay pressed against an edge.
      const way = (far > 0.01 ? Math.atan2(q[1] - p[1], q[0] - p[0]) : 0) + 0.15;
      const push = (LEAST + 0.5 - far) / 2;
      for (const [one, side] of [[p, -1], [q, 1]] as const) {
        one[0] = Math.min(x + width, Math.max(x, one[0] + side * push * Math.cos(way)));
        one[1] = Math.min(y + height, Math.max(y, one[1] + side * push * Math.sin(way)));
      }
    }
  }
  return all;
}
