import { soften } from '../../games/degringolade/track';
import { contains, type Point } from './grid';
import { loopPosition, type Alignment } from './grandLoop';
import { boundsOf, distance, expand, inRing, offset, segmentDistance, toward } from './plan';
import { circle, rectangle } from './surface';
import { toWorld, type Tile } from './tile';

const normal = ([x, z]: Point): Point => [-z, x];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const difference = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const EPSILON = 0.0001;

export interface GrandRoad extends Alignment {
  readonly sourceRoads: readonly { readonly cleabs: string; readonly street: string }[];
}

/** One row per game metre in the surveyed centreline frame. */
export type RoadMetre = readonly [x: number, z: number, left: number, right: number, offset: number, racingStation: number, street: number];
export type Closure = readonly [from: number, to: number, side: -1 | 1, startKerb: number, endKerb: number];
export const EDGE_SLOPE = 0.57;

export function assertClosures(closures: readonly Closure[], length: number): void {
  if (!Array.isArray(closures) || !closures.every((row: Closure) => Array.isArray(row) &&
      row.length === 5 && row.every(Number.isFinite) &&
      Number.isInteger(row[0]) && row[0] >= 0 && row[0] < length &&
      Number.isInteger(row[1]) && row[1] >= 0 && (row[1] < length || row[1] === row[0] + length) &&
      (row[2] === -1 || row[2] === 1) && row[3] > 0 && row[4] > 0)) {
    throw new RangeError('Invalid Paris road closures');
  }
}

export function closureSpan(from: number, to: number, length: number): number {
  return to - from === length ? length : ((to - from) % length + length) % length;
}

export function roadClosures(edges: readonly number[], survey: readonly number[], side: -1 | 1): Closure[] {
  const length = edges.length;
  const open = (i: number) => survey[i] - edges[i] > 0.55;
  const start = survey.findIndex((_, i) => !open(i));
  if (!length) return [];
  if (start < 0) return [[0, length, side, edges[0], edges[0]]];

  const closures: Closure[] = [];
  for (let step = 1, from = -1; step <= length; step++) {
    const i = (start + step) % length;
    if (open(i)) {
      if (from < 0) from = step;
    } else if (from >= 0) {
      const a = (start + from - 1) % length;
      closures.push([a, a === i ? a + length : i, side, survey[a], survey[i]]);
      from = -1;
    }
  }
  return closures;
}

export function resampleCentre(centre: readonly Point[], routeLength: number) {
  const count = centre.length;
  const gaps = centre.map((point, i) => distance(point, centre[(i + 1) % count]));
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const length = Math.round(total);
  if (!(length >= 3)) throw new Error('The surveyed centreline is too short');
  let at = 0, past = 0;
  return Array.from({ length }, (_, i) => {
    const s = i * total / length;
    while (at < count - 1 && (s > past + gaps[at] || gaps[at] === 0)) past += gaps[at++];
    const share = gaps[at] > 0 ? (s - past) / gaps[at] : 0;
    return { racingStation: (at + share) * routeLength / count,
      point: offset(centre[at], difference(centre[(at + 1) % count], centre[at]), share) };
  });
}

/** The greatest periodic profile bounded by both the survey and the taper. */
function taper(edges: number[]) {
  const count = edges.length;
  for (const side of [1, -1]) for (let step = 0; step < 2 * count; step++) {
    const i = (side > 0 ? step : 2 * count - 1 - step) % count;
    edges[i] = Math.min(edges[i], edges[(i - side + count) % count] + EDGE_SLOPE);
  }
  return edges;
}

function crossings(point: Point, across: Point, ring: readonly Point[]) {
  return ring.flatMap((a, i) => {
    const edge = difference(ring[(i + 1) % ring.length], a);
    const divisor = cross(across, edge);
    if (Math.abs(divisor) < EPSILON) return [];
    const rel = difference(a, point);
    const along = cross(rel, across) / divisor;
    return along < -EPSILON || along > 1 + EPSILON ? [] : [cross(rel, edge) / divisor];
  });
}

