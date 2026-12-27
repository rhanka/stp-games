import { triangulate } from '../../gl3d/faces';
import { chance, dim, hex, mix, pick, type Mason, type Paint, type V } from '../mason';
import { widthOf, write } from '../letters';
import type { Theme } from '../theme';
import type { Point } from './grid';
import { OPERA_FRONT, OPERA_ROOF, operaFront, operaRoof } from './opera';
import { area, distance, inRing, offset, segmentDistance, toward } from './plan';
import { chimneys, dormers, mansard, streetRoof, zincSlope } from './roofs';
import { at, type Detail, type StreetSegment } from './streets';
import { polygonRoof } from './surface';
import { toWorld, type Building, type Tile } from './tile';

const UP: V = [0, 1, 0];
const DOWN: V = [0, -1, 0];

export function identity(id: string): number {
  let hash = 0;
  for (const c of id) hash = Math.imul(hash, 31) + c.charCodeAt(0) | 0;
  return hash >>> 0;
}

function frontage(a: Point, b: Point, road: readonly StreetSegment[]): StreetSegment | undefined {
  const along = toward(a, b);
  const out: Point = [along[1], -along[0]];
  const middle = offset(a, along, distance(a, b) / 2);
  const outside = offset(middle, out, 1);
  return road.find(({ a, b, width, path }) => {
    if (path) return false;
    const d = segmentDistance(middle, a, b);
    return d < width / 2 + 14 && d > 0.1 && segmentDistance(outside, a, b) < d - 0.33;
  });
}

// Keep the geometry and the low-cost window pattern on the same grid.
const GROUND = 4.3;
const STOREY = 3.14;
const WINDOW_BASE = 0.37;
const WINDOW_TOP = 2.55;
const SHOP_NAMES = ['NACRE', 'ORBEL', 'LUNOR', 'VELOR'];
const AVENUE = "Avenue de l'Opéra";

interface Front {
  a: Point;
  b: Point;
  length: number;
  count: number;
  high: number;
  paint: Paint;
  id: number;
  side: number;
  shop: boolean;
  avenue: boolean;
}

