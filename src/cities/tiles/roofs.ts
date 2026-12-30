import { dim, hex, type Mason, type Paint, type V } from '../mason';
import type { Theme } from '../theme';
import type { Point } from './grid';
import { area, distance, inRing, offset, toward } from './plan';
import { at } from './streets';

const UP: V = [0, 1, 0];

function inset(ring: readonly Point[], amount: number): Point[] {
  return ring.map((p, i) => {
    const [ax, az] = toward(ring[(i + ring.length - 1) % ring.length], p);
    const [bx, bz] = toward(p, ring[(i + 1) % ring.length]);
    return offset(p, [-az - bz, ax + bx], amount / Math.max(0.55, 1 + ax * bx + az * bz));
  });
}

const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crosses = (a: Point, b: Point, c: Point, d: Point) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

function fits(inner: Point[], outer: readonly Point[]) {
  return area(inner) > area(outer) * 0.20 && inner.every((a, i) => {
    const b = inner[(i + 1) % inner.length];
    const [ix, iz] = toward(a, b);
    const [ox, oz] = toward(outer[i], outer[(i + 1) % outer.length]);
    return inRing(a, outer) && ix * ox + iz * oz > 0.45 &&
      !outer.some((c, j) => crosses(a, b, c, outer[(j + 1) % outer.length])) &&
      !inner.some((c, j) => crosses(a, b, c, inner[(j + 1) % inner.length]));
  });
}

