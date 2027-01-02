/**
 * A run as a ribbon of snow: metres along it (`s`) and metres across it on the snow (`a`, an arc length, positive to the right).
 * The cross section is a flat floor, then on each side an arc of radius `r` up to `angle`, then a straight wall. The same five numbers make
 * an open piste, a banked bend, a U with walls of 85 degrees and a closed tube of ice. Everything is a table with one entry for each metre.
 */
export type Keys = number | readonly (readonly [s: number, value: number])[];

export interface SideSpec {
  readonly r: Keys;
  /** Degrees at the top of the arc: 20 a soft bank, 85 the wall of a U, 180 a tube. */
  readonly angle: Keys;
  /** Metres of straight wall over the arc. */
  readonly vert?: Keys;
  /** What is beside the run: metres up for a metre out, close to it, then farther. Below 0: the void. */
  readonly out?: Keys;
  readonly far?: Keys;
}
export interface WaySpec {
  readonly id: string;
  readonly from: number;
  readonly to: number;
  /** Metres to the right of the main line, and over it. */
  readonly off?: Keys;
  readonly high?: Keys;
  readonly flat: Keys;
  readonly left: SideSpec;
  readonly right: SideSpec;
  /** 0 to 1: how blue and hard the snow is. */
  readonly ice?: Keys;
  /** 0 to 1: how much the run brings the rider back along it. Low in a U, where the swing from wall to wall must live. */
  readonly guide?: Keys;
}
/** A take-off: its lip at `s`, a ramp of `long` metres that ends `up` metres high, from `a0` to `a1` across. */
export interface Kick { readonly s: number; readonly long: number; readonly up: number; readonly pow?: number; readonly a0: number; readonly a1: number; readonly way?: string; readonly big?: boolean }
export interface Bumps { readonly from: number; readonly to: number; readonly long: number; readonly wide: number; readonly high: number; readonly way?: string }
export interface Gap { readonly from: number; readonly to: number; readonly deep: number; readonly way?: string }
/** A gust on the snow before a leap: whoever crosses it goes at `speed` at least, so that nobody is too slow for the void. */
export interface Gust { readonly s: number; readonly long: number; readonly a0: number; readonly a1: number; readonly speed: number; readonly way?: string }
export interface TrackSpec {
  readonly id: string;
  readonly length: number;
  /** Metres of snow after the finish line. */
  readonly after: number;
  /** Degrees: heading to the right of the start, and slope downwards. */
  readonly turn: Keys;
  readonly drop: Keys;
  readonly ways: readonly WaySpec[];
  readonly kicks: readonly Kick[];
  readonly bumps: readonly Bumps[];
  readonly gaps: readonly Gap[];
  readonly gusts: readonly Gust[];
  /** The way of a fork that can be closed, on the left, and where its mouth ends across the run. */
  readonly door?: { readonly id: string; readonly at: number };
}

interface SideTable { r: Float64Array; angle: Float64Array; vert: Float64Array; out: Float64Array; far: Float64Array }
export interface Way {
  readonly spec: WaySpec;
  readonly index: number;
  readonly from: number;
  readonly to: number;
  /** Place, way, right and up of each metre, as x y z. */
  readonly p: Float64Array;
  readonly t: Float64Array;
  readonly b: Float64Array;
  readonly n: Float64Array;
  /** Of the line: heading gained to the right, and slope gained downwards, in radians for a metre. */
  readonly bend: Float64Array;
  readonly dive: Float64Array;
  readonly flat: Float64Array;
  readonly ice: Float64Array;
  readonly guide: Float64Array;
  readonly left: SideTable;
  readonly right: SideTable;
  readonly kicks: readonly Kick[];
  readonly bumps: readonly Bumps[];
  readonly gaps: readonly Gap[];
  readonly gusts: readonly Gust[];
}
export interface Track { readonly spec: TrackSpec; readonly length: number; readonly end: number; readonly ways: readonly Way[] }

