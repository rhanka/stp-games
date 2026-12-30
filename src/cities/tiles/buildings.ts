import { triangulate } from '../../gl3d/faces';
import { chance, dim, mix, pick, type Mason, type Paint, type V } from '../mason';
import type { Theme } from '../theme';
import type { Point } from './grid';
import { OPERA_FRONT, OPERA_ROOF, operaFront, operaRoof } from './opera';
import { area, distance, inRing, offset, segmentDistance, toward } from './plan';
import { chimneys, dormers, mansard, zincCrown, zincSlope } from './roofs';
import { SHOP_NAMES, SHOP_SIGN_SEED } from './shopSigns';
import { at, type Detail, type StreetSegment } from './streets';
import { polygonRoof } from './surface';
import { toWorld, type Building, type Tile } from './tile';
import { drawTree } from './trees';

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
  let nearest: StreetSegment | undefined, setback = Infinity;
  for (const street of road) {
    const { a, b, width, path } = street;
    if (path && !street.name) continue;
    const d = segmentDistance(middle, a, b);
    const recess = d - width / 2;
    const [dx, dz] = toward(a, b);
    // Plazas and their pavements can set a shop well back from the carriageway.
    const limit = Math.abs(dx * along[0] + dz * along[1]) > 0.70 ? 33 : 14;
    if (d > 0.1 && recess < Math.min(limit, setback) && segmentDistance(outside, a, b) < d - 0.33) {
      nearest = street;
      setback = recess;
    }
  }
  return nearest;
}

// Keep the geometry and the low-cost window pattern on the same grid.
export const GROUND_BASE = 3.65;
export const GROUND_VARIATION = 0.22;
export const STOREY_BASE = 2.75;
export const STOREY_VARIATION = 0.15;
export const FACADE_STYLE_STEP = 16;
export const STOREFRONT_SEED = 4 * FACADE_STYLE_STEP;
export const MODELED_BALCONY_SEED = 2 * STOREFRONT_SEED;
export function facadeStoreys(height: number, style: number) {
  const ground = Math.min(height, GROUND_BASE + style * GROUND_VARIATION);
  const upper = height - ground;
  const floors = Math.round(upper / (STOREY_BASE + style * STOREY_VARIATION));
  return { ground, floors, storey: upper / Math.max(1, floors) };
}
export const BALCONY_SEED = 320;
const RICHELIEU_CORNER = 'BATIMENT0000000245183722';

interface Front {
  a: Point;
  b: Point;
  length: number;
  count: number;
  high: number;
  style: number;
  paint: Paint;
  id: number;
  side: number;
  shop: boolean;
  street: boolean;
  lowFixture: boolean;
  shortBayPhase?: number;
  cutBays?: boolean;
}

