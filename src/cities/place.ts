/** A place as data: where things are. It has no colour and no style, and it draws nothing. `scripts/cities/` writes these files. */
import type { V } from './mason';
import type { Knot } from './path';
import type { Site } from './street';

export interface Plot {
  /** Height of its walls, in metres. */
  readonly high: number;
  /** The year when it was built, 0 when nobody knows. */
  readonly year: number;
  /** Its corners, turning so that the outside is on the right of each side. */
  readonly ring: readonly (readonly [x: number, z: number])[];
  /** For each side: 0 is never seen from the road, 1 is seen from afar, 2 has windows and shops. */
  readonly sides: readonly number[];
}
/** Something that this place alone has: its name in `monuments`, its foot, and the pieces of the circuit from where one sees it. */
export interface Landmark {
  readonly name: string; readonly x: number; readonly y: number; readonly z: number; readonly from: readonly number[];
  /** Narrow sight lines to a distant skyline may occupy only part of a piece. */
  readonly spans?: readonly (readonly number[])[];
  /** Tall façades can fill the screen even from across a river. */
  readonly detailedTo?: number;
}
export type Monument = (site: Site, foot: V) => void;

export interface Place {
  readonly id: string;
  /** To show in every game that uses the place: a duty of the licence. */
  readonly credit: string;
  /** The circuit, for the track of the game. */
  readonly knots: readonly Knot[];
  readonly plots: readonly Plot[];
  readonly landmarks: readonly Landmark[];
  readonly monuments: Readonly<Record<string, Monument>>;
  /** The most stretches that are drawn at once: fewer where one sees far and other things take their share. */
  readonly most?: number;
  /** Extra room for a full grid and race furniture in a dense city. */
  readonly reserve?: number;
  /** A place that is no town builds its own road and sides: what to draw for a stretch, in small tasks. */
  readonly build?: (site: Site) => (() => void)[];
  /** And its own horizon, in place of the towers: once for the whole place. */
  readonly far?: (site: Site) => void;
    /** For each piece of the circuit, the pieces that one sees from it. */
  readonly sees: readonly (readonly number[])[];
}

/** Metres of a piece, about: a circuit has a whole number of them. */
export const PIECE = 36;
export const piecesOf = (length: number): number => Math.round(length / PIECE);

/** What the file of a place holds: fifths of a metre, each point relative to the one before. Of a ring, only the points of the sides that are seen. */
export interface Packed {
  readonly id: string;
  /** Height, year, a digit for each side, then the ring. */
  readonly plots: readonly (readonly number[])[];
  readonly landmarks: readonly Landmark[];
  /** Ranges of pieces, by pairs: first one after this piece, then how many. */
  readonly sees: readonly (readonly number[])[];
}

function unroll(steps: readonly number[], size: number): number[][] {
  const at = new Array<number>(size).fill(0);
  return Array.from({ length: steps.length / size }, (_, i) => {
    for (let k = 0; k < size; k++) at[k] += steps[i * size + k];
    return at.map((value) => value / 5);
  });
}

export function unpack({ plots, sees, ...rest }: Packed, line: Pick<Place, 'credit' | 'knots' | 'monuments'>): Place {
  return {
    ...rest,
    ...line,
    plots: plots.map(([high, year, sides, ...ring]) => ({ high: high / 5, year, sides: [...String(sides).padStart(ring.length / 2, '0')].map(Number), ring: unroll(ring, 2) as unknown as Plot['ring'] })),
    sees: spread(sees),
  };
}

export const spread = (sees: Packed['sees']): number[][] =>
  sees.map((ranges, i) => ranges.flatMap((first, k) => (k % 2 ? [] : Array.from({ length: ranges[k + 1] }, (_, j) => (i + first + j) % sees.length))));
