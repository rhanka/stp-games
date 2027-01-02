/** The mountain along a run: strips of 32 metres sculpted from the tables of ribbon.ts, with what stands on them. One model and one call for each strip. */
import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/renderer';
import type { Renderer3D } from '../../../gl3d/types';
import { chance, clamp, type Cross, crossAt, ease, type Frame, frameAt, heightAt, newCross, newFrame, read, type Track, type Way } from '../ribbon';
import { SUN } from './light';
import { mix, Shaper } from './tailor';

export const STRIP = 32, BEHIND = 9.5;
const SNOW = half(6);

const noise = (x: number, y: number, seed: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)], [u, v] = [ease(x - i), ease(y - j)];
  const [a, b, c, d] = [chance(i, j, seed), chance(i + 1, j, seed), chance(i, j + 1, seed), chance(i + 1, j + 1, seed)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
/** Ridges: sharp at the top, round below. 0 to 1. */
const ridged = (x: number, y: number, seed: number) => 1 - Math.abs(noise(x, y, seed) * 2 - 1);

/** A column of the net: a share of the floor (0 to 1), of the arc (1 to 2), of the straight wall (2 to 3), or metres beyond the lip. */
interface Column { readonly side: number; readonly at: number; readonly out: number }
const columns = (floor: number, arc: number, outs: readonly number[]): Column[] => {
  const half = [
    ...Array.from({ length: floor }, (_, i) => ({ at: i / floor, out: 0 })), ...Array.from({ length: arc + 1 }, (_, i) => ({ at: 1 + i / arc, out: 0 })), { at: 3, out: 0 },
    ...outs.map((out) => ({ at: 3, out })),
  ];
  return [...half.slice(1).reverse().map((c) => ({ ...c, side: -1 })), { at: 0, out: 0, side: 1 }, ...half.slice(1).map((c) => ({ ...c, side: 1 }))];
};
/** How closely the snow is cut, along and across: under the eye, the same for a slow device, and far away. */
interface Net { readonly columns: readonly Column[]; readonly step: number; readonly fine: boolean; readonly levels: number }
const NETS = {
  fine: { columns: columns(8, 9, [.3, 1.2, 3.4, 6, 10, 16, 25, 38, 56, 80]), step: .94, fine: true, levels: 9 },
  middle: { columns: columns(4, 6, [1.2, 4, 10, 25, 50, 80]), step: 2, fine: false, levels: 5 },
  far: { columns: columns(2, 4, [1.2, 5, 14, 34, 80]), step: 5.4, fine: false, levels: 5 },
} as const satisfies Record<string, Net>;

const F = newFrame(), A = newFrame(), B = newFrame(), C: Cross = newCross(), L: Cross = newCross();
interface Point { x: number; y: number; z: number; a: number; out: number; up: number }

/** A point of the surface. `s` at a break: just before it with `after` false, just after it with true. */
function pointAt(way: Way, s: number, frame: Frame, { side, at, out }: Column, after: boolean, p: Point): Point {
  const i = s - way.from, t = side < 0 ? way.left : way.right;
  const flat = read(way.flat, i), r = read(t.r, i), angle = read(t.angle, i), vert = read(t.vert, i);
  const a = side * (at <= 1 ? flat * at : at <= 2 ? flat + r * angle * (at - 1) : flat + r * angle + vert * (at - 2));
  crossAt(way, s, a, C);
  const h = out ? 0 : after && way.kicks.some((k) => Math.abs(k.s - s) < .01) ? 0 : heightAt(way, s, a);
  let [ux, uy] = [C.x - C.s * h, C.y + C.c * h], high = 0;
  if (out) {
    const near = read(t.out, i), far = read(t.far, i), deck = ease((angle - .95) / .3) * (1 - ease((angle - 2.2) / .6)), shell = ease((angle - 2.2) / .6);
    // Inside a bend the lines meet: they stop before.
    const reach = frame.bend * side > 1e-4 ? Math.min(out, .72 / (frame.bend * side)) : out, flatOf = 3.6 * deck, d = Math.max(0, reach - flatOf);
    const rock = Math.min(1, d / 9), rough = (ridged(s / 27, side * reach / 21 + 40, 7) * .62 + ridged(s / 9.5, side * reach / 8 + 9, 3) * .3 + noise(s / 3.1, reach / 3, 5) * .08 - .42);
    high = near * Math.min(d, 11) + far * Math.max(0, d - 11) + rock * rough * (3.2 + .34 * d) * (1 - .55 * deck);
    let px = ux + side * reach;
    if (shell > 0) {
      // Over a tube: a round back of snow, then the slope beside it.
      const R = r + 2.1, turn = Math.min(reach / R, 1.9), rest = Math.max(0, reach - R * 1.9);
      const [sx, sy] = [side * (R * Math.sin(turn) + rest), r + R * Math.cos(turn) - uy];
      px += (sx - px) * shell; high += (sy + near * Math.min(rest, 11) + far * Math.max(0, rest - 11) + (rest > 0 ? rough * 2.4 : rough * .5) - high) * shell;
    }
    ux = px;
  }
  const gap = way.gaps.find((g) => (after ? s >= g.from - .6 && s < g.to - .01 : s > g.from + .01 && s <= g.to + .01));
  if (gap) high -= gap.deep * (.86 + .2 * noise(s / 9, a / 7 + out / 8, 11));
  p.x = frame.x + frame.bx * ux + frame.nx * uy; p.y = frame.y + frame.by * ux + frame.ny * uy + high; p.z = frame.z + frame.bz * ux + frame.nz * uy;
  p.a = a + side * out; p.out = out; p.up = C.c;
  return p;
}
const point = (): Point => ({ x: 0, y: 0, z: 0, a: 0, out: 0, up: 1 });

export class Carver extends Shaper {
  /** One vertex of the snow shader: `cover` from -1 (powder) through 0 (groomed) to 1 (ice); `solid`: how much of the painted colour shows. */
  snow(i: number, cover: number, along: number, across: number, shade: number, deep: number, solid: number) {
    const at = i * MODEL_FLOATS * 2, { shorts } = this;
    shorts[at + 13] = half(shade); shorts[at + 14] = half(deep); shorts[at + 15] = half(solid);
    shorts[at + 16] = half(cover); shorts[at + 17] = half(along); shorts[at + 18] = half(across); shorts[at + 19] = SNOW;
  }
}

export type Decorate = (o: Carver, way: Way, from: number, to: number, fine: boolean, few: boolean) => void;

/** Sculpts a strip row by row: it can rest after each of them, so that a slow device never waits for a whole strip. */
function* carve(o: Carver, { way, from, to, few, net: { columns: net, step, fine, levels } }: Job, decorate: Decorate): Generator<undefined, Model> {
  o.clear(); o.put();
  const width = net.length, start = Math.floor(from / STRIP) * STRIP;
  const breaks = [...way.kicks.map((c) => c.s), ...way.gaps.map((g) => g.to)].filter((s) => s > from && s < to).sort((a, b) => a - b);
  const [p, q, e1, e2] = [point(), point(), point(), point()];
  const ends = [from, ...breaks, to];
  const put = (s: number, along: number, c: Column, after: boolean) => {
    pointAt(way, s, F, c, after, p);
    // The normal: from a step along and a step across, on this side of a break.
    pointAt(way, along, A, c, after, e1);
    const sign = after ? 1 : -1, [tx, ty, tz] = [(e1.x - p.x) * sign, (e1.y - p.y) * sign, (e1.z - p.z) * sign], d = .12;
    const inner = c.out === 0, e = inner ? d / Math.max(1, c.at <= 1 ? 8 : 9) : .4;
    const one = inner ? (c.at >= 3 ? { ...c, at: 3 } : { ...c, at: Math.min(3, c.at + e) }) : { ...c, out: c.out + e }, two = inner ? { ...c, at: Math.max(0, c.at - e) } : { ...c, out: Math.max(0, c.out - e) };
    pointAt(way, s, F, one, after, e1); pointAt(way, s, F, two, after, e2);
    const [bx, by, bz] = [(e1.x - e2.x) * c.side, (e1.y - e2.y) * c.side, (e1.z - e2.z) * c.side];
    return [by * tz - bz * ty, bz * tx - bx * tz, bx * ty - by * tx] as const;
  };
  // Keep the horizon distance and the lip of each jump even with fewer distant rows.
  const spacing = few && net === NETS.far.columns ? 8 : step;
  for (let part = 0; part + 1 < ends.length; part++) {
    const [a, b] = [ends[part], ends[part + 1]], rows = Math.max(1, Math.round((b - a) / spacing)), first = o.vertices;
    for (let row = 0; row <= rows; row++) {
      yield;
      const s = a + (b - a) * row / rows, after = row < rows || part + 2 === ends.length && !breaks.includes(b);
      const along = clamp(s + (after ? .5 : -.5), way.from, way.to);
      frameAt(way, s, F); frameAt(way, along, A);
      const iced = read(way.ice, s - way.from), gap = way.gaps.find((g) => s > g.from - .01 && s < g.to - .01), run = way.gusts.find((g) => s > g.s - 1 && s < g.s + g.long + 1);
      net.forEach((c) => {
        const n = put(s, along, c, after), { x, y, z, a: across, out } = p, d = Math.hypot(...n) || 1, up = n[1] / d, t = c.side < 0 ? way.left : way.right;
        const angle = read(t.angle, s - way.from), lip = Math.abs(across) - out, rough = noise(s / 5.3, across / 4.1, 21);
        // Cliffs where it is steep, with their beds; the walls of a U and of a tube stay snow and ice.
        const steep = out > 2.2 ? clamp((.74 - up - .22 * rough) * 5, 0, 1) : 0, bed = .5 + .5 * Math.sin(y * 1.35 + 3 * rough);
        let solid = steep, color = mix(mix(0x3f3a5e, 0x8a7ca6, bed * .7 + .3 * rough), 0xc79a94, clamp(rough * 1.5 - .6, 0, 1) * .5);
        let cover = out > 1.5 ? -1 : iced - (angle < .6 ? clamp((c.at - 1.25) * 1.6, 0, 1) : 0), shade = 0, deep = 0;
        if (gap) { cover = 1; deep = 1; solid = 0; }
        // Lines of dye: on the lips of a U, across a take-off and a landing, at the edges of a fast piece.
        const land = out ? undefined : way.gaps.find((g) => s >= g.to - .01 && s < g.to + 9 && (after || s > g.to + .02));
        const kick = way.kicks.find((kk) => s <= kk.s && s > kk.s - 7 && across > kk.a0 && across < kk.a1 && !out);
        if (!out && angle > 1.15 && angle < 2 && c.at >= 2.99) { solid = .85; color = 0xff3f7f; }
        // And on both walls arrows that point down the run: the eye finds its way without the horizon.
        else if (!out && way.spec.id === 'pipe' && angle > 1.15 && c.at > 1.3 && c.at < 1.95 && (((s + 9 * Math.abs(c.at - 1.62)) / 16) % 1 + 1) % 1 < .12) { solid = .5; color = 0xff6f9f; }
        // Where a leap comes down: the same bands as where it began, and its own snow, smooth and bright.
        else if (land && (s < land.to + 1.2 || (s > land.to + 3 && s < land.to + 4.2))) { solid = .8; color = 0x2268ff; }
        else if (kick && (s > kick.s - .7 || (s < kick.s - 3 && s > kick.s - 4))) { solid = .8; color = 0x2268ff; }
        else if (run && !out && Math.abs(across) < 7) { const arrow = ((s - run.s) * .36 - Math.abs(across) * .17) % 1; if (arrow > .0 && arrow < .42) { solid = .78; color = 0xff9a2e; } }
        // The sun goes behind what is higher on its side.
        const toSun = SUN[0] * F.bx + SUN[1] * F.by + SUN[2] * F.bz, rise = (SUN[0] * F.nx + SUN[1] * F.ny + SUN[2] * F.nz) / Math.max(.15, Math.abs(toSun));
        if (!gap && Math.abs(toSun) > .1 && out < 12) {
          const way0 = Math.sign(toSun), walls = way0 < 0 ? way.left : way.right, here = crossAt(way, s, clamp(across, -lip, lip), L), [hx, hy] = [here.x, here.y];
          const r = read(walls.r, s - way.from), wall = read(walls.angle, s - way.from), flat = read(way.flat, s - way.from);
          for (let j = 1; j <= 6; j++) {
            const turn = wall * j / 6, wx = way0 * (flat + r * Math.sin(turn)), wy = r * (1 - Math.cos(turn)) + (j === 6 ? read(walls.vert, s - way.from) : 0), dx = (wx - hx) * way0;
            if (dx > .4) shade = Math.max(shade, ease((wy - hy - dx * rise) * .9 + .4));
          }
        }
        // Between the bumps the evening is already there.
        const field = out ? undefined : way.bumps.find((b) => s > b.from && s < b.to);
        if (field) shade = Math.max(shade, .62 * (1 - clamp(heightAt(way, s, across) / field.high, 0, 1)) * ease(Math.min(s - field.from, field.to - s) / 12));
        if (angle > 2.6 && !out) shade = .55;
        o.paint(color, 'matte');
        o.snow(o.vertex(x, y, z, ...n), cover, s - start, across, shade * .92, deep, solid);
      });
      if (row) for (let i = 1; i < width; i++) {
        const n = first + row * width + i;
        o.triangle(n, n - 1, n - width - 1); o.triangle(n - width, n, n - width - 1);
      }
    }
    if (part + 2 === ends.length) break;
    // The face of the break: from what is before it to what is after it.
    const face = o.vertices, falls = way.gaps.some((g) => Math.abs(g.from - b) < 1);
    const after = falls ? b + .6 : b;
    frameAt(way, b, B); frameAt(way, after, F);
    for (let i = 0; i < width; i++) {
      const c = net[i];
      pointAt(way, b, B, c, false, p); pointAt(way, after, F, c, true, q);
      for (let j = 0; j <= levels; j++) {
        const t = (j / levels) ** (falls ? 1.8 : 1 / 1.8), y = p.y + (q.y - p.y) * t, depth = Math.abs((falls ? p.y : q.y) - y), jag = depth > .6 ? (ridged(i * .55, y / 7, 31) - .5) * Math.min(3.4, depth * .3) * (falls ? 1 : -1) : 0;
        const x = p.x + (q.x - p.x) * t + F.tx * jag, z = p.z + (q.z - p.z) * t + F.tz * jag, nx = (ridged(i * .55 + .4, y / 7, 31) - ridged(i * .55 - .4, y / 7, 31)) * 1.1, lean = falls ? 1 : -1;
        o.paint(0xffffff);
        o.snow(o.vertex(x, y, z, F.tx * lean + F.bx * nx, .12, F.tz * lean + F.bz * nx), 1, (y % STRIP + STRIP) % STRIP, p.a, 0, clamp(depth / 46, 0, 1), 0);
      }
    }
    for (let i = 1; i < width; i++) for (let j = 1; j <= levels; j++) {
      const n = face + i * (levels + 1) + j, m = n - levels - 1;
      o.triangle(n, m, m - 1); o.triangle(n - 1, n, m - 1);
    }
  }
  yield;
  o.put(); decorate(o, way, from, to, fine, few);
  yield;
  return o.model();
}

interface Job { readonly key: string; readonly way: Way; readonly from: number; readonly to: number; readonly net: Net; /** For a slow device: one thing in three beside the run. */ readonly few: boolean }
/** Milliseconds of a frame for the strip that is being made: ahead of its time, or when it is missing in the picture. */
const SHARE = 3;
/**
 * The strips around a rider: of 32 metres close to them, of 64 metres farther on, so that the whole mountain is about ten calls. They are made ahead,
 * before they are needed, one at a time and a few milliseconds in each frame: no frame waits for the snow.
 */
export function createRidge(track: Track, decorate: Decorate) {
  interface Slot { key: string; net: Net; few: boolean; readonly name: string; readonly carver: Carver; readonly model: Model & { revision: number } }
  const slots = new Map<string, Slot>(), free: Slot[] = [];
  let names = 0;
  const fresh = (): Slot => free.pop() ?? { key: '', net: NETS.far, few: false, name: `ridge-${names++}`, carver: new Carver(9000), model: { vertices: new Float32Array(0), indices: new Uint32Array(0), revision: 0 } };
  const jobs = (list: Job[], k: number, size: number, now: Way, net: Net, few: boolean, both = false) => {
    for (const way of track.ways) {
      const [from, to] = [Math.max(way.from, k * STRIP), Math.min(way.to, (k + size) * STRIP)];
      // Once in a way of a fork, the other one is behind a wall.
      if (from < to && (both || way === now || way.from !== now.from || way.to !== now.to)) list.push({ key: `${way.index}:${k}:${size}`, way, from, to, net: net !== NETS.far && way.from > now.from && way.to !== track.ways.at(-1)!.to ? (few ? NETS.far : NETS.middle) : net, few });
    }
  };
  const wanted = (s: number, way: number, low: boolean) => {
    const show: Job[] = [], soon: Job[] = [], here = Math.floor(s / STRIP), now = track.ways[way], edge = 2 * Math.ceil((here + 2) / 2), close = low ? NETS.middle : NETS.fine;
    // The eye is eight metres behind the rider: the strip behind it is not seen.
    for (let k = Math.max(0, Math.floor((s - BEHIND) / STRIP)); k < edge; k++) jobs(show, k, 1, now, close, low);
    let far = edge;
    for (; far <= here + (low ? 7 : 9); far += 2) jobs(show, far, 2, now, NETS.far, low);
    // What comes next: the far strip that will be cut in two, and the one that comes out of the mist.
    jobs(soon, edge, 1, now, close, low); jobs(soon, edge + 1, 1, now, close, low); jobs(soon, far, 2, now, NETS.far, low);
    // Past the meeting of two ways, the eye still sees the mouth of the other one.
    if (now.to - s < 2 * STRIP) jobs(soon, Math.floor((now.to - BEHIND) / STRIP), 1, now, close, low, true);
    return { show, soon };
  };
  let work: { readonly job: Job; readonly slot: Slot; readonly rows: ReturnType<typeof carve> } | null = null;
  /** Goes on with a strip until it is done, or until the time is up. A strip that is made again stays in the picture as it was. */
  const make = (job: Job, share: number) => {
    if (work && (work.job.key !== job.key || work.job.net !== job.net || work.job.few !== job.few)) { const { slot } = work; work = null; if (!free.includes(slot) && ![...slots.values()].includes(slot)) free.push(slot); }
    if (!work) { const slot = slots.get(job.key) ?? fresh(); work = { job, slot, rows: carve(slot.carver, job, decorate) }; }
    const began = performance.now(), { slot, rows } = work;
    do {
      const { done, value } = rows.next();
      if (!done) continue;
      Object.assign(slot.model, value);
      slot.model.revision++; slot.key = job.key; slot.net = job.net; slot.few = job.few;
      slots.set(job.key, slot);
      work = null;
      return;
    } while (performance.now() - began < share);
  };
  return {
    /** Start with a coarse patch under the rider. Detail and the rest of the snow come during the countdown. */
    prime(s: number, way = 0, low = false) {
      const [job] = wanted(s, way, low).show;
      if (job && !slots.has(job.key)) make({ ...job, net: NETS.far, few: true }, Infinity);
    },
    /** `whole`: in the race no strip of the picture may be missing. One that its turn has not reached is finished at once, whatever its time. Returns how many are missing. */
    draw(r: Renderer3D, s: number, way: number, low: boolean, whole = false) {
      const { show, soon } = wanted(s, way, low), all = [...show, ...soon], keys = new Set(all.map(({ key }) => key));
      for (const [key, slot] of slots) if (!keys.has(key)) { slots.delete(key); free.push(slot); }
      if (whole) for (const job of show) if (!slots.has(job.key)) make(job, Infinity);
      // The nearest first: what is missing in the picture is not drawn before its turn.
      const late = all.find(({ key }) => !slots.has(key)) ?? show.find(({ key, net, few }) => slots.get(key)!.net !== net || slots.get(key)!.few !== few);
      if (late) make(late, SHARE);
      let missing = 0;
      for (const { key } of show) { const slot = slots.get(key); if (slot) { const { name, model } = slot; r.still(name, () => model, () => {}, model); } else missing++; }
      return missing;
    },
  };
}