function facade(m: Mason, theme: Theme, front: Front, detail: Detail) {
  const { a, b, length, count, high, paint, id, side, shop, street, lowFixture, style } = front;
  const tangent = toward(a, b);
  const [nx, nz] = [tangent[1], -tangent[0]];
  const out: V = [nx, 0, nz];
  const point = (u: number, y: number, from = 0): V => [a[0] + tangent[0] * u + nx * from, y, a[1] + tangent[1] * u + nz * from];
  const face = (color: Paint, l: number, r: number, bottom: number, top: number, depth = 0) => {
    if (r > l && top > bottom) m.face(color, out, point(l, bottom, depth), point(r, bottom, depth), point(r, top, depth), point(l, top, depth));
  };
  const bay = length / count;
  const trim = mix(paint, theme.trim, 0.32);
  const { ground, floors, storey } = facadeStoreys(high, style);
  const modeledBalconies = detail > 0 && street && length > 2.4;
  m.base = at(a, high);
  if (lowFixture) {
    m.use('matte');
    face(dim(paint, 0.78), 0, length, 0.16, high - 0.09);
    face(trim, 0, length, high - 0.09, high, 0.012);
    if (detail && length > 1.5) {
      face(theme.rail, 0, length, high + 0.39, high + 0.43);
      const posts = Math.ceil(length / 0.85);
      for (let i = 0; i <= posts; i++) {
        const u = i * length / posts;
        face(theme.rail, Math.max(0, u - 0.022), Math.min(length, u + 0.022), high, high + 0.39);
      }
    }
    return;
  }
  const patterned = (bottom: number, top: number) => {
    // The seed gives the window proportions. Interpolate phase across the face
    // so the seed's half-float rounding cannot accumulate from bay to bay.
    const width = front.shortBayPhase === undefined ? bay : 2.6;
    const seed = width + FACADE_STYLE_STEP * style + (shop ? STOREFRONT_SEED : 0) +
      (modeledBalconies ? MODELED_BALCONY_SEED : 0);
    m.use('matte', theme.night ? 1 : 0, -seed);
    const phase = (front.shortBayPhase ?? 0) / width;
    if (top > bottom) m.face(paint, out, point(0, bottom), point(length, bottom), point(length, top), point(0, top),
      [phase, front.shortBayPhase === undefined ? count : phase + length / width]);
  };
  if (front.shortBayPhase !== undefined) m.base = at(offset(a, tangent, -front.shortBayPhase), high);
  const cornice = () => {
    if (!street || high < 7) return;
    m.use('matte');
    face(trim, 0, length, ground - 0.15, ground, 0.04);
    face(trim, 0, length, high - 0.26, high, 0.07);
  };

  const slab = (bottom: number, depth: number) => {
    m.use('matte');
    face(trim, 0, length, bottom - 0.18, bottom, depth);
    m.face(dim(trim, 0.78), DOWN, point(0, bottom - 0.18), point(length, bottom - 0.18),
      point(length, bottom - 0.18, depth), point(0, bottom - 0.18, depth));
    m.face(trim, UP, point(0, bottom), point(length, bottom), point(length, bottom, depth), point(0, bottom, depth));
    const foot = bottom + 0.06;
    m.base = point(0, foot, depth);
    m.use('satin', theme.night ? 0.09 : 0, -BALCONY_SEED);
    const span = Math.max(1, Math.round(length / 0.46));
    m.face(theme.rail, out, point(0, foot, depth), point(length, foot, depth),
      point(length, foot + 0.82, depth), point(0, foot + 0.82, depth), [0, span]);
    m.base = at(a, high);
  };

  const row = (base: number, end: number, bottom: number, top: number, half: number, floor: number) => {
    m.use('matte');
    face(paint, 0, length, base, bottom);
    face(paint, 0, length, top, end);
    const reveal = 0.23;
    let last = 0;
    const pitch = front.cutBays ? 2.6 : bay;
    const phase = front.cutBays ? front.shortBayPhase ?? 0 : 0;
    for (let i = 0; i < Math.ceil((phase + length) / pitch); i++) {
      const middle = (i + 0.5) * pitch - phase;
      const l = Math.max(front.cutBays ? 0.012 : 0, middle - half);
      const r = Math.min(length - (front.cutBays ? 0.012 : 0), middle + half);
      if (r - l < 0.045) continue;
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
      if (!theme.night && floor >= 0 && chance(id, side, floor, i, 81) < 0.46) {
        m.use('matte');
        const curtain = mix(paint, glazing, 0.36 + 0.35 * chance(id, floor, i, 9));
        const mid = (l + r) / 2;
        face(curtain, chance(id, floor, i, 11) < 0.5 ? l : mid, mid, bottom + 0.08, top - 0.07, -reveal + 0.005);
        face(curtain, mid, chance(id, floor, i, 12) < 0.68 ? r : mid, bottom + 0.08, top - 0.07, -reveal + 0.005);
      }
      m.use('matte');
      const frame = floor < 0 && shop ? pick(theme.shops.paints, chance(id, side)) : theme.frame;
      face(frame, Math.max(l, middle - 0.031), Math.min(r, middle + 0.031), bottom, top, -reveal + 0.012);
      face(frame, l, r, top - 0.51, top - 0.45, -reveal + 0.012);
      last = r;
    }
    face(paint, last, length, bottom, top);
  };

  const balconyAt = (floor: number) =>
    floor === Math.min(1, floors - 1) || (floors >= 4 && floor === Math.min(4, floors - 1));
  if (front.cutBays && detail === 2) {
    patterned(-0.18, ground);
    for (let floor = 0; floor < floors; floor++) {
      const h = ground + floor * storey;
      row(h, h + storey, h + 0.17 * storey, h + 0.79 * storey, 0.68, floor);
    }
  } else if (high < 3.2 || (length < 1.2 && front.shortBayPhase === undefined)) {
    m.use('matte');
    face(paint, 0, length, -0.18, high);
  } else if (detail === 0 || front.shortBayPhase !== undefined) {
    patterned(-0.18, high);
  } else {
    if (!shop && detail === 2) row(-0.18, ground, 0.55, ground - 0.65, Math.min(bay * 0.28, 0.74), -1);
    else patterned(-0.18, ground);
    for (let floor = 0; floor < floors; floor++) {
      const y = ground + floor * storey, end = y + storey;
      const balcony = balconyAt(floor);
      if (detail === 2 && (floor === 0 || balcony)) {
        row(y, end, y + storey * 0.16, y + storey * (0.78 + style * 0.025),
          Math.min(bay * (0.24 + style * 0.025), 0.83), floor);
      } else patterned(y, end);
    }
    if (!floors) {
      m.use('matte');
      face(paint, 0, length, ground, high);
    }
  }
  if (modeledBalconies) {
    for (let floor = 0; floor < floors; floor++) {
      if (balconyAt(floor)) slab(ground + (floor + 0.15) * storey, 0.61);
    }
  }
  cornice();
  if (!shop) return;

  const units = Math.max(1, Math.round(length / 8.5));
  for (let unit = 0; unit < units; unit++) {
    const seed = unit + side * 23;
    const shopPaint = pick(theme.shops.paints, chance(id, seed, 16));
    const cloth = pick(theme.shops.stripes, chance(id, seed, 17));
    const unitWidth = length / units;
    const l = unitWidth * unit + Math.min(0.45, unitWidth * 0.11);
    const r = unitWidth * (unit + 1) - Math.min(0.45, unitWidth * 0.11);
    const base = ground - 0.69;
    const fascia = chance(id, seed, 18) < 0.5 ? 0.43 : 0.59;
    const sign = Math.floor(chance(id, seed, 47) * SHOP_NAMES.length);
    const word = SHOP_NAMES[sign];
    const title = Math.min(r - l, word.length * 0.29);
    const pad = (r - l - title) / 2;
    const phase = pad * word.length / title;
    m.base = point(l, base + (fascia - 0.26) / 2, 0.084);
    m.use('matte', theme.night ? 0.44 : 0, -(SHOP_SIGN_SEED + sign));
    m.face(shopPaint, out, point(l, base, 0.084), point(r, base, 0.084),
      point(r, base + fascia, 0.084), point(l, base + fascia, 0.084), [word.length + phase, -phase]);
    m.base = at(a, high);
    if (chance(id, seed, 19) < 0.56) {
      m.use('cloth');
      const depth = 0.57 + chance(id, seed, 37) * 0.4;
      m.face(cloth, UP, point(l, base, 0.08), point(r, base, 0.08), point(r, base - 0.37, depth), point(l, base - 0.37, depth));
      face(dim(cloth, 0.81), l, r, base - 0.46, base - 0.37, depth);
    }
  }
}


