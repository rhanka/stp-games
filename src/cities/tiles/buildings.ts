import { chance, dim, hex, mix, pick, type Mason, type Paint, type V } from '../mason';
import { widthOf, write } from '../letters';
import type { Theme } from '../theme';
import type { Point } from './grid';
import { OPERA_FRONT, OPERA_ROOF, operaFront, operaRoof } from './opera';
import { area, distance, inRing, offset, segmentDistance, toward } from './plan';
import { at, type Detail, type StreetSegment } from './streets';
import { polygonRoof } from './surface';
import { toWorld, type Building, type Tile } from './tile';

const UP: V = [0, 1, 0];
const DOWN: V = [0, -1, 0];

function inset(ring: readonly Point[], amount: number): Point[] {
  return ring.map((p, i) => {
    const [ax, az] = toward(ring[(i + ring.length - 1) % ring.length], p);
    const [bx, bz] = toward(p, ring[(i + 1) % ring.length]);
    const join: Point = [-az - bz, ax + bx];
    return offset(p, join, amount / Math.max(0.55, 1 + ax * bx + az * bz));
  });
}

function convex(ring: readonly Point[]): boolean {
  return ring.every((a, i) => {
    const b = ring[(i + 1) % ring.length], c = ring[(i + 2) % ring.length];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -0.002;
  });
}

export function identity(id: string): number {
  let hash = 0;
  for (const c of id) hash = Math.imul(hash, 31) + c.charCodeAt(0) | 0;
  return hash >>> 0;
}

function frontage(a: Point, b: Point, road: readonly StreetSegment[]): boolean {
  const along = toward(a, b);
  const out: Point = [along[1], -along[0]];
  const middle = offset(a, along, distance(a, b) / 2);
  const outside = offset(middle, out, 1);
  return road.some(({ a, b, width, path }) => {
    if (path) return false;
    const d = segmentDistance(middle, a, b);
    return d < width / 2 + 14 && d > 0.1 && segmentDistance(outside, a, b) < d - 0.33;
  });
}

