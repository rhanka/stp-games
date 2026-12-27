import { write, widthOf } from '../letters';
import { chance, dim, hex, paints, pick, type Mason, type Paint, type V } from '../mason';
import type { Theme } from '../theme';
import { contains, type Point } from './grid';
import { distance, inRing, offset, segmentDistance, toward } from './plan';
import { ASPHALT, PAVEMENT, at, type Detail, type StreetSegment } from './streets';
import { toWorld, worldBounds, type Tile } from './tile';

const up: V = [0, 1, 0];
const bodies = paints(0x416760, 0x996047, 0x526884, 0xc1ad82, 0x784a62);
const CAR_WIDTH = 1.82;
const CAR_LENGTH = 4.25;
const PARKING = CAR_WIDTH + 0.35;

function parkedCar(m: Mason, p: Point, way: Point, seed: number, theme: Theme) {
  const color = pick(bodies, chance(seed));
  const turn = Math.atan2(way[0], way[1]);
  const across: Point = [way[1], -way[0]];
  const point = (x: number, y: number, z: number): V => at(offset(offset(p, across, x), way, z), ASPHALT + y);
  const box = (paint: Paint, x: number, y: number, z: number, w: number, h: number, d: number, sides?: string) =>
    m.box(paint, point(x, y, z), [w, h, d], turn, sides);
  const glass = hex(theme.night ? 0x46516b : 0x3f5963);
  const tire = hex(0x252729), chrome = hex(0x8c9290);
  const wagon = chance(seed, 13) < 0.47;
  m.use('enamel');
  box(color, 0, 0.54, 0, CAR_WIDTH, 0.62, CAR_LENGTH);
  const near = wagon ? -1.49 : -1.22, far = 1.18;
  const rear = wagon ? -1.31 : -0.78, front = 0.55;
  m.face(color, up, point(-0.67, 1.48, rear), point(0.67, 1.48, rear), point(0.67, 1.48, front), point(-0.67, 1.48, front));
  for (const [bottom, top, sign] of [[near, rear, -1], [far, front, 1]]) {
    m.face(glass, [way[0] * sign, 0, way[1] * sign], point(-0.81, 0.85, bottom), point(0.81, 0.85, bottom),
      point(0.67, 1.48, top), point(-0.67, 1.48, top));
  }
  for (const side of [-1, 1]) {
    m.face(glass, [across[0] * side, 0, across[1] * side], point(0.81 * side, 0.85, near), point(0.81 * side, 0.85, far),
      point(0.67 * side, 1.48, front), point(0.67 * side, 1.48, rear));
    box(color, 0.755 * side, 1.13, -0.27, 0.16, 0.61, 0.095, side < 0 ? 'l' : 'r');
    for (const z of [-1.26, 1.23]) {
      const x = side * 0.87;
      m.use('matte');
      const out: V = [across[0] * side, 0, across[1] * side];
      const ring = Array.from({ length: 8 }, (_, i) => {
        const angle = i * Math.PI / 4;
        return point(x + side * 0.025, 0.29 + Math.sin(angle) * 0.29, z + Math.cos(angle) * 0.29);
      });
      for (let i = 1; i < ring.length - 1; i++) m.face(tire, out, ring[0], ring[i], ring[i + 1]);
      box(chrome, x + side * 0.028, 0.29, z, 0.01, 0.23, 0.23, side < 0 ? 'l' : 'r');
    }
    m.use('enamel', theme.night ? 0.28 : 0);
    box(hex(0xe7d5a6), side * 0.65, 0.68, CAR_LENGTH / 2 + 0.005, 0.38, 0.16, 0.01, 'f');
    box(hex(0xa6413a), side * 0.68, 0.67, -CAR_LENGTH / 2 - 0.005, 0.29, 0.15, 0.01, 'b');
  }
}

type Fixture = 'bollard' | 'bench' | 'column' | 'person';

function fixture(m: Mason, kind: Fixture, p: Point, way: Point, seed: number, theme: Theme) {
  const base = at(p, PAVEMENT);
  const iron = hex(theme.night ? 0x374052 : 0x364a41);
  const box = (paint: Paint, d: number, y: number, w: number, h: number, l: number) =>
    m.box(paint, at(offset(p, way, d), PAVEMENT + y), [w, h, l], Math.atan2(way[0], way[1]));
  m.use('matte');
  switch (kind) {
    case 'bollard':
      m.turn(iron, base, [[0.115, 0], [0.085, 0.71], [0.12, 0.82], [0, 0.88]], 5);
      break;
    case 'bench':
      for (const d of [-0.74, 0.74]) box(iron, d, 0.24, 0.49, 0.46, 0.09);
      m.use('wood');
      box(hex(0x82614a), 0, 0.48, 0.59, 0.09, 1.85);
      p = offset(p, [way[1], -way[0]], 0.25);
      box(hex(0x967257), 0, 0.78, 0.08, 0.31, 1.85);
      break;
    case 'column': {
      const word = pick(['SONGE', 'ORBES', 'ASTRES'], chance(seed, 16));
      const paper = pick(theme.shops.stripes, chance(seed, 19));
      m.turn((band, side) => band === 1 ? dim(paper, side % 2 ? 1 : 0.75) : iron, base,
        [[0.63, 0], [0.59, 0.45], [0.59, 2.61], [0.71, 2.69], [0.54, 2.97], [0, 3.21]], 6);
      for (const sign of [-1, 1]) {
        const out: Point = [way[1] * sign, -way[0] * sign];
        const point = (u: number, h: number, depth = 0.614): V => at(offset(offset(p, out, depth), way, u * sign), PAVEMENT + h);
        const normal = at(out, 0);
        m.face(paper, normal, point(-0.35, 0.69, 0.605), point(0.35, 0.69, 0.605),
          point(0.35, 2.36, 0.605), point(-0.35, 2.36, 0.605));
        const ink = hex(0xefe0b9);
        m.face(ink, normal, point(-0.23, 1.58), point(0.15, 1.31), point(0.27, 2.12));
        write(m, word, 0.106, 0.013, ink, normal, (u, h) => point(widthOf(word, 0.106) / 2 - u, 1.01 + h));
      }
      break;
    }
    case 'person': {
      const coat = pick(theme.crowd.paints, chance(seed, 3));
      const skin = pick(paints(0xbb8668, 0x815d49, 0xd5ad96), chance(seed, 75));
      m.turn(dim(coat, 0.5), at(offset(p, way, -0.12), PAVEMENT), [[0.086, 0], [0.091, 0.73]], 4);
      m.turn(dim(coat, 0.5), at(offset(p, way, 0.12), PAVEMENT), [[0.086, 0], [0.091, 0.73]], 4);
      m.turn(coat, base, [[0.20, 0.66], [0.25, 1.24], [0.16, 1.37]], 5);
      m.turn(skin, base, [[0.11, 1.35], [0.135, 1.51], [0.095, 1.65], [0, 1.67]], 6);
      break;
    }
  }
}

