import { write, widthOf } from '../letters';
import { chance, dim, hex, mix, paints, pick, type Mason, type Paint, type V } from '../mason';
import type { Theme } from '../theme';
import { contains, type Point } from './grid';
import { distance, inRing, offset, segmentDistance, toward } from './plan';
import { ASPHALT, PAVEMENT, at, pavementWidth, type Detail, type StreetSegment } from './streets';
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
  const glass = hex(theme.night ? 0x46516b : 0x536a75);
  const tire = hex(0x262a2c), bumper = hex(0x333a3c), chrome = hex(0xb0b7b4);
  const wagon = chance(seed, 13) < 0.47;
  m.base = point(0, 0, 0);
  m.use('enamel');
  const profile = [
    // z, half-width, sill, beltline
    [-2.12, 0.65, 0.34, 0.76], [-1.82, 0.88, 0.29, 0.88],
    [-0.74, 0.91, 0.27, 0.89], [0.94, 0.91, 0.26, 0.88],
    [1.85, 0.86, 0.31, 0.77], [2.12, 0.63, 0.34, 0.64],
  ];
  for (let i = 1; i < profile.length; i++) {
    const [az, ax, ay, ah] = profile[i - 1], [bz, bx, by, bh] = profile[i];
    m.face(color, up, point(-ax, ah, az), point(ax, ah, az), point(bx, bh, bz), point(-bx, bh, bz));
    for (const side of [-1, 1]) {
      const out: V = [across[0] * side, 0, across[1] * side];
      m.face(color, out, point(side * (ax - 0.095), ay, az), point(side * (bx - 0.095), by, bz),
        point(side * bx, bh - 0.08, bz), point(side * ax, ah - 0.08, az));
      m.face(dim(color, 1.12), out, point(side * ax, ah - 0.08, az), point(side * bx, bh - 0.08, bz),
        point(side * bx, bh, bz), point(side * ax, ah, az));
    }
  }
  const near = wagon ? -1.71 : -1.48, far = 1.03;
  const rear = wagon ? -1.40 : -0.86, front = 0.35;
  const top = wagon ? 1.48 : 1.39;
  const topWidth = wagon ? 0.65 : 0.61;
  m.face(color, up, point(-topWidth, top, rear), point(topWidth, top, rear),
    point(topWidth, top, front), point(-topWidth, top, front));
  for (const [bottom, ceiling, sign] of [[near, rear, -1], [far, front, 1]]) {
    const out: V = [way[0] * sign, 0, way[1] * sign];
    const windscreen = (u: number, v: number, depth = 0) => point(u * (0.78 + (topWidth - 0.78) * v),
      0.875 + (top - 0.875) * v, bottom + (ceiling - bottom) * v + sign * depth);
    m.face(color, out, windscreen(-1, 0), windscreen(1, 0), windscreen(1, 1), windscreen(-1, 1));
    m.face(glass, out, windscreen(-0.92, 0.10, 0.005), windscreen(0.92, 0.10, 0.005),
      windscreen(0.90, 0.91, 0.005), windscreen(-0.90, 0.91, 0.005));
  }
  for (const [z, w, low, high] of [profile[0], profile.at(-1)!]) {
    const out: V = [way[0] * Math.sign(z), 0, way[1] * Math.sign(z)];
    m.face(color, out, point(-w, low, z), point(w, low, z), point(w, high, z), point(-w, high, z));
    box(bumper, 0, 0.41, z, w * 1.97, 0.13, 0.045, z < 0 ? 'b' : 'f');
    box(chrome, 0, 0.56, z * 1.012, 0.38, 0.10, 0.01, z < 0 ? 'b' : 'f');
  }
  for (const side of [-1, 1]) {
    const out: V = [across[0] * side, 0, across[1] * side];
    const sideGlass = (u: number, v: number, depth = 0) => {
      const back = near + v * (rear - near), ahead = far + v * (front - far);
      return point(side * (0.805 + v * (topWidth - 0.805) + depth), 0.875 + v * (top - 0.875), back + u * (ahead - back));
    };
    m.use('enamel');
    m.face(color, out, sideGlass(0, 0), sideGlass(1, 0), sideGlass(1, 1), sideGlass(0, 1));
    for (const [lo, hi, tint] of [[0.07, 0.52, 0.77], [0.55, 0.92, 1]]) {
      m.face(dim(glass, tint), out, sideGlass(lo, 0.1, 0.005), sideGlass(hi, 0.1, 0.005),
        sideGlass(hi, 0.91, 0.005), sideGlass(lo, 0.91, 0.005));
    }
    box(color, 0.87 * side, 0.99, 0.70, 0.15, 0.12, 0.21);
    box(bumper, 0.908 * side, 0.82, -0.31, 0.012, 0.026, 0.16, side < 0 ? 'l' : 'r');
    for (const z of [-1.33, 1.24]) {
      m.use('matte');
      const ring = (radius: number, x: number, i: number) => {
        const angle = i * Math.PI / 6;
        return point(x * side, 0.34 + Math.sin(angle) * radius, z + Math.cos(angle) * radius);
      };
      for (let i = 0; i < 12; i++) {
        m.face(tire, out, ring(0.34, 0.928, i), ring(0.34, 0.928, i + 1),
          ring(0.21, 0.936, i + 1), ring(0.21, 0.936, i));
        m.face(i % 2 ? chrome : mix(chrome, tire, 0.45), out,
          point(0.934 * side, 0.34, z), ring(0.21, 0.936, i), ring(0.21, 0.936, i + 1));
      }
    }
    m.use('enamel', theme.night ? 0.48 : 0);
    box(hex(0xe7dcc3), side * 0.46, 0.59, 2.125, 0.26, 0.09, 0.01, 'f');
    box(hex(0xb54336), side * 0.48, 0.69, -2.125, 0.26, 0.11, 0.01, 'b');
  }
}