function facade(
  m: Mason, theme: Theme, detail: Detail, id: number, side: number, a: Point, b: Point,
  outsetA: Point, outsetB: Point, high: number, paint: Paint, monument: boolean,
) {
  const length = distance(a, b);
  if (length < 0.014) return;
  const tangent = toward(a, b);
  const [nx, nz] = [tangent[1], -tangent[0]];
  const out: V = [nx, 0, nz];
  const point = (u: number, y: number, from = 0): V => [a[0] + tangent[0] * u + nx * from, y, a[1] + tangent[1] * u + nz * from];
  const face = (color: Paint, l: number, r: number, bottom: number, top: number, depth = 0) =>
    m.face(color, out, point(l, bottom, depth), point(r, bottom, depth), point(r, top, depth), point(l, top, depth));

  m.base = at(a, 0);
  m.use(theme.wall, 0, id % 23);
  if (detail === 0) {
    face(paint, 0, length, -0.18, high);
    return;
  }
  if (length < 0.65 || high < 3) return;

  const trim = mix(theme.trim, paint, 0.3);
  // A miter keeps the stone band continuous around short chamfered corners.
  const strip = (bottom: number, top: number) => {
    m.face(trim, out, at(outsetA, bottom), at(outsetB, bottom), at(outsetB, top), at(outsetA, top));
    if (detail > 0) m.face(dim(trim, 0.87), DOWN, at(a, bottom), at(b, bottom), at(outsetB, bottom), at(outsetA, bottom));
  };
  strip(high - Math.min(0.42, high * 0.1), high);

  m.use('stone');
  face(dim(trim, 0.86), 0, length, -0.12, 0.49, 0.06);
  const ground = monument ? 5.8 : 4.5;
  if (high > ground + 1) strip(ground - 0.24, ground);
  if (high > 8.5 && detail > 1) strip(7.59, 7.79);
  const count = Math.max(1, Math.round(length / (monument ? 3.3 : 2.66)));
  const bay = length / count;
  const half = Math.min(bay * 0.31, monument ? 0.91 : 0.69);
  const storeys = Math.max(0, Math.floor((high - ground + 0.4) / 3.14));
  const glass = pick(theme.glass, chance(id, side));
  const shop = length > 3.5 && chance(id, side, 31) < 0.47;
  if (theme.night && shop && length > 6) {
    const color = pick(theme.signs.paints, chance(id, side, 19));
    const span = Math.min(4.2, length * 0.45);
    const middle = length / 2;
    m.use('satin');
    face(hex(0x242137), middle - span / 2, middle + span / 2, 3.48, 4.10, 0.125);
    m.use('enamel', theme.signs.glow);
    face(color, middle - span / 2, middle + span / 2, 3.48, 3.54, 0.15);
    if (detail > 1) {
      const word = pick(['CAFÉ', 'BAR', 'HÔTEL', 'NUIT'], chance(id, side, 47));
      const size = 0.38;
      const start = middle + widthOf(word, size) / 2;
      write(m, word, size, 0.036, color, out, (x, y) => point(start - x, 3.62 + y, 0.18));
    }
  }
  for (let i = 0; i < count; i++) {
    const center = (i + 0.5) * bay, left = center - half, right = center + half;
    const base = shop ? 0.54 : 0.28;
    const firstTop = Math.min(high - 0.5, shop ? 3.1 : 3.5);
    if (firstTop > base + 0.5) {
      m.use('stone');
      face(dim(trim, 0.86), left - 0.10, right + 0.10, base, firstTop + 0.19, 0.04);
      m.use(theme.night ? 'enamel' : 'glass', theme.night && shop ? 0.65 : 0);
      face(theme.night && shop ? hex(0xcd8246) : dim(glass, 0.78), left, right, base, firstTop, 0.062);
      if (detail > 1) {
        m.use('satin');
        const wood = pick(theme.shops.paints, chance(id, side, i % 2));
        face(wood, left, right, base, base + 0.19, 0.078);
        face(wood, center - 0.038, center + 0.038, base, firstTop, 0.079);
        if (shop) face(wood, left - 0.11, right + 0.11, firstTop + 0.18, firstTop + 0.50, 0.075);
      }
    }

    for (let floor = 0; floor < storeys; floor++) {
      const bottom = ground + 0.44 + floor * 3.14;
      const top = Math.min(high - 0.64, bottom + (monument ? 2.38 : 2.12));
      if (top < bottom + 0.62) continue;
      const lit = theme.night && chance(id, side, floor, i) < theme.lit.share;
      m.use('stone');
      if (detail > 1 || floor === 0) face(trim, left - 0.13, right + 0.13, bottom - 0.13, top + 0.11, 0.04);
      m.use(lit ? 'enamel' : 'glass', lit ? 0.68 : 0);
      face(lit ? pick(theme.lit.paints, chance(id, floor, i)) : glass, left, right, bottom, top, 0.055);
      if (detail < 2) continue;
      m.use('satin');
      face(theme.frame, center - 0.035, center + 0.035, bottom, top, 0.068);
      face(theme.frame, left, right, top - 0.52, top - 0.47, 0.069);
      const balcony = floor === 0 || floor === 3;
      if (!balcony && i % 2 !== 0) continue;
      const spread = balcony ? bay * 0.42 : half;
      const depth = balcony ? 0.69 : 0.15;
      m.use('stone');
      const ledge = bottom + 0.06;
      face(trim, center - spread, center + spread, ledge - 0.15, ledge, depth);
      m.face(dim(trim, 0.78), DOWN, point(center - spread, ledge - 0.15), point(center + spread, ledge - 0.15),
        point(center + spread, ledge - 0.15, depth), point(center - spread, ledge - 0.15, depth));
      m.use('satin');
      face(theme.rail, center - spread, center + spread, bottom + 0.68, bottom + 0.74, depth);
      for (const pos of [-0.85, -0.45, 0, 0.45, 0.85]) {
        const post = center + pos * spread;
        face(theme.rail, post - 0.014, post + 0.014, ledge, bottom + 0.72, depth);
      }
    }
  }
}

interface FrontDetail { distance: number; length: number; height: number; draw(detail: Detail): void }