function facade(m: Mason, theme: Theme, front: Front, detail: Detail) {
  const { a, b, length, count, high, paint, id, side, shop, avenue } = front;
  const tangent = toward(a, b);
  const [nx, nz] = [tangent[1], -tangent[0]];
  const out: V = [nx, 0, nz];
  const point = (u: number, y: number, from = 0): V => [a[0] + tangent[0] * u + nx * from, y, a[1] + tangent[1] * u + nz * from];
  const face = (color: Paint, l: number, r: number, bottom: number, top: number, depth = 0) => {
    if (r > l && top > bottom) m.face(color, out, point(l, bottom, depth), point(r, bottom, depth), point(r, top, depth), point(l, top, depth));
  };
  const bay = length / count;
  const trim = mix(paint, theme.trim, 0.32);
  m.base = at(a, 0);
  const patterned = (bottom: number, top: number) => {
    // A negative seed reserves this face for the debug renderer's façade pattern.
    m.use('matte', theme.night ? 1 : 0, -bay);
    face(paint, 0, length, bottom, top);
  };
  if ((!detail && !avenue) || high < 3 || length < 1.2) {
    patterned(-0.18, high);
    return;
  }

  const slab = (bottom: number, depth: number, balcony: boolean) => {
    m.use('matte');
    face(trim, 0, length, bottom - 0.18, bottom, depth);
    m.face(dim(trim, 0.78), DOWN, point(0, bottom - 0.18), point(length, bottom - 0.18),
      point(length, bottom - 0.18, depth), point(0, bottom - 0.18, depth));
    if (!balcony) return;
    m.face(trim, UP, point(0, bottom), point(length, bottom), point(length, bottom, depth), point(0, bottom, depth));
    m.use('matte');
    const railBottom = bottom + 0.1, railTop = bottom + 0.84;
    face(theme.rail, 0, length, railTop - 0.05, railTop, depth);
    face(theme.rail, 0, length, railBottom, railBottom + 0.045, depth);
    const posts = Math.max(2, Math.ceil(length / (detail ? 0.38 : 1.35)));
    for (let i = 0; i <= posts; i++) {
      const x = i * length / posts;
      face(theme.rail, Math.max(0, x - 0.018), Math.min(length, x + 0.018), railBottom, railTop, depth);
    }
    for (const u of [0, length]) {
      const n: V = u ? [tangent[0], 0, tangent[1]] : [-tangent[0], 0, -tangent[1]];
      m.face(theme.rail, n, point(u, railTop - 0.05), point(u, railTop - 0.05, depth), point(u, railTop, depth), point(u, railTop));
    }
  };

  const row = (base: number, end: number, bottom: number, top: number, half: number, floor: number) => {
    m.use('matte');
    face(paint, 0, length, base, bottom);
    face(paint, 0, length, top, end);
    const reveal = 0.23;
    let last = 0;
    for (let i = 0; i < count; i++) {
      const middle = (i + 0.5) * bay, l = middle - half, r = middle + half;
      m.use('matte');
      face(paint, last, l, bottom, top);
      m.face(trim, [tangent[0], 0, tangent[1]], point(l, bottom), point(l, top), point(l, top, -reveal), point(l, bottom, -reveal));
      m.face(dim(trim, 0.88), [-tangent[0], 0, -tangent[1]], point(r, bottom), point(r, top), point(r, top, -reveal), point(r, bottom, -reveal));
      m.face(dim(trim, 0.78), DOWN, point(l, top), point(r, top), point(r, top, -reveal), point(l, top, -reveal));
      m.face(trim, UP, point(l, bottom), point(r, bottom), point(r, bottom, -reveal), point(l, bottom, -reveal));
      const lit = theme.night && (floor < 0 && shop || chance(id, side, floor, i) < theme.lit.share);
      m.use(lit ? 'enamel' : 'matte', lit ? 0.45 : 0);
      const glazing = lit ? pick(theme.lit.paints, chance(id, i, floor)) : pick(theme.glass, chance(id, side, i % 3));
      face(glazing, l, r, bottom, top, -reveal);
      m.use('matte');
      const frame = floor < 0 && shop ? pick(theme.shops.paints, chance(id, side)) : theme.frame;
      face(frame, middle - 0.031, middle + 0.031, bottom, top, -reveal + 0.012);
      face(frame, l, r, top - 0.51, top - 0.45, -reveal + 0.012);
      last = r;
    }
    face(paint, last, length, bottom, top);
  };

  const firstEnd = Math.min(high, GROUND);
  if (detail === 2 || (shop && detail)) {
    row(-0.18, firstEnd, shop ? 0.31 : 0.55, Math.min(firstEnd - 0.3, 3.1), Math.min(bay * (shop ? 0.42 : 0.28), 1.2), -1);
  } else if (shop) {
    m.use('matte');
    face(paint, 0, length, -0.18, firstEnd);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) * bay;
      face(theme.glass[0], u - bay * 0.41, u + bay * 0.41, 0.3, 3.21, 0.014);
    }
  } else patterned(-0.18, firstEnd);

  for (let y = GROUND, floor = 0; y < high; y += STOREY, floor++) {
    const end = Math.min(y + STOREY, high);
    const balcony = end - y > 1.45 && (floor === 0 || floor === 3);
    const top = Math.min(y + WINDOW_TOP, end - 0.18);
    if (detail === 2 && top > y + 1 && (floor < 2 || balcony)) {
      row(y, end, y + WINDOW_BASE, top, Math.min(bay * 0.28, 0.74), floor);
    } else patterned(y, end);
    if (balcony && length > 1.8) slab(y + WINDOW_BASE, 0.6, true);
  }
  slab(high - 0.12, 0.18, false);
  if (!shop) return;

  const shopPaint = pick(theme.shops.paints, chance(id, side));
  const cloth = pick(theme.shops.stripes, chance(id, side, 17));
  const l = 0.17 * bay, r = length - l;
  m.use('matte');
  face(shopPaint, l, r, 3.57, 4.04, 0.09);
  m.use('cloth');
  m.face(cloth, UP, point(l, 3.57, 0.08), point(r, 3.57, 0.08), point(r, 3.06, 0.97), point(l, 3.06, 0.97));
  face(dim(cloth, 0.81), l, r, 2.94, 3.06, 0.97);
  if (detail && length > 4) {
    const word = pick(SHOP_NAMES, chance(id, side, 47));
    const size = Math.min(0.157, bay / 9);
    const u = length / 2;
    const wordWidth = widthOf(word, size);
    const blade = (side: number, d: number, y: number) => point(u + side * 0.032, y, d);
    for (const side of [-1, 1]) {
      const normal: V = [tangent[0] * side, 0, tangent[1] * side];
      m.use('matte');
      m.face(shopPaint, normal, blade(side, 0.16, 3.63), blade(side, 0.16, 4.02), blade(side, 1.09, 4.02), blade(side, 1.09, 3.63));
      m.use('matte', theme.night ? 0.65 : 0);
      write(m, word, size, size * 0.105, hex(0xf3e7ce), normal,
        (x, y) => point(u + side * 0.04, 3.72 + y, 0.625 + side * (x - wordWidth / 2)));
    }
  }
}


