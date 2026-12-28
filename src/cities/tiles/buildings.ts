import { triangulate } from '../../gl3d/faces';
import { chance, dim, hex, mix, pick, type Mason, type Paint, type V } from '../mason';
import { widthOf, write } from '../letters';
import type { Theme } from '../theme';
import type { Point } from './grid';
import { OPERA_FRONT, OPERA_ROOF, operaFront, operaRoof } from './opera';
import { area, distance, inRing, offset, segmentDistance, toward } from './plan';
import { chimneys, dormers, mansard, zincSlope } from './roofs';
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
  let nearest: StreetSegment | undefined, setback = 14;
  for (const street of road) {
    const { a, b, width, path } = street;
    if (path) continue;
    const d = segmentDistance(middle, a, b);
    if (d > 0.1 && d - width / 2 < setback && segmentDistance(outside, a, b) < d - 0.33) {
      nearest = street;
      setback = d - width / 2;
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
export function facadeStoreys(height: number, style: number) {
  const ground = Math.min(height, GROUND_BASE + style * GROUND_VARIATION);
  const upper = height - ground;
  const floors = Math.round(upper / (STOREY_BASE + style * STOREY_VARIATION));
  return { ground, floors, storey: upper / Math.max(1, floors) };
}
const SHOP_NAMES = ['CAFE NACRE', 'ORBEL', 'FLEURS', 'VELOR', 'LIBRAIRIE', 'ATELIER', 'THE NOIR', 'PAPIER', 'MORILLE', 'LUTIN', 'BOIS', 'IVOIRE'];
const AVENUE = "Avenue de l'Opéra";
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

function facade(m: Mason, theme: Theme, front: Front, detail: Detail, signs?: Mason) {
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
    m.use('matte', theme.night ? 1 : 0, -(width + FACADE_STYLE_STEP * style + (shop ? STOREFRONT_SEED : 0)));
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
      m.use('matte');
      const frame = floor < 0 && shop ? pick(theme.shops.paints, chance(id, side)) : theme.frame;
      face(frame, Math.max(l, middle - 0.031), Math.min(r, middle + 0.031), bottom, top, -reveal + 0.012);
      face(frame, l, r, top - 0.51, top - 0.45, -reveal + 0.012);
      last = r;
    }
    face(paint, last, length, bottom, top);
  };

  if (front.cutBays) {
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
      const balcony = street && (style !== 3 && floor === 0 || style !== 1 && floor === floors - 2 && floor > 0);
      if (detail === 2 && (floor === 0 || balcony)) {
        row(y, end, y + storey * 0.16, y + storey * (0.78 + style * 0.025),
          Math.min(bay * (0.24 + style * 0.025), 0.83), floor);
      } else patterned(y, end);
      if (balcony && length > 1.8) slab(y + storey * 0.15, 0.52, true);
    }
    if (!floors) {
      m.use('matte');
      face(paint, 0, length, ground, high);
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
    m.use('matte');
    face(shopPaint, l, r, base, base + fascia, 0.084);
    if (chance(id, seed, 19) < 0.56) {
      m.use('cloth');
      const depth = 0.57 + chance(id, seed, 37) * 0.4;
      m.face(cloth, UP, point(l, base, 0.08), point(r, base, 0.08), point(r, base - 0.37, depth), point(l, base - 0.37, depth));
      face(dim(cloth, 0.81), l, r, base - 0.46, base - 0.37, depth);
    }
    if (!signs) continue;
    const word = pick(SHOP_NAMES, chance(id, seed, 47));
    const size = Math.min(0.32, (r - l - 0.25) / widthOf(word, 1));
    const middle = (l + r) / 2, width = widthOf(word, size);
    signs.base = at(a, high);
    signs.use('matte', theme.night ? 0.70 : 0.14);
    write(signs, word, size, size * 0.105, hex(0xf6e4be), out,
      (x, y) => point(middle + width / 2 - x, base + (fascia - size) / 2 + y, 0.092));

    if (unit !== 0 || unitWidth < 5.5) continue;
    const short = word.split(' ').at(-1)!;
    const bladeSize = Math.min(0.19, 0.74 / widthOf(short, 1));
    const u = l + 0.64;
    const blade = (side: number, d: number, y: number) => point(u + side * 0.025, y, d);
    for (const side of [-1, 1]) {
      const normal: V = [tangent[0] * side, 0, tangent[1] * side];
      signs.use('matte');
      signs.face(shopPaint, normal, blade(side, 0.18, base - 0.46), blade(side, 0.18, base - 0.07),
        blade(side, 1.07, base - 0.07), blade(side, 1.07, base - 0.46));
      signs.use('matte', theme.night ? 0.65 : 0);
      write(signs, short, bladeSize, bladeSize * 0.105, hex(0xf3e7ce), normal,
        (x, y) => point(u + side * 0.033, base - 0.36 + y, 0.62 + side * (x - widthOf(short, bladeSize) / 2)));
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

function drawBuilding(m: Mason, tile: Tile, building: Building, road: readonly StreetSegment[], theme: Theme, detail: Detail, spend: (front: Front, far: number) => Detail, signs: Mason, focus?: Point) {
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
  const parapet = !roof && height >= 9 && building.id !== OPERA_FRONT ? 0.34 : 0;
  const eaves = roof?.eaves ?? height - parapet;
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
      front.shop = !building.monument && eaves >= 4.6 && length > 3.1 &&
        Boolean(facing?.lap || facing?.name === AVENUE || (close && chance(id, i, 31) < 0.57));
      facade(m, theme, front, lowFixture ? detail : close ? spend(front, far) : 0,
        front.shop && close && far < 46 ? signs : undefined);
      if (roof) {
        const windows = length > 3.2 && Boolean(facing);
        const slope = ringIndex === 0 ? roof : { ...roof, ...roof.courts[ringIndex - 1] };
        zincSlope(m, zinc, outline, slope, i, height, windows);
        if (detail && windows && far < 82) dormers(m, theme, zinc, outline, roof, i);
      }
      if (parapet) {
        m.use('satin');
        m.face(zinc, [tz, 0, -tx], at(a, eaves), at(b, eaves), at(b, height), at(a, height));
      }
    });
  }
  m.use(theme.roof.material);
  roofTop(m, dim(zinc, 0.93), roof ? [roof.ridge, ...roof.courts.map(({ ridge }) => ridge)] : rings, height);
  if (roof && (detail || chance(id, 19) < 0.47)) chimneys(m, theme, roof.ridge, height, detail > 0);
  if (building.id === OPERA_FRONT) operaFront(m, theme, height);
}