function drawBuilding(m: Mason, tile: Tile, building: Building, road: readonly StreetSegment[], theme: Theme, detail: Detail, fronts: FrontDetail[], focus?: Point) {
  const id = identity(building.id);
  const rings = building.rings.map((ring) => ring.map((p) => toWorld(tile, p)));
  const ring = rings[0];
  const height = building.height ?? 12;
  if (building.id === OPERA_ROOF && ring.length === 43) {
    operaRoof(m, theme, ring, height);
    return;
  }
  const paint = pick(theme.walls, chance(id, 5));
  const zinc = pick(theme.roof.paints, chance(id, 7));
  const ridge = inset(ring, 1.7);
  const roof = height > 8 && rings.length === 1 && convex(ring) && convex(ridge) && area(ridge) > area(ring) * 0.16 &&
    area(ridge) < area(ring) * 0.82;
  const eaves = height - (roof ? Math.min(2.7, height * 0.14) : 0);
  for (const outline of rings) {
    const rim = inset(outline, -0.19);
    outline.forEach((a, i) => {
      const j = (i + 1) % outline.length;
      const b = outline[j];
      const draw = (detail: Detail) => facade(m, theme, detail, id, i, a, b, rim[i], rim[j], eaves, paint, building.monument === true);
      draw(0);
      const far = focus ? segmentDistance(focus, a, b) : 0;
      if (detail && building.id !== OPERA_FRONT && far < 125 && outline === ring && distance(a, b) > 0.65 && frontage(a, b, road)) {
        fronts.push({ distance: far, length: distance(a, b), height: eaves, draw });
      }
      if (roof && outline === ring) {
        m.use(theme.roof.material);
        m.face(zinc, UP, at(a, eaves), at(b, eaves), at(ridge[j], height), at(ridge[i], height));
      }
    });
  }
  m.use(theme.roof.material);
  polygonRoof(roof ? [ridge] : rings, (a, b, c, d) => {
    m.face(dim(zinc, 0.93), UP, at(a, height), at(b, height), at(c, height), at(d, height));
  });
  if (building.id === OPERA_FRONT) operaFront(m, theme, height);
}

export function drawBuildings(m: Mason, tile: Tile, road: readonly StreetSegment[], theme: Theme, detail: Detail, focus?: Point) {
  const fronts: FrontDetail[] = [];
  for (const building of tile.buildings) drawBuilding(m, tile, building, road, theme, detail, fronts, focus);
  const start = m.triangles;
  const allowance = detail === 2 ? 7900 : 4100;
  for (const front of fronts.sort((a, b) => a.distance - b.distance)) {
    const bays = Math.max(1, Math.round(front.length / 2.66));
    const floors = Math.max(1, Math.ceil(front.height / 3.14));
    const left = allowance - (m.triangles - start);
    const fine = detail === 2 && front.distance < 39 && (28 * floors + 30) * bays < left * 0.27;
    if (left < bays * (3 * floors + 9) + 16) continue;
    front.draw(fine ? 2 : 1);
  }
}

export function drawGreen(m: Mason, tile: Tile, theme: Theme, detail: Detail) {
  if (!detail) return;
  tile.cover.forEach(({ id, kind, rings }) => {
    if (kind !== 'green') return;
    const shape = rings[0].map((p) => toWorld(tile, p));
    const ground = Math.abs(area(shape));
    if (ground < 36) return;
    const seed = identity(id);
    const count = Math.min(14, Math.ceil(ground / 125));
    const [x, z] = shape.reduce(([x, z], p) => [x + p[0] / shape.length, z + p[1] / shape.length], [0, 0]);
    // Place on the same pavement level used by the rest of the scene.
    for (let i = 0; i < count; i++) {
      const p: Point = offset([x, z], toward([x, z], shape[Math.floor(chance(seed, i) * shape.length)]), 3 + 9 * chance(seed, i, 21));
      if (rings.length > 1 || shape.some((a, j) => segmentDistance(p, a, shape[(j + 1) % shape.length]) < 2.4)) continue;
      if (!inRing(p, shape)) continue;
      const h = 4.5 + chance(seed, i, 3) * 3.4;
      m.use('wood');
      m.turn(hex(0x584a3b), at(p, 0), [[0.16, 0], [0.10, h * 0.8]], 5);
      m.use('leaf');
      m.turn(dim(hex(theme.night ? 0x3c4657 : 0x597542), 0.8 + chance(seed, i, 77) * 0.2), at(p, 0),
        [[0.7, h * 0.38], [2.2, h * 0.58], [1.95, h * 0.84], [0.7, h], [0, h * 1.06]], detail > 1 ? 8 : 5);
    }
  });
}