export function mansard(rings: readonly (readonly Point[])[], height: number, rise = 3.3) {
  if (height < 10) return;
  const ring = rings[0];
  for (const setback of [2.7, 1.65, 0.95, 0.5]) {
    const shoulder = inset(ring, setback * 0.47);
    const ridge = inset(ring, setback);
    if (!fits(shoulder, ring) || !fits(ridge, shoulder)) continue;
    const courts = rings.slice(1).map((court) => ({
      shoulder: inset(court, setback * 0.47), ridge: inset(court, setback),
    }));
    const overlap = (a: readonly Point[], b: readonly Point[]) =>
      a.some((p, i) => b.some((q, j) => crosses(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
    if (courts.some(({ ridge: opening, shoulder }, i) => {
      const court = rings[i + 1];
      return !fits([...court].reverse(), [...shoulder].reverse()) ||
        !fits([...shoulder].reverse(), [...opening].reverse()) ||
        opening.some((p) => !inRing(p, ridge)) || overlap(opening, ridge) ||
        courts.slice(0, i).some(({ ridge: other }) =>
          inRing(other[0], opening) || inRing(opening[0], other) || overlap(opening, other));
    })) continue;
    const eaves = height - Math.min(rise, height * 0.22, 1.4 + setback);
    return { ridge, shoulder, courts, eaves, breakY: height - 0.55, setback };
  }
  return undefined;
}

type Mansard = NonNullable<ReturnType<typeof mansard>>;

export function zincSlope(m: Mason, paint: Paint, ring: readonly Point[], roof: Pick<Mansard, 'ridge' | 'shoulder' | 'eaves' | 'breakY'>,
  i: number, height: number, facing: boolean) {
  const j = (i + 1) % ring.length;
  const { shoulder, ridge, eaves, breakY } = roof;
  const length = distance(ring[i], ring[j]);
  m.base = at(ring[i], eaves);
  m.use('satin', 0, facing ? -512 - length / Math.max(1, Math.round(length / 5.5)) : 0);
  m.face(paint, UP, at(ring[i], eaves), at(ring[j], eaves), at(shoulder[j], breakY), at(shoulder[i], breakY));
  m.use('satin');
  m.face(dim(paint, 0.9), UP, at(shoulder[i], breakY), at(shoulder[j], breakY), at(ridge[j], height), at(ridge[i], height));
}

/** Narrow wings and courtyards can preclude a continuous inward slope.
 * Use a zinc-clad attic on the surveyed outline, with a darker cap. */
export function zincCrown(m: Mason, paint: Paint, a: Point, b: Point, eaves: number, height: number, dormers: boolean) {
  const [dx, dz] = toward(a, b);
  const out: V = [dz, 0, -dx];
  const length = distance(a, b);
  const breakY = height - 0.42;
  m.base = at(a, eaves);
  m.use('satin', 0, dormers && length >= 3.2 ? -512 - length / Math.max(1, Math.round(length / 5.5)) : 0);
  m.face(paint, out, at(a, eaves), at(b, eaves), at(b, breakY), at(a, breakY));
  m.use('satin');
  m.face(dim(paint, 0.76), out, at(a, breakY), at(b, breakY), at(b, height), at(a, height));
}

/** Dormers are built into the steep slope and stay with the base roof silhouette. */
export function dormers(m: Mason, theme: Theme, zinc: Paint, ring: readonly Point[], roof: Mansard, i: number) {
  const a = ring[i], b = ring[(i + 1) % ring.length];
  const length = distance(a, b);
  if (length < 3.2) return;
  const [dx, dz] = toward(a, b);
  const out: V = [dz, 0, -dx];
  const count = Math.max(1, Math.round(length / 5.5));
  const setback = roof.setback * 0.47;
  for (let k = 0; k < count; k++) {
    const u = (k + 0.5) * length / count;
    const half = 0.69;
    const low = roof.eaves + 0.32, top = Math.min(low + 1.61, roof.breakY - 0.22);
    const point = (x: number, y: number, d: number): V => [a[0] + dx * (u + x) - dz * d, y, a[1] + dz * (u + x) + dx * d];
    const l = point(-half, low, 0.12), r = point(half, low, 0.12);
    const tl = point(-half, top, 0.12), tr = point(half, top, 0.12);
    const crown = point(0, top + 0.42, 0.12);
    const back = point(0, top + 0.42, setback + 0.32);
    const paint = theme.night ? hex(0x91829f) : hex(0xcac4b8);
    m.use('matte');
    m.face(paint, out, l, r, tr, tl);
    m.face(zinc, out, tl, tr, crown);
    m.face(dim(zinc, 0.81), [-dx, 0, -dz], l, tl, point(-half, top, setback + 0.28));
    m.face(dim(zinc, 0.93), [dx, 0, dz], r, tr, point(half, top, setback + 0.28));
    m.use('satin');
    m.face(zinc, UP, tl, crown, back, point(-half, top, setback + 0.28));
    m.face(zinc, UP, tr, crown, back, point(half, top, setback + 0.28));
    m.use('matte');
    m.face(theme.glass[0], out, point(-0.47, low + 0.13, 0.105), point(0.47, low + 0.13, 0.105),
      point(0.47, top - 0.13, 0.105), point(-0.47, top - 0.13, 0.105));
  }
}

export function chimneys(m: Mason, theme: Theme, ridge: readonly Point[], height: number, detailed: boolean) {
  const long = ridge.reduce((best, p, i) => distance(p, ridge[(i + 1) % ridge.length]) >
    distance(ridge[best], ridge[(best + 1) % ridge.length]) ? i : best, 0);
  const a = ridge[long], b = ridge[(long + 1) % ridge.length];
  const length = distance(a, b);
  if (length < 3) return;
  const [dx, dz] = toward(a, b);
  const turn = Math.atan2(-dz, dx);
  const paint = theme.night ? hex(0x705969) : hex(0xa27765);
  for (const t of length > 16 && detailed ? [0.25, 0.75] : [0.5]) {
    const p = offset(offset(a, [dx, dz], length * t), [-dz, dx], 0.72);
    if (!inRing(p, ridge)) continue;
    m.use('matte');
    m.box(paint, at(p, height + 0.60), [1.35, 1.25, 0.66], turn);
    if (!detailed) continue;
    m.box(dim(paint, 0.69), at(p, height + 1.22), [1.47, 0.16, 0.77], turn);
    for (const d of [-0.36, 0.36]) {
      m.turn(hex(0x995b43), at(offset(p, [dx, dz], d), height + 1.26), [[0.14, 0], [0.12, 0.42], [0, 0.43]], 4);
    }
  }
}
