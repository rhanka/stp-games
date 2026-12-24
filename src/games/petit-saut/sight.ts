/**
 * What the camera of a round shows, in metres from the hero. Upright, the picture is as narrow as the path. On a screen held flat, the same
 * number of rows ahead is seen from nearer, the path is as wide as the buttons on both sides allow, and the land goes on to the edges.
 */
import { COLUMNS } from './rules';

export const MIDDLE = (COLUMNS - 1) / 2;
const DEGREES = Math.PI / 180;
export const FOV = 35 * DEGREES;
/** From twice as far through a lens half as wide: the cubes hardly get smaller with the distance, and their edges stay parallel. */
export const LONG_FOV = 18 * DEGREES;

export interface Sight {
  readonly pitch: number;
  readonly fov: number;
  /** From the eye to the target, and from the hero to the target. */
  readonly distance: number;
  readonly lead: number;
  /** From the eye to the row of the hero, along the axis of the camera. */
  readonly depth: number;
  /** Metres on each side of the axis that are in the box, for one metre along it. */
  readonly spread: number;
  readonly wide: boolean;
}

const sightOf = (pitch: number, fov: number, distance: number, lead: number, aspect: number, wide: boolean): Sight =>
  ({ pitch, fov, distance, lead, depth: distance - lead * Math.cos(pitch), spread: Math.tan(fov / 2) * aspect, wide });

/** Of the upright box: the part of the scene is `width` x `height`. The row of the hero is as wide through both lenses. */
export function uprightSight(width: number, height: number, fov = FOV): Sight {
  const [pitch, lead] = [53 * DEGREES, 3.1];
  const near = lead * Math.cos(pitch);
  return sightOf(pitch, fov, near + ((21.4 - near) * Math.tan(FOV / 2)) / Math.tan(fov / 2), lead, width / height, false);
}

/** Around the hero, in degrees: how far the camera stands to the right of the way ahead. The tests hold 0 and 17. */
export const SLANT = 0;

/** Nearer and higher: the world goes on to the edges of the screen of a phone. */
export const nearSight = (width: number, height: number): Sight => sightOf(58 * DEGREES, LONG_FOV, 29, 2.3, width / height, false);

/** Rows ahead of the hero at the top edge of a box, and behind it at the bottom one. */
export function rowsIn({ pitch, fov, distance, lead }: Sight): { ahead: number; behind: number } {
  const [high, away] = [distance * Math.sin(pitch), distance * Math.cos(pitch) - lead];
  return { ahead: high / Math.tan(pitch - fov / 2) - away, behind: away - high / Math.tan(pitch + fov / 2) };
}

/** Rows behind the hero in a wide box: one hop back is always seen, with what stands beyond it. */
const BEHIND = 2.2;
/** Lower than the first one, things would hide the row behind them. Higher than the last one, the hero would be too small. */
const PITCHES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62];

/**
 * The lowest camera, so the nearest one, that shows `ahead` rows and leaves `side` units free on both sides of the path at the bottom of
 * the box, for the buttons.
 */
export function wideSight(width: number, height: number, ahead: number, side: number, fov = FOV): Sight {
  let best!: Sight;
  for (const degrees of PITCHES) {
    const pitch = degrees * DEGREES;
    const [top, bottom] = [1 / Math.tan(pitch - fov / 2), 1 / Math.tan(pitch + fov / 2)];
    const high = (ahead + BEHIND) / (top - bottom);
    const away = BEHIND + high * bottom;
    best = sightOf(pitch, fov, high / Math.sin(pitch), high / Math.tan(pitch) - away, width / height, true);
    if ((COLUMNS / 2 / halfWidth(best, -BEHIND)) * (width / 2) <= width / 2 - side) break;
  }
  return best;
}

/** Metres in the box on each side of the axis, on the ground of a row that is `ahead` of the hero. */
export const halfWidth = ({ depth, pitch, spread }: Sight, ahead: number): number => (depth + ahead * Math.cos(pitch)) * spread;

/** The same depth of mist on the same row: `metres` from the eye of the upright camera, for the one of `sight`. */
export const fogIn = (sight: Sight, upright: Sight, metres: number): number =>
  sight.depth + ((metres - upright.depth) * Math.cos(sight.pitch)) / Math.cos(upright.pitch);

/**
 * Where the land begins on both sides of the path, in metres from its middle, on a wide box: what moves comes out of it there. An upright
 * phone shows as much of the row of the hero, on the side where it stands: a wider picture never tells more of what comes.
 */
export const BANK = 5.05;
