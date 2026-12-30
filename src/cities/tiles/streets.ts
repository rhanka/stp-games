import type { Bounds, Point } from './grid';
import { chance, dim, hex, type Mason, type Paint, type V } from '../mason';
import type { Theme } from '../theme';
import { boundsOf, distance, expand, inRing, offset, segmentDistance, toward } from './plan';
import { contains, intersects } from './grid';
import { circle, clampBounds, clip, gutterStrip, rectangle, surface } from './surface';
import { roadWidth, toWorld, worldBounds, type Shape, type Tile } from './tile';
import { drawTree } from './trees';

export const ASPHALT = 0.055;
export const PAVEMENT = 0.19;
export type Detail = 0 | 1 | 2;

export interface StreetSegment {
  readonly a: Point;
  readonly b: Point;
  readonly width: number;
  readonly name?: string;
  readonly from: number;
  readonly length: number;
  readonly whole: number;
  readonly path: boolean;
  readonly lap: boolean;
}

export function streetsOf(tile: Tile, lapStreets?: ReadonlySet<string>, surveyedOnly = false): StreetSegment[] {
  const bounds = expand(worldBounds(tile.xyz), 30);
  return tile.roads.filter((road) => road.level === 0).flatMap((road) => {
    const points = road.points.map((p) => toWorld(tile, p));
    const lengths = points.slice(1).map((b, i) => distance(points[i], b));
    const whole = lengths.reduce((a, b) => a + b, 0);
    let from = 0;
    return lengths.flatMap((length, i) => {
      const [a, b] = [points[i], points[i + 1]];
      // On the race, show unmeasured access strips in pavement so the visible
      // kerb lines up with the carriageway the racing profile uses.
      const path = road.kind !== 0 || surveyedOnly && road.width === null;
      const segment = { a, b, from, length, whole, path, width: roadWidth(road), name: road.name,
        lap: road.name !== undefined && (lapStreets?.has(road.name) ?? false) };
      from += length;
      return length > 0.03 && intersects(boundsOf([a, b]), bounds) ? [segment] : [];
    });
  });
}

const up: V = [0, 1, 0];
export const at = ([x, z]: Point, y: number): V => [x, y, z];
function flat(m: Mason, paint: Paint, y: number, outline: readonly Point[]) {
  for (let i = 1; i + 1 < outline.length; i++) m.face(paint, up, at(outline[0], y), at(outline[i], y), at(outline[i + 1], y));
}

function ribbon(segments: readonly StreetSegment[], bounds: Bounds, outer: boolean): Shape[] {
  const out: Shape[] = [];
  const caps = new Map<string, { p: Point; radius: number }>();
  for (const { a, b, width } of segments) {
    const radius = width / 2 + (outer ? pavementWidth(width) : 0);
    if (!intersects(expand(boundsOf([a, b]), radius), bounds)) continue;
    out.push([rectangle(a, b, radius)]);
    for (const p of [a, b]) {
      const key = p.join(',');
      if ((caps.get(key)?.radius ?? 0) < radius) caps.set(key, { p, radius });
    }
  }
  for (const { p, radius } of caps.values()) if (intersects(expand(boundsOf([p]), radius), bounds)) {
    out.push([circle(p, radius, radius > 5 ? 12 : 8)]);
  }
  return out;
}

export const pavementWidth = (width: number) => Math.min(5.5, 1.6 + width * 0.21);