const DEG = Math.PI / 180;
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function valueOf(keys: Keys, s: number): number {
  if (typeof keys === 'number') return keys;
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i];
    if (s > b) continue;
    const [a, va] = keys[i - 1];
    return va + (vb - va) * ease((s - a) / (b - a || 1));
  }
  return keys[keys.length - 1][1];
}
const table = (keys: Keys, from: number, count: number) => Float64Array.from({ length: count }, (_, i) => valueOf(keys, from + i));

export function buildTrack(spec: TrackSpec): Track {
  const end = spec.length + spec.after, count = end + 2;
  const [x, y, z, head, slope] = [0, 0, 0, 0, 0].map(() => new Float64Array(count));
  for (let i = 0; i < count; i++) {
    head[i] = valueOf(spec.turn, i) * DEG;
    slope[i] = valueOf(spec.drop, i) * DEG;
    if (!i) continue;
    const [h, d] = [(head[i] + head[i - 1]) / 2, (slope[i] + slope[i - 1]) / 2];
    x[i] = x[i - 1] + Math.sin(h) * Math.cos(d);
    y[i] = y[i - 1] - Math.sin(d);
    z[i] = z[i - 1] - Math.cos(h) * Math.cos(d);
  }
  const ways = spec.ways.map((way, index): Way => {
    const { from, to } = way, n = to - from + 1;
    const [p, t, b, up] = [0, 0, 0, 0].map(() => new Float64Array(n * 3));
    const at = (s: number): [number, number, number] => {
      const i = clamp(s, 0, count - 1), o = valueOf(way.off ?? 0, s);
      return [x[i] + Math.cos(head[i]) * o, y[i] + valueOf(way.high ?? 0, s), z[i] + Math.sin(head[i]) * o];
    };
    for (let i = 0; i < n; i++) {
      const s = from + i, here = at(s), [ax, ay, az] = at(Math.max(0, s - 1)), [bx, by, bz] = at(Math.min(count - 1, s + 1));
      const d = Math.hypot(bx - ax, by - ay, bz - az), [tx, ty, tz] = [(bx - ax) / d, (by - ay) / d, (bz - az) / d];
      const r = Math.hypot(tx, tz), [rx, rz] = [-tz / r, tx / r];
      p.set(here, i * 3); t.set([tx, ty, tz], i * 3); b.set([rx, 0, rz], i * 3);
      // Up is right × way.
      up.set([-rz * ty, rz * tx - rx * tz, rx * ty], i * 3);
    }
    const bend = new Float64Array(n), dive = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      const [a, c] = [(i - 1) * 3, (i + 1) * 3];
      const turned = Math.atan2(t[c], -t[c + 2]) - Math.atan2(t[a], -t[a + 2]);
      bend[i] = turned / 2;
      dive[i] = (Math.asin(-t[c + 1]) - Math.asin(-t[a + 1])) / 2;
    }
    const side = (o: SideSpec): SideTable => ({
      r: table(o.r, from, n), angle: table(o.angle, from, n).map((v) => v * DEG), vert: table(o.vert ?? 0, from, n), out: table(o.out ?? .3, from, n), far: table(o.far ?? o.out ?? .3, from, n),
    });
    const mine = <T extends { way?: string }>(list: readonly T[]) => list.filter((f) => f.way === undefined ? true : f.way === way.id);
    return {
      spec: way, index, from, to, p, t, b, n: up, bend, dive,
      flat: table(way.flat, from, n), ice: table(way.ice ?? 0, from, n), guide: table(way.guide ?? 1, from, n),
      left: side(way.left), right: side(way.right), kicks: mine(spec.kicks), bumps: mine(spec.bumps), gaps: mine(spec.gaps), gusts: mine(spec.gusts),
    };
  });
  return { spec, length: spec.length, end, ways };
}