/** Suppress sub-metre jogs only in the base mesh. Keep reversals and courtyard rings. */
function distantOutline(points: Point[]) {
  const ring = [...points];
  for (let i = ring.length - 1; i >= 0 && ring.length > 3; i--) {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
    if (segmentDistance(b, a, c) < 0.48 && distance(a, c) > 0.53) ring.splice(i, 1);
  }
  return ring;
}

function roofTop(m: Mason, paint: Paint, rings: readonly (readonly Point[])[], height: number) {
  if (rings.length === 1) {
    const outline = rings[0];
    try {
      const triangles = triangulate(outline);
      for (const [a, b, c] of triangles) m.face(paint, UP, at(outline[a], height), at(outline[b], height), at(outline[c], height));
      return;
    } catch {
      // The sweep also handles surveyed rings with touching or collinear edges.
    }
  }
  polygonRoof(rings, (a, b, c, d) => m.face(paint, UP, at(a, height), at(b, height), at(c, height), at(d, height)));
}

function drawBuilding(m: Mason, tile: Tile, building: Building, road: readonly StreetSegment[], theme: Theme, detail: Detail, spend: (front: Front, far: number) => Detail, focus?: Point) {
  const id = identity(building.id);
  let rings = building.rings.map((ring) => ring.map((p) => toWorld(tile, p)));
  const height = building.height ?? 12;
  if (building.id === OPERA_ROOF && rings[0].length === 43) {
    operaRoof(m, theme, rings[0], height);
    return;
  }
  if (!detail && rings.length === 1 && building.id !== OPERA_FRONT) rings = [distantOutline(rings[0])];
  const ring = rings[0];
  const paint = pick(theme.walls, chance(id, 5));
  const zinc = pick(theme.roof.paints, chance(id, 7));
  const roof = building.id === OPERA_FRONT ? undefined : mansard(rings, height);
  const avenueRoad = road.filter(({ name }) => name === AVENUE);
  const avenueFront = ring.map((a, i) => building.id !== OPERA_FRONT &&
    Boolean(frontage(a, ring[(i + 1) % ring.length], avenueRoad)));
  const streetSlopes = !roof && height >= 10 ? ring.map((a, i) =>
    avenueFront[i] && streetRoof(a, ring[(i + 1) % ring.length], rings)) : [];
  const eaves = roof?.eaves ?? (streetSlopes.some(Boolean) ? height - 2.85 : height);
  for (const outline of rings) {
    outline.forEach((a, i) => {
      const j = (i + 1) % outline.length;
      const b = outline[j];
      const length = distance(a, b);
      if (length < 0.014) return;
      const rhythm = 2.4 + chance(id, 33) * 0.58;
      const front: Front = { a, b, length, count: Math.max(1, Math.round(length / rhythm)), high: eaves, paint, id, side: i, shop: false, avenue: outline === ring && length > 3.4 && avenueFront[i] };
      const far = focus ? segmentDistance(focus, a, b) : 0;
      const [tx, tz] = toward(a, b);
      const seen = !focus || (focus[0] - a[0]) * tz - (focus[1] - a[1]) * tx > -12;
      const street = detail && seen && building.id !== OPERA_FRONT && outline === ring && far < 96 && length > 1.2 && frontage(a, b, road);
      front.shop = eaves >= 4.6 && length > 3.4 && (front.avenue || Boolean(street && chance(id, i, 31) < 0.75));
      facade(m, theme, front, street ? spend(front, far) : 0);
      if (roof && outline === ring) {
        const facing = length > 3.2 && Boolean(frontage(a, b, road));
        zincSlope(m, zinc, ring, roof, i, height, facing);
        if (detail && facing) dormers(m, theme, zinc, ring, roof, i);
      }
      const slope = outline === ring && streetSlopes[i];
      if (slope) {
        const [left, right, backRight, backLeft] = slope;
        m.base = at(left, eaves);
        const width = distance(left, right);
        m.use('satin', 0, -512 - width / Math.max(1, Math.round(width / 5.5)));
        m.face(zinc, UP, at(left, eaves), at(right, eaves), at(backRight, height), at(backLeft, height));
        m.use('satin');
        const [dx, dz] = toward(left, right);
        m.face(zinc, [-dx, 0, -dz], at(left, eaves), at(backLeft, height), at(backLeft, eaves));
        m.face(zinc, [dx, 0, dz], at(right, eaves), at(backRight, eaves), at(backRight, height));
        m.face(zinc, [-dz, 0, dx], at(backLeft, eaves), at(backRight, eaves), at(backRight, height), at(backLeft, height));
      }
    });
  }
  m.use(theme.roof.material);
  roofTop(m, dim(zinc, 0.93), roof ? [roof.ridge] : rings, roof ? height : eaves);
  if (roof && (detail || chance(id, 19) < 0.47)) chimneys(m, theme, roof.ridge, height, detail > 0);
  if (building.id === OPERA_FRONT) operaFront(m, theme, height);
}

export function drawBuildings(m: Mason, tile: Tile, road: readonly StreetSegment[], theme: Theme, detail: Detail, focus?: Point) {
  let allowance = detail === 2 ? 6100 : 2150;
  const buildings = focus ? [...tile.buildings].sort((a, b) => {
    const nearest = (building: Building) => Math.min(...building.rings[0].map((p) => distance(focus, toWorld(tile, p))));
    return nearest(a) - nearest(b);
  }) : tile.buildings;
  const spend = ({ count, length, high, shop }: Front, far: number): Detail => {
    const balconies = high > GROUND + 3 * STOREY + 1.45 ? 2 : high > GROUND + 1.45 ? 1 : 0;
    const simple = (shop && length > 4 ? 142 : 0) + 26 + balconies * (16 + Math.ceil(length / 0.38) * 2) + (shop ? 18 * count + 12 : 0);
    const fine = simple + (shop ? 0 : 18 * count) + 64 * count;
    if (detail === 2 && far < 72 && fine <= allowance) {
      allowance -= fine;
      return 2;
    }
    if (simple > allowance) return 0;
    allowance -= simple;
    return 1;
  };
  for (const building of buildings) drawBuilding(m, tile, building, road, theme, detail, spend, focus);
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