export const ASPHALT_SEED = 800;
export const PAVING_SEED = 801;
export const GUTTER_SEED = 802;
export function drawStreets(m: Mason, tile: Tile, theme: Theme, detail: Detail, segments: readonly StreetSegment[]) {
  const bounds = worldBounds(tile.xyz);
  const [w, n, e, s] = bounds;
  const surfaceColor = dim(theme.road.pavement[0], theme.night ? 0.82 : 0.94);
  const [asphalt, roadMaterial] = theme.road.coat;
  const [pavement, pavementMaterial] = theme.road.pavement;
  const curbColor = hex(theme.night ? 0x777183 : 0xa0998c);
  const gutter = theme.night ? dim(asphalt, 0.69) : hex(0x605c56);
  const pave = () => m.use(pavementMaterial, 0, theme.id === 'today' ? PAVING_SEED : 0);
  const coat = () => m.use(roadMaterial, 0, theme.id === 'today' ? ASPHALT_SEED : 0);
  const road = segments.filter((segment) => !segment.path);
  const path = segments.filter((segment) => segment.path);
  const top = (paint: Paint, y: number, a: Point, b: Point, c: Point, d: Point) =>
    m.face(paint, up, at(a, y), at(b, y), at(c, y), at(d, y));
  pave();
  top(surfaceColor, 0, [w, n], [e, n], [e, s], [w, s]);
  for (const { kind, rings } of tile.cover) {
    const world = rings.map((ring) => ring.map((p) => toWorld(tile, p)));
    const coverBounds = boundsOf(world[0]);
    if (!intersects(coverBounds, bounds)) continue;
    const salt = kind === 'water';
    const color = salt ? hex(theme.night ? 0x29264b : 0x517686) : hex(theme.night ? 0x262d37 : 0x667b48);
    m.use(salt ? 'ceramic' : 'grass');
    surface([[world]], clampBounds(coverBounds, bounds), ([inside]) => inside ? 1 : 0,
      (_, a, b, c, d) => top(color, salt ? 0.022 : 0.014, a, b, c, d));
  }

  pave();
  for (const [strip] of ribbon(path, bounds, false)) flat(m, pavement, 0.037, clip(strip, bounds));
  const roads = ribbon(road, bounds, false);
  const pavements = ribbon(road, bounds, true);
  if (!detail) {
    pave();
    for (const [ring] of pavements) flat(m, pavement, ASPHALT - 0.002, clip(ring, bounds));
    // The same carriageway union, drawn over the overlapping pavement ribbons.
    coat();
    for (const [ring] of roads) flat(m, asphalt, ASPHALT, clip(ring, bounds));
  } else {
    surface([roads, pavements], bounds, ([inner, outer]) => inner ? 1 : outer ? 2 : 0,
      (kind, a, b, c, d) => {
        if (kind === 1) coat();
        else pave();
        top(kind === 1 ? asphalt : pavement, kind === 1 ? ASPHALT : PAVEMENT, a, b, c, d);
      },
      (a, b, side, asphaltFace) => {
        const [dx, dz] = toward(a, b);
        const normal: V = [-dz * side, 0, dx * side];
        m.use('matte');
        m.face(curbColor, normal, at(a, ASPHALT), at(b, ASPHALT), at(b, PAVEMENT), at(a, PAVEMENT));
        const rim: Point = [dz * side, -dx * side];
        if (detail === 2) flat(m, curbColor, PAVEMENT + 0.002, clip([a, b, offset(b, rim, 0.15), offset(a, rim, 0.15)], bounds));
        if (asphaltFace && (detail === 2 || !theme.night)) {
          m.use('matte', 0, theme.id === 'today' ? GUTTER_SEED : 0);
          flat(m, gutter, ASPHALT + 0.001, gutterStrip(a, b, side, asphaltFace));
        }
      });
  }

  // Zebra bars run with traffic. Leave a clear margin inside the true kerbs.
  const marks = theme.night ? hex(0xaaa7bb) : theme.road.line ?? hex(0xe9e8e2);
  m.use('matte', theme.night ? 0.15 : 0);
  for (const [p, vector, width] of tile.crossings) {
    const center = toWorld(tile, p);
    const along = toward(center, toWorld(tile, offset(p, vector, 1)));
    const across: Point = [-along[1], along[0]];
    const stripes = Math.max(2, Math.floor((width - 0.65) / 0.92));
    for (let i = 0; i < stripes; i++) {
      const middle = offset(center, across, (i + 0.5 - stripes / 2) * 0.92);
      const a = offset(middle, along, -1.45), b = offset(middle, along, 1.45);
      const stripe = rectangle(a, b, 0.24);
      if (stripe.every((p) => road.some(({ a, b, width }) => segmentDistance(p, a, b) <= width / 2))) {
        flat(m, marks, ASPHALT + 0.006, clip(stripe, bounds));
      }
    }
  }
  if (detail === 0) return;
  const faded = dim(marks, theme.night ? 0.76 : 0.92);
  for (const segment of road) {
    if (segment.width < 6 || segment.whole < 24) continue;
    const { a, b, from, length, whole } = segment;
    if (!intersects(boundsOf([a, b]), expand(bounds, 0.5))) continue;
    const along = toward(a, b);
    for (let d = Math.ceil(Math.max(from + 0.06, 9) / 8) * 8; d + 2.4 < Math.min(from + length, whole - 9); d += 8) {
      const start = offset(a, along, d - from), end = offset(start, along, 2.4);
      if (tile.crossings.some(([p]) => segmentDistance(toWorld(tile, p), start, end) < 1.8)) continue;
      flat(m, faded, ASPHALT + 0.004, clip(rectangle(start, end, 0.075), bounds));
    }
  }
}