type Fixture = 'bollard' | 'bench' | 'column' | 'people' | 'terrace' | 'kiosk' | 'bicycle';
const SIZE: Record<Fixture, readonly [radius: number, setback: number]> = {
  bollard: [0.32, 0.53], bench: [1.02, 1.56], people: [0.93, 2.58], column: [0.77, 1.53],
  terrace: [1.26, 3.02], kiosk: [1.13, 2.87], bicycle: [0.91, 2.29],
};

function fixture(m: Mason, kind: Fixture, p: Point, way: Point, seed: number, theme: Theme, detail: Detail) {
  const base = at(p, PAVEMENT);
  const iron = hex(theme.night ? 0x374052 : 0x364a41);
  const box = (paint: Paint, d: number, y: number, w: number, h: number, l: number) =>
    m.box(paint, at(offset(p, way, d), PAVEMENT + y), [w, h, l], Math.atan2(way[0], way[1]));
  m.base = base;
  m.use('matte');
  switch (kind) {
    case 'terrace': {
      const wicker = hex(0xb28b5f), fabric = pick(theme.shops.stripes, chance(seed, 12));
      const across: Point = [way[1], -way[0]];
      m.turn(iron, base, [[0.28, 0.02], [0.045, 0.13], [0.045, 0.69]], 4);
      m.turn(fabric, base, [[0.49, 0.69], [0.49, 0.75], [0, 0.75]], 6);
      for (const side of [-1, 1]) {
        const seat = offset(p, way, side * 0.83);
        const angle = Math.atan2(way[0], way[1]);
        m.box(wicker, at(seat, PAVEMENT + 0.43), [0.43, 0.07, 0.41], angle, 'ubf');
        m.box(iron, at(offset(seat, way, side * 0.19), PAVEMENT + 0.65), [0.43, 0.43, 0.047], angle, 'bf');
        m.box(fabric, at(offset(seat, way, side * 0.19), PAVEMENT + 0.73), [0.36, 0.24, 0.061], angle, 'bf');
        for (const x of [-0.16, 0.16]) {
          m.box(iron, at(offset(seat, across, x), PAVEMENT + 0.22), [0.032, 0.44, 0.27], angle, 'lrbf');
        }
      }
      if (detail === 2 && chance(seed, 23) < 0.62) {
        m.use('ceramic', theme.night ? 0.18 : 0);
        box(hex(0xe8cc9d), 0.14, 0.796, 0.12, 0.09, 0.12);
        m.use('matte');
        const coat = pick(theme.crowd.paints, chance(seed, 32));
        m.turn(coat, at(offset(p, way, -0.83), PAVEMENT), [[0.17, 0.45], [0.21, 0.94], [0.12, 1.02]], 4);
        m.turn(hex(0xab785b), at(offset(p, way, -0.82), PAVEMENT), [[0.096, 0.99], [0.12, 1.12], [0, 1.26]], 5);
      }
      break;
    }
    case 'kiosk': {
      const green = hex(theme.night ? 0x324e56 : 0x315647);
      m.turn((band, side) => band === 1 && side % 2 === 0 ? hex(0x49676a) : green, base,
        [[0.84, 0], [0.84, 1.02], [0.84, 2.23], [0.99, 2.27]], 8);
      m.use('satin');
      m.turn(green, base, [[1.08, 2.27], [1.06, 2.43], [0.62, 2.73], [0.17, 2.93], [0, 3.08]], 8);
      const [dx, dz] = way;
      m.use('enamel', theme.night ? 0.92 : 0.07);
      const front = (u: number, y: number): V =>
        at(offset(offset(p, way, 0.85), [dz, -dx], u), PAVEMENT + y);
      m.face(hex(0xd8ae76), [dx, 0, dz], front(-0.33, 1.15), front(0.33, 1.15), front(0.33, 2.04), front(-0.33, 2.04));
      break;
    }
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
    case 'people': {
      const across: Point = [way[1], -way[0]];
      const group = detail === 2 || chance(seed, 13) < 0.45 ? [-0.65, 0, 0.61] : [-0.30, 0.34];
      for (const [i, d] of group.entries()) {
        const foot = at(offset(offset(p, way, d), across, chance(seed, i, 21) * 0.44 - 0.22), PAVEMENT);
        const coat = pick(theme.crowd.paints, chance(seed, i, 3));
        const skin = pick(paints(0xbb8668, 0x815d49, 0xd5ad96), chance(seed, i, 75));
        const stature = 0.84 + 0.18 * chance(seed, i, 11);
        const profile = (rows: [number, number][]) => rows.map(([r, h]) => [r, h * stature] as const);
        m.turn(dim(coat, 0.50), foot, profile([[0.135, 0], [0.15, 0.73]]), 4);
        m.turn(coat, foot, profile([[0.18, 0.65], [0.24, 1.22], [0.14, 1.37]]), 4);
        m.turn(skin, foot, profile([[0.108, 1.34], [0.13, 1.51], [0, 1.70]]), 5);
      }
      break;
    }
    case 'bicycle': {
      const point = (x: number, y: number): V => at(offset(p, way, x), PAVEMENT + y);
      const frame = pick(theme.shops.stripes, chance(seed, 11));
      const rim = hex(0x35363a);
      for (const hub of [-0.56, 0.56]) {
        const ring = (i: number, radius: number) => point(hub + radius * Math.cos(i * Math.PI / 4),
          0.35 + radius * Math.sin(i * Math.PI / 4));
        const normal: V = [way[1], 0, -way[0]];
        for (let i = 0; i < 8; i++) for (const side of [-1, 1]) {
          m.face(rim, [normal[0] * side, 0, normal[2] * side], ring(i, 0.34), ring(i + 1, 0.34),
            ring(i + 1, 0.30), ring(i, 0.30));
        }
      }
      for (const [a, b, c, d] of [[-0.56, 0.35, 0, 0.42], [-0.56, 0.35, -0.19, 0.85], [-0.19, 0.85, 0, 0.42],
        [-0.19, 0.85, 0.35, 0.86], [0, 0.42, 0.35, 0.86], [0.56, 0.35, 0.32, 0.99]]) {
        m.bar(frame, point(a, b), point(c, d), 0.034);
      }
      box(iron, -0.21, 0.90, 0.135, 0.04, 0.20);
      box(iron, 0.36, 0.99, 0.39, 0.035, 0.04);
      break;
    }
  }
}