export function drawBuildings(m: Mason, signs: Mason, tile: Tile, road: readonly StreetSegment[], theme: Theme, detail: Detail, focus?: Point) {
  let allowance = detail === 2 ? 6100 : 2150;
  const buildings = focus ? [...tile.buildings].sort((a, b) => {
    const nearest = (building: Building) => Math.min(...building.rings[0].map((p) => distance(focus, toWorld(tile, p))));
    return nearest(a) - nearest(b);
  }) : tile.buildings;
  const spend = ({ count, length, high, style }: Front, far: number): Detail => {
    const { floors } = facadeStoreys(high, style);
    const balconies = floors > 2 ? 2 : Number(floors > 0);
    const simple = 4 + balconies * (16 + Math.ceil(length / 0.38) * 2);
    const fine = simple + 64 * count;
    if (detail === 2 && far < 72 && fine <= allowance) {
      allowance -= fine;
      return 2;
    }
    if (simple > allowance) return 0;
    allowance -= simple;
    return 1;
  };
  for (const building of buildings) drawBuilding(m, tile, building, road, theme, detail, spend, signs, focus);
}

/** Low-quality distant frontages keep the IGN outlines and flat window shader. */
export function drawSkylineBuilding(m: Mason, building: Building, outline: readonly Point[], theme: Theme) {
  const high = building.height ?? 12;
  const ring = distantOutline(outline);
  if (high < 5 || (building.height === null && Math.abs(area(ring)) < 70)) return;
  const id = identity(building.id);
  const style = Math.floor(chance(id, 33) * 4);
  const paint = pick(theme.walls, chance(id, 5));
  for (const [side, a] of ring.entries()) {
    const b = ring[(side + 1) % ring.length], length = distance(a, b);
    if (length < 0.014) continue;
    facade(m, theme, { a, b, length, count: Math.max(1, Math.round(length / 2.6)), high, style, paint, id, side,
      shop: false, street: false, lowFixture: false }, 0);
  }
  m.use(theme.roof.material);
  roofTop(m, pick(theme.roof.paints, chance(id, 7)), [ring], high);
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

