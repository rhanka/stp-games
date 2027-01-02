/** The place of a race: a city (src/cities), and what the race paints on its road. */
import { type City, createCity, drawCity, type Sight } from '../../cities/city';
import type { Path } from '../../cities/path';
import type { Place } from '../../cities/place';
import type { Theme } from '../../cities/theme';
import { language } from '../../core/i18n';
import type { Mood } from '../../gl3d/moods';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { drawMarks, rampAt, type RoadPaints } from './road3d';
import type { Solid } from './solid';
import { type Circuit, sideAt, type Track } from './track';

/** What each file of `parts/` gives: where, in which light, and all that the race has there alone. */
export interface Part {
  /** Optional scenery for this same track. The race already has a complete view. */
  refine?(active?: () => boolean): Promise<Part | undefined>;
  watch?(): { allow: boolean; sample(r: Renderer3D, driving: boolean): void };
  readonly place: Place;
  readonly theme: Theme;
  readonly mood: Mood;
  readonly circuit: Circuit;
  /** What the race paints on the road. */
  readonly ink: RoadPaints;
  /** What the wheels throw up at this place of the lap, or null: nothing. */
  readonly trail?: (track: Track, s: number, d: number) => Color | null;
  /** What rolls down the road once in each lap. */
  readonly danger: (solid: Solid) => void;
  /** Metres from the road to its axis, when it is round and turns as it goes. */
  readonly rolls?: number;
}

export interface World {
  readonly city: City;
  readonly mood: Mood;
  /** All that the eye sees but the machines and what lies on the road. With `warm`, more is made ready in each frame. */
  draw(r3: Renderer3D, sight: Sight, s: number, warm: boolean): void;
}

/** The road as its place counts it: what one sees from each piece is written from the first knot, not from the finish line. */
export function pathOfPlace({ circuit: { line }, length, x, z, high, half, wayX, wayZ }: Track): Path {
  const back = (values: Float64Array) => values.map((_, i) => values[(i + length - line) % length]);
  return { length, x: back(x), z: back(z), high: back(high), half: back(half), wayX: back(wayX), wayZ: back(wayZ) };
}

export function createWorld({ place, theme, mood, ink }: Part, track: Track): World {
  const { line } = track.circuit;
  const city = createCity(place, theme, line ? pathOfPlace(track) : track, { edge: (s, side) => sideAt(track, s - line, side), bare: (s) => rampAt(track, s - line, 6), language });
  return {
    city, mood,
    draw(r3, sight, s, warm) {
      drawCity(r3, city, sight, s + line, warm && !track.circuit.streets);
      drawMarks(r3, track, ink);
    },
  };
}