export const read = (values: Float64Array, at: number) => {
  const i = clamp(Math.floor(at), 0, values.length - 2), f = clamp(at - i, 0, 1);
  return values[i] + (values[i + 1] - values[i]) * f;
};

export interface Frame { x: number; y: number; z: number; tx: number; ty: number; tz: number; bx: number; by: number; bz: number; nx: number; ny: number; nz: number; bend: number; dive: number }
export const newFrame = (): Frame => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1, bx: 1, by: 0, bz: 0, nx: 0, ny: 1, nz: 0, bend: 0, dive: 0 });
export function frameAt(way: Way, s: number, out: Frame): Frame {
  const at = clamp(s - way.from, 0, way.to - way.from), i = Math.min(Math.floor(at), way.to - way.from - 1), f = at - i, a = i * 3, c = a + 3;
  const mix = (v: Float64Array, k: number) => v[a + k] + (v[c + k] - v[a + k]) * f;
  out.x = mix(way.p, 0); out.y = mix(way.p, 1); out.z = mix(way.p, 2);
  let [x, y, z] = [mix(way.t, 0), mix(way.t, 1), mix(way.t, 2)], d = Math.hypot(x, y, z);
  out.tx = x / d; out.ty = y / d; out.tz = z / d;
  [x, y, z] = [mix(way.b, 0), mix(way.b, 1), mix(way.b, 2)]; d = Math.hypot(x, y, z);
  out.bx = x / d; out.by = y / d; out.bz = z / d;
  out.nx = out.by * out.tz - out.bz * out.ty; out.ny = out.bz * out.tx - out.bx * out.tz; out.nz = out.bx * out.ty - out.by * out.tx;
  out.bend = read(way.bend, at); out.dive = read(way.dive, at);
  return out;
}

/** Of the cross section at `a`: place to the right and up, cosine and sine of its slope (up to the right is positive), and its curve. */
export interface Cross { x: number; y: number; c: number; s: number; k: number; lip: number; steep: number }
export const newCross = (): Cross => ({ x: 0, y: 0, c: 1, s: 0, k: 0, lip: 0, steep: 0 });
export function crossAt(way: Way, s: number, a: number, out: Cross): Cross {
  const at = s - way.from, side = a < 0 ? -1 : 1, t = side < 0 ? way.left : way.right;
  const flat = read(way.flat, at), r = read(t.r, at), angle = read(t.angle, at), vert = read(t.vert, at), far = Math.abs(a) - flat;
  const arc = r * angle;
  out.lip = flat + arc + vert; out.steep = angle;
  if (far <= 0) { out.x = a; out.y = 0; out.c = 1; out.s = 0; out.k = 0; return out; }
  const turn = Math.min(far / r, angle), rest = Math.max(0, far - arc), [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  out.x = side * (flat + r * sin + rest * cos); out.y = r * (1 - cos) + rest * sin;
  out.c = cos; out.s = side * sin; out.k = far < arc ? 1 / r : 0;
  return out;
}

/** Of the point (x, y) of a cross section: its place on the snow, and how far over the snow it is. `deck`: it is beyond the lip of a wall. */
export interface Under { a: number; d: number; deck: boolean }
export function underAt(way: Way, s: number, x: number, y: number, out: Under): Under {
  const at = s - way.from, side = x < 0 ? -1 : 1, t = side < 0 ? way.left : way.right;
  const flat = read(way.flat, at), far = Math.abs(x) - flat;
  out.deck = false;
  if (far <= 0) { out.a = x; out.d = y; return out; }
  const r = read(t.r, at), angle = read(t.angle, at), vert = read(t.vert, at), turn = Math.atan2(far, r - y);
  if (turn <= angle) { out.a = side * (flat + r * turn); out.d = r - Math.hypot(far, y - r); return out; }
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)], [px, py] = [far - r * sin, y - r * (1 - cos)];
  const along = px * cos + py * sin;
  out.a = side * (flat + r * angle + Math.max(0, along)); out.d = py * cos - px * sin;
  if (along > vert && angle > .9 && angle < 2.2) {
    const [lipX, lipY] = [r * sin + vert * cos, r * (1 - cos) + vert * sin];
    out.a = side * (flat + r * angle + vert);
    out.d = far > lipX ? y - lipY : Math.min(out.d, Math.hypot(far - lipX, y - lipY));
    out.deck = far > lipX;
  }
  return out;
}