/** Cast-iron lanterns on the inferred kerb, with their feet checked against roads and walls. */
export function drawLanterns(m: Mason, tile: Tile, theme: Theme, detail: Detail, segments: readonly StreetSegment[], focus?: Point): Point[] {
  const bounds = worldBounds(tile.xyz);
  const roads = segments.filter(({ path }) => !path);
  const positions: Point[] = [];
  const footprint = tile.buildings.map(({ rings }) => rings[0].map((p) => toWorld(tile, p)));
  for (const segment of roads) {
    if (!detail && !segment.lap) continue;
    if (segment.width < 6.5 || segment.length < 14) continue;
    const { a, b, width, from, length, whole } = segment;
    const way = toward(a, b);
    for (let d = Math.ceil(Math.max(from + 3, 11) / 26) * 26; d < Math.min(whole - 10, from + length - 3); d += 26) {
      const p = offset(offset(a, way, d - from), [way[1], -way[0]], (width / 2 + 0.83) * (Math.round(d / 26) % 2 ? 1 : -1));
      if (!contains(p, bounds) || (focus && distance(focus, p) > 95)) continue;
      if (roads.some((other) => other !== segment && segmentDistance(p, other.a, other.b) < other.width / 2 + 1.2)) continue;
      if (tile.crossings.some(([c]) => distance(p, toWorld(tile, c)) < 3.4) || positions.some((q) => distance(p, q) < 13)) continue;
      if (footprint.some((ring) => inRing(p, ring) || ring.some((q, i) => segmentDistance(p, q, ring[(i + 1) % ring.length]) < 0.95))) continue;
      positions.push(p);
      const base = at(p, PAVEMENT - 0.025);
      const iron = hex(theme.night ? 0x232639 : 0x333938);
      m.use('satin');
      m.turn(iron, base, [[0.15, 0], [0.15, 0.12], [0.07, 0.42], [0.044, 3.35], [0.14, 3.56]], 5);
      m.use('enamel', theme.night ? 1.45 : 0.14);
      m.turn(hex(theme.night ? 0xffbd70 : 0xe1d4b7), base, [[0.16, 3.56], [0.22, 3.9]], 4);
      m.use('satin');
      m.turn(iron, base, [[0.25, 3.9], [0.16, 4.02], [0.045, 4.13], [0, 4.22]], 5);
    }
  }
  return positions;
}

/** Infer a planting row only where the recorded carriageway leaves a wide pavement. */
export function drawStreetTrees(m: Mason, tile: Tile, theme: Theme, detail: Detail, segments: readonly StreetSegment[]) {
  const bounds = worldBounds(tile.xyz);
  const roads = segments.filter(({ path }) => !path);
  const footprint = tile.buildings.map(({ rings }) => rings[0].map((p) => toWorld(tile, p)));
  const crossings = tile.crossings.map(([p]) => toWorld(tile, p));
  const trees: Point[] = [];
  for (const segment of roads) {
    if (!detail && !segment.lap) continue;
    const { a, b, width, from, length, whole, name } = segment;
    const boulevard = name?.startsWith('Boulevard ') || segment.lap;
    const avenue = name?.startsWith('Avenue ') && name !== "Avenue de l'Opéra"; // Keep the historic view corridor open.
    if ((!avenue && !boulevard) || pavementWidth(width) < 3.7 || whole < 22) continue;
    const way = toward(a, b);
    for (const side of [-1, 1]) {
      const stagger = side < 0 ? 0 : 6;
      for (let d = Math.ceil((Math.max(from, 6) - stagger) / 13) * 13 + stagger;
        d < Math.min(whole - 6, from + length); d += 13) {
        const p = offset(offset(a, way, d - from), [way[1], -way[0]], (width / 2 + 1.55) * side);
        // Leave the central sightline across Place de l'Opéra open.
        if (p[0] > -10 && p[0] < 34 && p[1] > -358 && p[1] < -298) continue;
        if (!contains(p, bounds) || crossings.some((q) => distance(p, q) < 5) || trees.some((q) => distance(p, q) < 7)) continue;
        if (roads.some((other) => other !== segment && segmentDistance(p, other.a, other.b) < other.width / 2 + 1.2)) continue;
        if (footprint.some((ring) => inRing(p, ring) || ring.some((q, i) => segmentDistance(p, q, ring[(i + 1) % ring.length]) < 2.85))) continue;
        trees.push(p);
        const seed = Math.round(p[0]) * 143 + Math.round(p[1]) * 37;
        drawTree(m, theme, at(p, PAVEMENT), 6.6 + 2.25 * chance(seed), seed, detail === 2);
      }
    }
  }
  return trees;
}