/** Lay out local props from the same inferred kerbs as the street surface. */
export function drawStreetLife(m: Mason, tile: Tile, theme: Theme, detail: Detail, segments: readonly StreetSegment[], obstacles: readonly Point[], focus?: Point) {
  if (!detail) return;
  const roads = segments.filter(({ path }) => !path);
  const bounds = worldBounds(tile.xyz);
  const footprints = tile.buildings.map(({ rings }) => rings[0].map((p) => toWorld(tile, p)));
  const crossings = tile.crossings.map(([p, vector, width]) => {
    const center = toWorld(tile, p);
    const [dx, dz] = toward(center, toWorld(tile, offset(p, vector, 1)));
    const across: Point = [-dz, dx];
    return [offset(center, across, -width / 2), offset(center, across, width / 2)] as const;
  });
  const occupied: Point[] = [];
  const clear = (p: Point, radius: number) => !footprints.some((ring) => inRing(p, ring) ||
    ring.some((q, i) => segmentDistance(p, q, ring[(i + 1) % ring.length]) < radius));
  const visible = (p: Point, radius: number) => contains(p, bounds) && (!focus || distance(p, focus) < (detail === 2 ? 130 : 85)) &&
    crossings.every(([a, b]) => segmentDistance(p, a, b) >= 2.25 + radius) &&
    occupied.every((q) => distance(p, q) >= 2.6 + radius);
  const start = m.triangles;
  for (const street of roads) {
    const { a, b, width, from, length, whole } = street;
    if (length < 11 || width < 4.5) continue;
    const way = toward(a, b), across: Point = [way[1], -way[0]];
    for (const side of [-1, 1]) {
      const step = side < 0 ? 14 : 18;
      for (let d = Math.ceil(Math.max(from + 3, 7) / step) * step; d < Math.min(from + length - 3, whole - 7); d += step) {
        if (m.triangles - start >= (detail === 2 ? 2050 : 660)) return;
        const axis = offset(a, way, d - from);
        const seed = Math.round(axis[0]) * 143 + Math.round(axis[1]) * 37 + side;
        const park = theme.year !== 1900 && width - PARKING >= 6 &&
          (width - 2 * PARKING >= 6 || side > 0) && chance(seed, 3) < 0.68;
        if (park) {
          const p = offset(axis, across, side * (width / 2 - PARKING + CAR_WIDTH / 2));
          const half = CAR_LENGTH / 2 + 0.13;
          const front = offset(p, way, half), rear = offset(p, way, -half);
          if (visible(p, half) && clear(p, half) && roads.every((other) => other === street ||
            segmentDistance(p, other.a, other.b) >= other.width / 2 + half)) {
            // Test both ends against the frontage and tile edge as well.
            if ([front, rear].every((end) => contains(end, bounds) && clear(end, CAR_WIDTH / 2))) {
              parkedCar(m, p, side < 0 ? way : [-way[0], -way[1]], seed, theme);
              occupied.push(p);
            }
          }
        }
        const kind = pick<Fixture>(width >= 8 && detail === 2 ?
          ['bollard', 'bench', 'person', 'column', 'person'] : ['person', 'bollard', 'bench'], chance(seed, 19));
        const radius = kind === 'bench' ? 1.02 : kind === 'column' ? 0.77 : 0.32;
        const setback = kind === 'bench' ? 1.56 : kind === 'column' ? 1.53 : kind === 'person' ? 1.45 : 0.53;
        const p = offset(offset(axis, way, 2.1), across, (width / 2 + setback) * side);
        if (visible(p, radius) && clear(p, radius + (kind === 'bench' || kind === 'column' ? 0.65 : 0.23)) &&
          obstacles.every((q) => distance(p, q) >= radius + 1.2) &&
          roads.every((other) => other === street || segmentDistance(p, other.a, other.b) >= other.width / 2 + radius + 0.35)) {
          fixture(m, kind, p, side > 0 ? way : [-way[0], -way[1]], seed, theme);
          occupied.push(p);
        }
      }
    }
  }
}