/** What take-offs and bumps add to the snow, and its slope along and across. */
export interface Lift { h: number; ds: number; da: number; k: number; kick: Kick | null }
export const newLift = (): Lift => ({ h: 0, ds: 0, da: 0, k: 0, kick: null });
const TAU = Math.PI * 2;
export function heightAt(way: Way, s: number, a: number): number {
  let h = 0;
  for (const k of way.kicks) {
    if (s > k.s || s < k.s - k.long) continue;
    const u = (s - k.s + k.long) / k.long;
    h += k.up * u ** (k.pow ?? 1.7) * ease((a - k.a0) / 1.4) * ease((k.a1 - a) / 1.4);
  }
  for (const b of way.bumps) {
    if (s < b.from || s > b.to) continue;
    const near = Math.min(1, (s - b.from) / 8, (b.to - s) / 8), u = (.5 + .5 * Math.cos(TAU * (s - b.from) / b.long) * Math.cos(TAU * a / b.wide));
    h += b.high * near * u ** 1.25;
  }
  return h;
}
export function liftAt(way: Way, s: number, a: number, out: Lift): Lift {
  out.h = out.ds = out.da = out.k = 0; out.kick = null;
  for (const k of way.kicks) if (s <= k.s && s >= k.s - k.long && a > k.a0 && a < k.a1) out.kick = k;
  const busy = out.kick || way.bumps.some((b) => s >= b.from - 1 && s <= b.to + 1);
  if (!busy) return out;
  const E = .35, top = out.kick ? out.kick.s : Infinity;
  const h = heightAt(way, s, a), before = heightAt(way, s - E, a), ahead = s + E > top ? h * 2 - before : heightAt(way, s + E, a);
  out.h = h; out.ds = (ahead - before) / (2 * E); out.k = (ahead + before - 2 * h) / (E * E);
  out.da = (heightAt(way, s, a + E) - heightAt(way, s, a - E)) / (2 * E);
  return out;
}
export const isGap = (way: Way, s: number) => way.gaps.some((g) => s > g.from && s < g.to);

/** The ways that are open at `s`. `shut`: the id of one that is closed for this race. */
export const waysAt = (track: Track, s: number, shut = '') => track.ways.filter((w) => s >= w.from && s < w.to && w.spec.id !== shut);
/** Where a rider goes on when a way ends: the nearest one across. Returns its index and the new `a`. */
export function nextWay(track: Track, way: Way, s: number, a: number, shut = ''): { way: number; a: number } {
  const here = frameAt(way, way.to, newFrame()), open = waysAt(track, s, shut);
  const c = crossAt(way, way.to, a, newCross()), [x, z] = [here.x + here.bx * c.x, here.z + here.bz * c.x];
  let best = { way: way.index, a }, gap = Infinity;
  for (const w of open) {
    const f = frameAt(w, s, newFrame()), d = (x - f.x) * f.bx + (z - f.z) * f.bz, half = read(w.flat, s - w.from);
    const miss = Math.max(0, Math.abs(d) - half) + Math.abs(d) * .01;
    if (miss < gap) { gap = miss; best = { way: w.index, a: clamp(d, -half - 1, half + 1) }; }
  }
  return best;
}
/** Always the same number from 0 to 1 for the same three. */
export function chance(a: number, b: number, seed: number): number {
  let hash = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash = Math.imul(hash ^ (hash >>> 16), 0x5bd1e995);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}