/** Suppress sub-metre jogs only in the base mesh. Keep reversals and courtyard rings. */
function distantOutline(points: readonly Point[]) {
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
  const areaOnGround = Math.abs(area(rings[0]));
  // Near the squares the IGN inventory includes small fixtures without a height.
  const lowFixture = building.height === null && !building.monument && areaOnGround < 70;
  const height = building.height ?? (lowFixture ? (areaOnGround < 12 ? 0.52 : 0.82) : 12);
  if (building.id === OPERA_ROOF && rings[0].length === 43) {
    operaRoof(m, theme, rings[0], height);
    return;
  }
  if (!detail && rings.length === 1 && building.id !== OPERA_FRONT && building.id !== RICHELIEU_CORNER) {
    rings = [distantOutline(rings[0])];
  }
  const ring = rings[0];
  const paint = pick(theme.walls, chance(id, 5));
  const zinc = pick(theme.roof.paints, chance(id, 7));
  const style = Math.floor(chance(id, 33) * 4);
  const roof = building.id === OPERA_FRONT ? undefined : mansard(rings, height, 2.7 + style * 0.35);
  const crown = !roof && !building.monument && (height >= 9 || height >= 6.8 && areaOnGround >= 42);
  const eaves = roof?.eaves ?? height - (crown ? Math.min(3 + style * 0.2, height * 0.25) : 0);
  const facingRoad = ring.map((a, i) => frontage(a, ring[(i + 1) % ring.length], road));
  for (const [ringIndex, outline] of rings.entries()) {
    let perimeter = 0;
    outline.forEach((a, i) => {
      const j = (i + 1) % outline.length;
      const b = outline[j];
      const length = distance(a, b);
      const phase = perimeter % 2.6;
      perimeter += length;
      if (length < 0.014) return;
      const rhythm = 2.18 + style * 0.29 + chance(id, 29) * 0.28;
      const facing = outline === ring && building.id !== OPERA_FRONT ? facingRoad[i] : undefined;
      const front: Front = { a, b, length, count: Math.max(1, Math.round(length / rhythm)), high: eaves, paint, id, side: i, style,
        shop: false, street: Boolean(facing), lowFixture };
      if (outline === ring && eaves > 8 && (length < 1.6 || building.id === OPERA_FRONT && length < 3.2)) {
        // Continue the bay rhythm around surveyed curves and narrow stone piers.
        front.shortBayPhase = phase;
        front.cutBays = building.id === RICHELIEU_CORNER && i >= 6 && i <= 25;
      }
      const far = focus ? segmentDistance(focus, a, b) : 0;
      const [tx, tz] = toward(a, b);
      const seen = !focus || (focus[0] - a[0]) * tz - (focus[1] - a[1]) * tx > -12;
      const close = detail && seen && far < 72 && length > 1.2 && facing;
      front.shop = !building.monument && eaves >= 4.45 && length > 2.35 && Boolean(facing);
      facade(m, theme, front, lowFixture ? detail : close ? spend(front, far) : 0);
      if (roof) {
        const windows = length > 3.2 && ringIndex === 0;
        const slope = ringIndex === 0 ? roof : { ...roof, ...roof.courts[ringIndex - 1] };
        zincSlope(m, zinc, outline, slope, i, height, windows);
        if (detail && windows && far < 82) dormers(m, theme, zinc, outline, roof, i);
      }
      if (crown) zincCrown(m, zinc, a, b, eaves, height, ringIndex === 0);
    });
  }
  m.use(theme.roof.material);
  roofTop(m, dim(zinc, 0.93), roof ? [roof.ridge, ...roof.courts.map(({ ridge }) => ridge)] : rings, height);
  if (roof || crown) chimneys(m, theme, roof?.ridge ?? ring, height, detail > 0);
  if (building.id === OPERA_FRONT) operaFront(m, theme, height);
}

