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

// Keep the geometry and the low-cost window pattern on the same grid.
const GROUND = 4.3;
const STOREY = 3.14;
const WINDOW_BASE = 0.37;
const WINDOW_TOP = 2.55;
const SHOP_NAMES = ['NACRELUNE', 'ORBELUME', 'LUNORVE', 'VELORIVE'];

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
}

function facade(m: Mason, theme: Theme, front: Front, detail: Detail) {
  const { a, b, length, count, high, paint, id, side, shop } = front;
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
  if (!detail || high < 3 || length < 1.2) {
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
    const posts = Math.max(2, Math.ceil(length / 0.38));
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
  if (detail === 2 || shop) {
    row(-0.18, firstEnd, shop ? 0.31 : 0.55, Math.min(firstEnd - 0.3, 3.1), Math.min(bay * (shop ? 0.42 : 0.28), 1.2), -1);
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
  if (length > 4) {
    const word = pick(SHOP_NAMES, chance(id, side, 47));
    const size = Math.min(0.28, (r - l) / 11);
    m.use('matte', theme.night ? 0.65 : 0);
    write(m, word, size, 0.032, hex(0xf3e7ce), out, (x, y) => point((length + widthOf(word, size)) / 2 - x, 3.65 + y, 0.10));
  }
}


function drawBuilding(m: Mason, tile: Tile, building: Building, road: readonly StreetSegment[], theme: Theme, detail: Detail, spend: (front: Front, far: number) => Detail, focus?: Point) {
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
    outline.forEach((a, i) => {
      const j = (i + 1) % outline.length;
      const b = outline[j];
      const length = distance(a, b);
      if (length < 0.014) return;
      const rhythm = 2.4 + chance(id, 33) * 0.58;
      const front: Front = { a, b, length, count: Math.max(1, Math.round(length / rhythm)), high: eaves, paint, id, side: i, shop: false };
      const far = focus ? segmentDistance(focus, a, b) : 0;
      const street = detail && building.id !== OPERA_FRONT && outline === ring && far < 96 && length > 1.2 && frontage(a, b, road);
      if (street) front.shop = eaves >= 4.6 && length > 3.4 && chance(id, i, 31) < 0.75;
      facade(m, theme, front, street ? spend(front, far) : 0);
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
  let allowance = detail === 2 ? 2800 : 1700;
  const buildings = focus ? [...tile.buildings].sort((a, b) => {
    const nearest = (building: Building) => Math.min(...building.rings[0].map((p) => distance(focus, toWorld(tile, p))));
    return nearest(a) - nearest(b);
  }) : tile.buildings;
  const spend = ({ count, length, high, shop }: Front, far: number): Detail => {
    const balconies = high > GROUND + 3 * STOREY + 1.45 ? 2 : high > GROUND + 1.45 ? 1 : 0;
    const simple = (shop && length > 4 ? 96 : 0) + 26 + balconies * (16 + Math.ceil(length / 0.38) * 2) + (shop ? 18 * count + 12 : 0);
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