export function surveyedRoad(tiles: readonly Tile[], route: GrandRoad) {
  const ids = new Map(route.sourceRoads.map(({ cleabs }, i) => [cleabs, i]));
  const roads = new Map(tiles.flatMap((tile) => tile.roads.flatMap(({ id, kind, level, width, points }) =>
    kind === 0 && level === 0 && width !== null ? [[id, { id, width, points: points.map((p) => toWorld(tile, p)) }] as const] : [])));
  const segments = [...roads.values()].flatMap(({ id, width, points }) => points.slice(1).flatMap((b, i) => {
    const a = points[i], half = width / 2;
    if (distance(a, b) <= 0.03) return [];
    const shapes = [rectangle(a, b, half), ...[a, b].map((p) => circle(p, half, half > 5 ? 12 : 8))];
    return [{ a, b, width, street: ids.get(id), bounds: expand(boundsOf([a, b]), half + 22), shapes }];
  }));
  const lap = segments.filter(({ street }) => street !== undefined);
  if (!lap.length) throw new Error('No surveyed roads match the lap');
  const footprints = tiles.flatMap((tile) => tile.buildings.flatMap(({ rings }) => {
    if (!rings.length) return [];
    const world = rings.map((ring) => ring.map((p) => toWorld(tile, p)));
    return { rings: world, bounds: boundsOf(world[0]), nearby: expand(boundsOf(world[0]), 32) };
  }));
  function section(point: Point, way: Point) {
    const across = normal(way);
    const intervals = segments.filter(({ bounds }) => contains(point, bounds)).flatMap(({ shapes }) => shapes.flatMap((ring) => {
      const hits = crossings(point, across, ring);
      return hits.length >= 2 ? [[Math.min(...hits), Math.max(...hits)]] : [];
    })).sort(([a], [b]) => a - b);
    const merged: number[][] = [];
    for (const interval of intervals) {
      const last = merged.at(-1);
      if (last && last[1] + EPSILON >= interval[0]) last[1] = Math.max(last[1], interval[1]);
      else merged.push(interval);
    }
    const band = merged.find(([lo, hi]) => lo <= EPSILON && hi >= -EPSILON);
    if (!band) return undefined;
    let [lo, hi] = band;
    for (const { rings, bounds, nearby } of footprints) {
      if (!contains(point, nearby)) continue;
      if (contains(point, bounds) && inRing(point, rings[0]) && !rings.slice(1).some((ring) => inRing(point, ring))) return undefined;
      for (const d of rings.flatMap((ring) => crossings(point, across, ring))) {
        if (d < 0) lo = Math.max(d, lo);
        else hi = Math.min(d, hi);
      }
    }
    return [lo, hi] as const;
  }
  function nearest(point: Point) {
    let best = lap[0], gap = Infinity;
    for (const segment of lap) {
      if (!contains(point, segment.bounds)) continue;
      const d = segmentDistance(point, segment.a, segment.b);
      if (d < gap) { best = segment; gap = d; }
    }
    return best;
  }
  const count = Math.round(route.length);
  if (!(count >= 3) || !Number.isFinite(count)) throw new Error('The surveyed route is too short');
  const poses = Array.from({ length: count }, (_, i) => loopPosition(route, i * route.length / count));
  const sections = poses.map(({ point, way }) => section(point, way));
  const shifts = Float64Array.from(poses, ({ point }, i) => {
    const [lo, hi] = sections[i] ?? [0, 0];
    // Where another arm opens out, use the width of the through carriageway.
    const { width } = nearest(point);
    const left = Math.min(-lo, width), right = Math.min(hi, width);
    return (right - left) / 2;
  });
  // Carry a single smooth centre through junction mouths and small kerb jogs.
  const centred = soften(soften(shifts, 16), 16);
  const hairpins = route.alignment.filter(({ arc }) => arc && arc.radius < 20);
  const centre = poses.map(({ point, way }, i) => {
    const [lo, hi] = sections[i] ?? [0, 0];
    const station = i * route.length / count;
    // The tight connectors have no meaningful straight-street midpoint.
    // Ease onto their fitted arcs before turning and pick up the next axis after.
    const approach = Math.min(1, ...hairpins.map(({ from, length }) =>
      Math.max(0, from - station, station - from - length) / 30));
    const blend = approach ** 3 * (10 + approach * (-15 + 6 * approach));
    const shift = hi - lo < 2.3 ? (lo + hi) / 2 : Math.max(lo + 1.15, Math.min(hi - 1.15, centred[i] * blend));
    return offset(point, normal(way), shift);
  });
  const stations = resampleCentre(centre, route.length);
  const length = stations.length;
  const points = stations.map(({ point }) => point);
  const surveyed: RoadMetre[] = points.map((p, i) => {
    const way = toward(points[(i + length - 1) % length], points[(i + 1) % length]);
    const [lo, hi] = section(p, way) ?? [0, 0];
    const { racingStation } = stations[i];
    const racing = loopPosition(route, racingStation).point;
    const street = nearest(racing);
    if (lo >= 0 || hi <= 0) throw new Error('Driving centre leaves the carriageway at ' + i);
    const [dx, dz] = difference(racing, p);
    return [p[0], p[1], -lo, hi, dx * -way[1] + dz * way[0], racingStation, street.street!];
  });
  const closures: Closure[] = [];
  const [left, right] = ([2, 3] as const).map((column) => {
    const opposite = column === 2 ? 3 : 2;
    const capped = surveyed.map((row) => {
      const width = roads.get(route.sourceRoads[row[6]].cleabs)!.width;
      // Allow offset and oblique sections on the through street. Keep space for
      // two karts where the line is close to the inside of a fitted bend.
      return Math.min(row[column], 11.65, Math.max(width / 2 + 1.85, 12 - row[opposite]));
    });
    const edges = taper(capped.slice());
    // The taper itself can create a cut across the asphalt. Follow the finished
    // edge and carry the rail onto the kerb at both ends.
    closures.push(...roadClosures(edges, surveyed.map((row) => row[column]), column === 2 ? -1 : 1));
    return edges;
  });
  const metres: RoadMetre[] = surveyed.map(([x, z, , , line, station, street], i) =>
    [x, z, left[i], right[i], line, station, street]);
  return { metres, section, closures };
}