export function parkingFits({ lap, width }: Pick<StreetSegment, 'lap' | 'width'>, side: number) {
  return !lap && width - PARKING >= 6 && (width - 2 * PARKING >= 6 || side > 0);
}

/** Lay out local props from the same inferred kerbs as the street surface. */
export function drawStreetLife(m: Mason, tile: Tile, theme: Theme, detail: Detail, segments: readonly StreetSegment[], obstacles: readonly Point[], focus?: Point) {
  const roads = segments.filter(({ path }) => !path);
  if (focus) roads.sort((a, b) => segmentDistance(focus, a.a, a.b) - segmentDistance(focus, b.a, b.b));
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
    if (!detail && !street.lap) continue;
    const { a, b, width, from, length, whole } = street;
    if (length < 11 || width < 4.5) continue;
    const way = toward(a, b), across: Point = [way[1], -way[0]];
    for (const side of [-1, 1]) {
      const step = street.lap ? 9 : 16;
      for (let d = Math.ceil(Math.max(from + 3, 7) / step) * step; d < Math.min(from + length - 3, whole - 7); d += step) {
        if (m.triangles - start >= (detail === 2 ? 3950 : 2250)) return;
        const axis = offset(a, way, d - from);
        const seed = Math.round(axis[0]) * 143 + Math.round(axis[1]) * 37 + side;
        const park = detail === 2 && theme.year !== 1900 && parkingFits(street, side) && chance(seed, 3) < 0.45;
        if (park) {
          const p = offset(axis, across, side * (width / 2 - PARKING + CAR_WIDTH / 2));
          const half = CAR_LENGTH / 2 + 0.13;
          const front = offset(p, way, half), rear = offset(p, way, -half);
          if (visible(p, half) && clear(p, half) && roads.every((other) => other === street ||
            segmentDistance(p, other.a, other.b) >= other.width / 2 + Math.hypot(half, CAR_WIDTH / 2))) {
            // Test both ends against the frontage and tile edge as well.
            if ([front, rear].every((end) => contains(end, bounds) && clear(end, CAR_WIDTH / 2))) {
              parkedCar(m, p, side < 0 ? way : [-way[0], -way[1]], seed, theme);
              occupied.push(p);
            }
          }
        }
        const wide = street.lap && pavementWidth(width) >= 4.2;
        const kind = pick<Fixture>(wide
          ? ['people', 'terrace', 'column', 'bicycle', 'people', 'kiosk', 'bench', 'terrace']
          : ['people', 'bollard', 'bench', 'bicycle'], chance(seed, 19));
        const [radius, setback] = SIZE[kind];
        const p = offset(offset(axis, way, 2.1), across, (width / 2 + setback) * side);
        if (visible(p, radius) && clear(p, radius + (kind === 'bench' || kind === 'column' ? 0.65 : 0.23)) &&
          obstacles.every((q) => distance(p, q) >= radius + 1.2) &&
          roads.every((other) => other === street || segmentDistance(p, other.a, other.b) >= other.width / 2 + radius + 0.35)) {
          fixture(m, kind, p, side > 0 ? way : [-way[0], -way[1]], seed, theme, detail);
          occupied.push(p);
        }
      }
    }
  }
}
