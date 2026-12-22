/**
 * The tracks, as data only. To add one: a new entry here and its name in `texts.ts`. The tests check that it can be driven:
 * no bend too tight, no part too close to another, a lap of a reasonable length.
 */

export type Scenery = 'garden' | 'beach' | 'mountain';

export interface TrackData {
  /**
   * Middle of the road in metres, as a closed loop driven in this order; the start line is on the first point.
   * x goes to the right and z towards the viewer, as in the 3D layer. A smooth curve passes close to every point.
   */
  points: readonly (readonly [x: number, z: number])[];
  /** Half of the width of the road, in metres. */
  half: number;
  /** Rows of lanterns: where on the lap, from 0 to 1, and how many side by side. */
  lanterns: readonly (readonly [at: number, count: number])[];
  scenery: Scenery;
}

export const TRACKS = {
  /** Wide and round, between the giant vegetables. */
  potager: {
    points: [
      [0, 0], [0, -32], [8, -62], [34, -78], [62, -68], [74, -40], [60, -14], [56, 14], [72, 42], [58, 70], [28, 72], [6, 50],
      [0, 26],
    ],
    half: 5.4,
    lanterns: [[0.14, 4], [0.4, 3], [0.64, 4], [0.86, 3]],
    scenery: 'garden',
  },
  /** A long bay, then a string of soft bends between the dunes. */
  plage: {
    points: [
      [0, 0], [-2, -34], [-20, -62], [-14, -94], [16, -108], [48, -98], [62, -70], [52, -42], [64, -14], [92, 4], [94, 36],
      [66, 52], [34, 44], [8, 34],
    ],
    half: 4.9,
    lanterns: [[0.12, 3], [0.33, 4], [0.56, 3], [0.8, 4]],
    scenery: 'beach',
  },
  /** A climb of hairpins, narrower, that comes down along the firs. */
  montagne: {
    points: [
      [0, 0], [0, -30], [14, -54], [42, -56], [56, -78], [42, -102], [10, -104], [-22, -98], [-46, -108], [-68, -90], [-62, -64],
      [-36, -50], [-32, -24], [-54, -6], [-58, 24], [-34, 42], [-8, 30],
    ],
    half: 4.6,
    lanterns: [[0.1, 3], [0.3, 3], [0.52, 4], [0.77, 3]],
    scenery: 'mountain',
  },
} satisfies Record<string, TrackData>;

export type TrackId = keyof typeof TRACKS;
export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];