export function drawBuildings(m: Mason, tile: Tile, road: readonly StreetSegment[], theme: Theme, detail: Detail,
  focus?: Point, opera = m) {
  let allowance = detail === 2 ? 6100 : 2150;
  const buildings = focus ? tile.buildings.map((building) => ({
    building, distance: building.rings[0].reduce((nearest, p) => Math.min(nearest, distance(focus, toWorld(tile, p))), Infinity),
  })).sort((a, b) => a.distance - b.distance).map(({ building }) => building) : tile.buildings;
  const spend = ({ count, high, style }: Front, far: number): Detail => {
    const { floors } = facadeStoreys(high, style);
    const balconies = floors > 2 ? 2 : Number(floors > 0);
    const simple = 4 + balconies * 8;
    const fine = simple + 64 * count;
    if (detail === 2 && far < 72 && fine <= allowance) {
      allowance -= fine;
      return 2;
    }
    if (simple > allowance) return 0;
    allowance -= simple;
    return 1;
  };
  for (const building of buildings) {
    const landmark = building.id === OPERA_FRONT || building.id === OPERA_ROOF;
    if (landmark && detail && opera !== m) continue;
    drawBuilding(landmark ? opera : m, tile, building, road, theme, landmark ? 0 : detail, spend, focus);
  }
}

export function drawGreen(m: Mason, tile: Tile, theme: Theme, detail: Detail, streets: readonly StreetSegment[]) {
  if (!detail) return;
  const roads = streets.filter(({ path }) => !path);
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
      if (roads.some(({ a, b, width }) => segmentDistance(p, a, b) < width / 2 + 0.9)) continue;
      const h = 4.5 + chance(seed, i, 3) * 3.4;
      drawTree(m, theme, at(p, 0), h, seed + i, detail === 2);
    }
  });
}

