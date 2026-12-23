/**
 * Shapes that the scenes of the ten tables share: walls, ropes, ramps, wires, flippers. A port of docs/design/pinball/pictures/kit.mjs, in units
 * of the table. They take colours and materials, never a table. Everything here is drawn inside a `still`: once.
 */
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { lathe, type Mesh, plate, type Point2 } from '../../gl3d/shapes';
import { lump, sheet, soup, tube } from '../../gl3d/surfaces';
import type { Level } from '../../gl3d/quality';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { AXIS, curve, FLIPPER, LOWER, mirror } from './physics';
import type { Place, Point } from './tables/types';

export const TURN = 2 * Math.PI;
export const RAD = Math.PI / 180;
/** `count` values, each from its number. */
export const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Every number of two things of the same form, such as two moods. */
export const mixed = <T>(a: T, b: T, t: number): T => (
  typeof a === 'number' ? lerp(a, b as number, t) : Array.isArray(a) ? a.map((value, i) => mixed(value, (b as unknown[])[i], t))
    : Object.fromEntries(Object.entries(a as object).map(([key, value]) => [key, mixed(value, (b as Record<string, unknown>)[key], t)]))
) as T;
export const clamp = (value: number) => Math.min(1, Math.max(0, value));

export const hex = (value: string): Color => {
  const n = parseInt(value, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
};
/** The light of a colour, multiplied. The numbers of a colour are those of the screen: the power goes there and back. */
export const dim = (color: Color, light: number): Color => {
  const k = light ** (1 / 2.2);
  return [Math.min(1, color[0] * k), Math.min(1, color[1] * k), Math.min(1, color[2] * k), color[3]];
};
/** Mixes two colours as two lights would. */
export const blend = (a: Color, b: Color, t: number): Color => {
  const one = (i: 0 | 1 | 2) => lerp(a[i] ** 2.2, b[i] ** 2.2, t) ** (1 / 2.2);
  return [one(0), one(1), one(2), 1];
};

/** Always the same chances for the same seed. */
export function dice(seed: number): (from?: number, to?: number) => number {
  let state = seed * 2654435761;
  return (from = 0, to = 1) => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 1013904223) >>> 0;
    return from + (((state ^ (state >>> 13)) >>> 0) / 4294967296) * (to - from);
  };
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const arcOf = ([x, z]: Place, radius: number, from: number, to: number, steps: number): Place[] => times(steps + 1, (i) => {
  const a = lerp(from, to, i / steps) * RAD;
  return [x + Math.cos(a) * radius, z - Math.sin(a) * radius];
});

/**
 * How much of a drawing is left out, section 7.6 of docs/PINBALL.md. 0: nothing. 1, on a weak device: what stands outside the frame, and two
 * sides out of five. 2, without a graphics card: the small things too, and three sides out of five.
 */
export type Cut = 0 | 1 | 2;
export const cutOf = (level: Level): Cut => (level === 'plain' ? 2 : level === 'low' ? 1 : 0);
const KEPT = [1, 0.6, 0.4] as const;
export const fewer = (count: number, cut: Cut, least = 3) => (cut && count > least ? Math.max(least, Math.round(count * KEPT[cut])) : count);

/** A plate without its lower side, which nobody sees, nor the triangles that a cut of 0 leaves as thin as a line. */
export function topOf(mesh: Mesh): Mesh {
  const { vertices: v, indices } = mesh;
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const corners = [indices[i], indices[i + 1], indices[i + 2]];
    if (corners.some((at) => v[at * 6 + 5] < -0.5)) continue;
    const [[a, b, c], [d, e, f]] = [1, 2].map((k) => [0, 1, 2].map((axis) => v[corners[k] * 6 + axis] - v[corners[0] * 6 + axis]));
    if (Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d) > 1e-9) kept.push(...corners);
  }
  return { ...mesh, indices: new Uint16Array(kept) };
}

/** Its poles are at 0 exactly: no triangle without a surface. */
const globe = (sides: number, rings: number) => lathe(arcOf([0, 0], 1, -90, 90, rings).map(([x, z]) => [x > 1e-9 ? x : 0, -z] as const), sides);
/** Of radius 1, for each cut, made once for every round. The ball that plays is rounder than the rest at the lowest levels: it is what the player follows. */
export const BALLS = [globe(28, 18), globe(17, 12), globe(16, 8)] as const;
/** Those that wait their turn, up to four, and other small round things: one mesh, so one call for all of them. */
export const BEADS = [globe(18, 10), globe(14, 8), globe(10, 6)] as const;

/** Draws with the paint that was chosen last, whatever the group: `use` then shapes. */
export class Pen {
  readonly cut: Cut;
  private paint: [Material, Color, number, number] = ['satin', [1, 1, 1, 1], 0, 0];

  constructor(readonly r: Renderer3D) {
    this.cut = cutOf(r.level);
  }

  /** Fewer sides, steps or things on a weak device, but never under `least`. */
  few(count: number, least = 3) {
    return fewer(count, this.cut, least);
  }

  /** Fewer places of a line, with both its ends. */
  thin<T>(line: readonly T[], least = 3): readonly T[] {
    const steps = this.few(line.length - 1, least);
    return times(steps + 1, (i) => line[Math.round((i * (line.length - 1)) / steps)]);
  }

  use(material: Material, color: Color | string, seed = 0, glow = 0) {
    this.paint = [material, typeof color === 'string' ? hex(color) : color, seed, glow];
  }

  private get color() {
    const [material, color, seed, glow] = this.paint;
    this.r.material(material, seed);
    this.r.glow(glow);
    // Without the lights, nothing glows: the colour does it.
    return glow > 0 && this.cut > 1 ? dim(color, 1 + glow) : color;
  }

  /** A group, moved, then turned around y, x and z. */
  at(x: number, y: number, z: number, draw: () => void, turnY = 0, turnX = 0, turnZ = 0) {
    const { r } = this;
    r.push();
    r.translate(x, y, z);
    if (turnY) r.rotateY(turnY);
    if (turnX) r.rotateX(turnX);
    if (turnZ) r.rotateZ(turnZ);
    draw();
    r.pop();
  }

  scaled(x: number, y: number, z: number, draw: () => void) {
    this.r.push();
    this.r.scale(x, y, z);
    draw();
    this.r.pop();
  }

  mesh(mesh: Mesh, x = 0, y = 0, z = 0) {
    this.r.mesh(mesh, x, y, z, this.color);
  }

  box(x: number, y: number, z: number, width: number, height: number, depth: number, radius?: number) {
    this.r.box(x, y, z, width, height, depth, this.color, this.cut > 1 ? 0 : this.cut ? undefined : radius);
  }

  cylinder(x: number, y: number, z: number, radius: number, height: number) {
    if (this.cut) this.lathe(x, y - height / 2, z, [[radius, 0], [radius, height], [0, height]]);
    else this.r.cylinder(x, y, z, radius, height, this.color);
  }

  sphere(x: number, y: number, z: number, radius: number) {
    this.r.sphere(x, y, z, radius, this.color);
  }

  cone(x: number, y: number, z: number, radius: number, height: number) {
    this.r.cone(x, y, z, radius, height, this.color);
  }

  lathe(x: number, y: number, z: number, profile: readonly Point2[], sides = 14) {
    this.mesh(lathe(profile, this.few(sides, sides > 24 ? 16 : 5)), x, y, z);
  }

  tube(points: readonly Vec3[], radius: number | ((t: number) => number), sides = 6, closed = false) {
    this.mesh(tube(points, typeof radius === 'number' ? radius : points.map((_, i) => radius(i / (points.length - 1))), this.few(sides), closed));
  }

  rod(from: Vec3, to: Vec3, radius: number, sides = 6) {
    this.tube([from, to], radius, sides);
  }

  lump(x: number, y: number, z: number, radius: number, seed: number, sides: number, amount: number) {
    this.at(x, y, z, () => this.scaled(radius, radius, radius, () => this.mesh(lump(seed, this.few(sides, sides > 16 ? 14 : 5), amount))));
  }

  sheet(at: (u: number, v: number) => Vec3, columns: number, rows: number) {
    this.mesh(sheet(at, this.few(columns, 2), this.few(rows, 2)));
  }

  /** An outline of the floor, lying at the height `y` of its middle. */
  slab(outline: readonly Place[], y: number, height: number, bevel: number) {
    const made = plate(outline.map(([x, z]) => [x, -z]), height, this.cut > 1 ? 0 : bevel);
    this.at(0, y, 0, () => this.mesh(this.cut ? topOf(made) : made), 0, -Math.PI / 2);
  }

  /** A box from one place of the floor to another, its foot at `y`. */
  bar([ax, az]: Place, [bx, bz]: Place, y: number, height: number, thick: number) {
    this.at((ax + bx) / 2, y + height / 2, (az + bz) / 2, () => this.box(0, 0, 0, Math.hypot(bx - ax, bz - az), height, thick), Math.atan2(az - bz, bx - ax));
  }
}

/** Flat faces, each with its colour, that lie on each other in the order of the calls: a picture made of shapes, without any texture. */
export class Painter {
  private layers: { color: Color; points: number[]; indices: number[] }[] = [];

  constructor(readonly cut: Cut = 0) {}

  private face(color: Color, corners: readonly number[]) {
    let layer = this.layers.at(-1);
    if (layer?.color !== color) this.layers.push((layer = { color, points: [], indices: [] }));
    const first = layer.points.length / 3;
    for (let i = 0; i < corners.length; i += 2) layer.points.push(corners[i], 0, corners[i + 1]);
    return { indices: layer.indices, first };
  }

  /** Leaves room for some layers. */
  rise(count: number) {
    for (let i = 0; i < count; i++) this.layers.push({ color: [0, 0, 0, 1], points: [], indices: [] });
  }

  /** Around a place inside that sees every corner; default: the middle of the corners. */
  fill(corners: readonly Place[], color: Color, from?: Place) {
    const count = corners.length;
    // Four corners see each other: two triangles are enough.
    const plain = count < 5 && !from;
    const middle = from ?? [corners.reduce((sum, [x]) => sum + x, 0) / count, corners.reduce((sum, [, z]) => sum + z, 0) / count];
    const area = corners.reduce((sum, [x, z], i) => sum + x * corners[(i + 1) % count][1] - z * corners[(i + 1) % count][0], 0);
    const { indices, first } = this.face(color, [...(plain ? [] : middle), ...corners.flat()]);
    for (let i = plain ? 1 : 0; i < (plain ? count - 1 : count); i++) {
      const [a, b] = plain ? [first + i, first + i + 1] : [first + 1 + i, first + 1 + ((i + 1) % count)];
      indices.push(first, ...(area < 0 ? [a, b] : [b, a]));
    }
  }

  line(x0: number, z0: number, x1: number, z1: number, width: number, color: Color) {
    const k = width / 2 / (Math.hypot(x1 - x0, z1 - z0) || 1);
    const [nx, nz] = [(z0 - z1) * k, (x1 - x0) * k];
    this.fill([[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], color);
  }

  /** A line through places, with neat corners. `dash`: how many steps are drawn, then left out. */
  path(places: readonly Place[], width: number, color: Color, closed = false, dash?: readonly [number, number]) {
    const count = places.length;
    for (let i = 0; i < count - (closed ? 0 : 1); i++) {
      if (dash && i % (dash[0] + dash[1]) >= dash[0]) continue;
      const edge = (at: number, side: number): Place => {
        const [before, after] = [places[closed ? (at + count - 1) % count : Math.max(0, at - 1)], places[closed ? (at + 1) % count : Math.min(count - 1, at + 1)]];
        const k = (side * width) / 2 / (Math.hypot(after[0] - before[0], after[1] - before[1]) || 1);
        return [places[at % count][0] + (before[1] - after[1]) * k, places[at % count][1] + (after[0] - before[0]) * k];
      };
      const next = (i + 1) % count;
      this.fill([edge(i, 1), edge(next, 1), edge(next, -1), edge(i, -1)], color);
    }
  }

  circle(x: number, z: number, radius: number, color: Color, corners = 28) {
    const sides = fewer(corners, this.cut, 6);
    this.fill(arcOf([x, z], radius, 0, 360 - 360 / sides, sides - 1), color, [x, z]);
  }

  /** One mesh for each run of one colour, a hair above the one before. `upright`: it is turned to the eye, and takes the light of a floor all the same. */
  draw(w: Pen, material: Material, step = 0.0004, glow = 0, upright = false) {
    this.layers.forEach(({ color, points, indices }, i) => {
      if (points.length === 0) return;
      w.use(material, color, 1, glow);
      w.mesh(soup(points, points.map((_, axis) => (upright ? -(axis % 3 === 2) : +(axis % 3 === 1))), indices), 0, i * step, 0);
    });
  }
}

/** Rows of a net over a height: one mesh, with its own light. `fit` moves a place that must not stay where it is. */
export function field(
  xs: readonly number[], zs: readonly number[], height: (x: number, z: number) => number, keeps: (x: number, z: number) => boolean, fit = (x: number, z: number): Place => [x, z],
) {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const e = 0.05;
  for (const row of zs) for (const column of xs) {
    const [x, z] = fit(column, row);
    points.push(x, height(x, z), z);
    const [a, b] = [(height(x - e, z) - height(x + e, z)) / (2 * e), (height(x, z - e) - height(x, z + e)) / (2 * e)];
    const length = Math.hypot(a, 1, b);
    normals.push(a / length, 1 / length, b / length);
  }
  const wide = xs.length;
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < wide; i++) {
    if (!keeps((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) continue;
    const at = j * wide + i;
    indices.push(at, at + 1, at + wide + 1, at, at + wide + 1, at + wide);
  }
  return soup(points, normals, indices);
}
/** Close steps around the table, and long ones to the sides of a wide screen. */
export const across = (steps: number) => [-60, -40, -28, -20, -15, ...times(steps + 1, (i) => -11.5 + (i * 23) / steps), 15, 20, 28, 40, 60];
export const between = (from: number, to: number, steps: number) => times(steps + 1, (i) => lerp(from, to, i / steps));

/** Stones on the floor, no two alike. `sides`: fewer for those that are far away. */
export function rocks(w: Pen, places: readonly Place[], color: Color, small: number, large: number, seed: number, sides = 11) {
  const chance = dice(seed);
  for (const [x, z] of places) w.at(x, 0, z, () => w.scaled(chance(small, large), chance(small, large) * 0.8, chance(small, large), () => {
    w.use('stone', blend(color, hex('7a7683'), chance() * 0.5), chance(0, 50));
    w.lump(0, 0.3, 0, 0.6, Math.floor(chance(0, 99)), sides, 0.24);
  }), chance(0, 6));
}

/** Discs on each other, flat, of radius 1 at most. */
function veils(sides: number, rings: number): Mesh {
  const points: number[] = [];
  const indices: number[] = [];
  for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) {
    const [a, radius] = [(-i * TURN) / sides, 1 - k / rings];
    points.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    if (i > 1) indices.push(k * sides, k * sides + i - 1, k * sides + i);
  }
  return soup(points, points.map((_, axis) => (axis % 3 === 1 ? 1 : 0)), indices);
}
/** How much of the floor they cover, one by one. */
const covered = (sides: number, rings: number) => times(rings, (k) => (1 - k / rings) ** 2).reduce((sum, area) => sum + area) * (sides / 2) * Math.sin(TURN / sides);
/**
 * A glow that also shows on a light floor, where a halo adds nothing: for the lamps and the trail. For each cut, one mesh for every round: 84, 40 and
 * 24 triangles, more than twenty times in a busy picture. `strong`: multiplies its alpha, so that fewer discs give as much light.
 */
export const VEILS = ([[16, 6], [12, 4], [10, 3]] as const).map(([sides, rings]) => ({ mesh: veils(sides, rings), strong: covered(16, 6) / covered(sides, rings) }));

/** Shafts of light that fall from the surface, on an upright sheet: some thin veils on each other. */
export function rays(veils: number): Mesh {
  const chance = dice(77);
  const points: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 17; i++) {
    const [x, wide, low] = [-22 + i * 2.7 + chance(-1, 1), chance(0.35, 1.1), -6];
    for (let k = 1; k <= veils; k++) {
      const first = points.length / 3;
      const [top, foot] = [wide * 0.45 * (k / veils), wide * (0.4 + k / veils)];
      points.push(x - top, 13, 0, x + top, 13, 0, x + 7 + foot, low, 0, x + 7 - foot, low, 0);
      indices.push(first, first + 3, first + 2, first, first + 2, first + 1);
    }
  }
  return soup(points, points.map((_, i) => (i % 3 === 2 ? 1 : 0)), indices);
}

/** Walls along places, with a round post at each corner. `top`: a line of another colour in their upper side. */
export function wall(w: Pen, places: readonly Place[], height: number, thick: number, material: Material, color: Color, { top, seed = 1 }: { top?: Color; seed?: number } = {}) {
  for (let i = 0; i + 1 < places.length; i++) {
    w.use(material, color, seed + i * 1.7);
    w.bar(places[i], places[i + 1], 0, height, thick);
    if (!top) continue;
    w.use('brass', top, seed);
    w.bar(places[i], places[i + 1], height - 0.003, 0.03, thick * 0.42);
  }
  w.use(material, color, seed);
  for (const [x, z] of places) w.cylinder(x, height / 2, z, thick / 2, height - 0.001);
}

/** Part of a ring that stands on the floor, its two upper edges cut. */
export function ring(w: Pen, [cx, cz]: Place, inner: number, outer: number, height: number, y = 0, bevel = 0.07) {
  const steps = w.few(48);
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const profile: [radius: number, height: number, out: number, up: number][] = [
    [outer, 0, 1, 0], [outer, height - bevel, 1, 0], [outer - bevel, height, 0, 1], [inner + bevel, height, 0, 1], [inner, height - bevel, -1, 0], [inner, 0, -1, 0],
  ];
  for (let i = 0; i <= steps; i++) {
    const a = (i * Math.PI) / steps;
    const [cos, sin] = [Math.cos(a), -Math.sin(a)];
    profile.forEach(([radius, up, nx, ny], j) => {
      points.push(cx + cos * radius, y + up, cz + sin * radius);
      normals.push(cos * nx, ny, sin * nx);
      if (i === steps || j === profile.length - 1) return;
      const at = i * profile.length + j;
      indices.push(at, at + profile.length, at + profile.length + 1, at, at + profile.length + 1, at + 1);
    });
  }
  w.mesh(soup(points, normals, indices));
}

/** The frame around the playfield, 0.85 high. */
export function frame(w: Pen, body: Material, wood: Color, brass: Color) {
  const [height, thick, near] = [0.85, 0.62, 21.5];
  w.use(body, wood, 4);
  ring(w, [0, 5], 5, 5 + thick, height);
  for (const s of [-1, 1]) {
    const x = s * (5 + thick / 2);
    // Each piece of wood has its grain along its length.
    w.use(body, wood, 4 + s);
    w.bar([x, 5], [x, near + 0.4], 0, height, thick);
    w.use('brass', brass, 2);
    w.bar([x, 5], [x, near], height - 0.004, 0.03, 0.07);
    w.box(x, height / 2 + 0.02, near + 0.36, thick + 0.05, height + 0.03, 0.74, 0.09);
    w.lathe(x, height + 0.05, near + 0.36, [[0.17, 0], [0.16, 0.05], [0.1, 0.09], [0, 0.1]]);
    w.use(body, wood, 8);
    w.box(x, height + 0.03, near + 0.36, thick * 0.55, 0.05, 0.4);
  }
  w.use('brass', brass, 2);
  ring(w, [0, 5], 5 + thick / 2 - 0.035, 5 + thick / 2 + 0.035, 0.03, height - 0.008, 0.008);
  w.use(body, wood, 9);
  w.box(0, height / 2 - 0.02, near + 0.35, 10 + 2 * thick, height + 0.02, 0.7, 0.08);
}

/** Post of a sling: turned wood under a brass knob. */
function post(w: Pen, [x, z]: Place, height: number, r: number, body: Material, wood: Color, brass: Color) {
  w.use(body, wood, x * 3 + z);
  w.lathe(x, 0, z, [[r * 1.35, 0], [r * 1.35, 0.05], [r, 0.12], [r * 0.86, height * 0.5], [r, height * 0.82], [r, height]], 12);
  w.use('brass', brass, 1);
  w.lathe(x, height, z, [[r * 1.15, 0], [r * 1.15, 0.04], [r * 0.9, 0.1], [r * 0.45, 0.15], [0, 0.165]], 12);
}

/** The corners of a sling: side 0 on the left, 1 on the right. */
const slingOf = (side: number) => LOWER.sling.map((place) => (side ? mirror(place) : place));

/** What stays of a sling while its ropes bend. */
export function slingPosts(w: Pen, side: number, body: Material, wood: Color, brass: Color) {
  for (const place of slingOf(side)) post(w, place, 0.5, 0.11, body, wood, brass);
}

/** Two ropes around the posts, and a plate over them. */
export function sling(w: Pen, side: number, rope: Color, top: Color, line: Color) {
  const corners = slingOf(side);
  const middle: Place = [0, 1].map((i) => (corners[0][i] + corners[1][i] + corners[2][i]) / 3) as unknown as Place;
  const towards = (k: number) => corners.map(([x, z]): Place => [lerp(middle[0], x, k), lerp(middle[1], z, k)]);
  const angle = (from: Place, to: Place) => Math.atan2(to[1] - from[1], to[0] - from[0]);
  // Counterclockwise seen from the player, so that the rope goes round the outside of each post.
  const order = side ? corners : [...corners].reverse();
  const loop = order.flatMap((place, i): Place[] => {
    const start = angle(order[(i + 2) % 3], place) - Math.PI / 2;
    const turn = (angle(place, order[(i + 1) % 3]) - Math.PI / 2 - start + 2 * TURN) % TURN;
    const bend = turn > Math.PI ? turn - TURN : turn;
    const steps = w.few(5, 2);
    return times(steps + 1, (k) => [place[0] + Math.cos(start + (bend * k) / steps) * 0.15, place[1] + Math.sin(start + (bend * k) / steps) * 0.15]);
  });
  w.use('fur', rope, 3);
  for (const y of [0.2, 0.33]) w.tube(loop.map(([x, z]) => [x, y, z]), 0.05, 7, true);
  w.use('satin', top, 5);
  w.slab(towards(1.02), 0.56, 0.07, 0.025);
  w.use('brass', line, 2);
  const inner = towards(0.72);
  w.tube(inner.flatMap(([x, z], i): Vec3[] => [[x, 0.6, z], [(x + inner[(i + 1) % 3][0]) / 2, 0.6, (z + inner[(i + 1) % 3][1]) / 2]]), 0.022, 5, true);
}

/** What closes both sides of the lower third: a ledge from the frame to the line that the ball follows, with a brass edge. */
export function shoulders(w: Pen, body: Material, wood: Color, brass: Color, height = 0.44) {
  const line = LOWER.guide;
  const [ex, ez] = line.at(-1)!;
  const outline: Place[] = [...line, [ex - 0.2, ez + 0.3], [ex - 0.2, 19.8], [-5, 19]];
  for (const m of [(place: Place) => place, mirror]) {
    w.use(body, wood, 1);
    w.slab(outline.map(m), height / 2, height, 0.04);
    w.use('brass', brass, 2);
    w.tube(line.map(m).map(([x, z]) => [x, height - 0.02, z]), 0.06, 8);
  }
}

/** The near end: two sloping plates, the groove of the balls in reserve on the left, the porthole of the story on the right. */
export function apron(w: Pen, body: Material, wood: Color, plateColor: Color, brass: Color, enamel: Color) {
  for (const m of [(place: Place) => place, mirror]) {
    const outline = ([[-5, 19], [-1.55, 20.7], [-1.55, 21.5], [-5, 21.5]] as const).map(m);
    w.use(body, plateColor, 3);
    w.slab(outline, 0.52, 0.12, 0.03);
    w.use('brass', brass, 1);
    w.rod([outline[0][0], 0.6, outline[0][1] + 0.12], [outline[1][0], 0.6, outline[1][1] + 0.12], 0.03);
  }
  w.use(body, wood, 2);
  w.box(AXIS, 0.28, 21.3, 2.4, 0.56, 0.4);
  w.use('brass', brass, 4);
  w.rod([-4.55, 0.6, 20.62], [-2.75, 0.6, 20.95], 0.2, 10);
  w.use('matte', hex('20130d'), 1);
  w.rod([-4.5, 0.68, 20.6], [-2.8, 0.68, 20.93], 0.155, 10);
  const [x, z] = PORTHOLE;
  w.use('brass', brass, 5);
  w.lathe(x, 0.58, z, [[0.72, 0], [0.72, 0.05], [0.66, 0.1], [0.56, 0.1], [0.55, 0.03], [0.5, 0.03]], 30);
  w.use('enamel', enamel, 2);
  w.cylinder(x, 0.595, z, 0.56, 0.02);
}
export const PORTHOLE: Place = [2.9, 20.62];

/** A flipper of any length, its pivot at the origin and its tip along x: rubber, enamel, an inlaid line, a brass cap. */
export function flipper(w: Pen, length: number, body: Color, band: Color, brass: Color) {
  const { base, tip } = FLIPPER;
  const outline = (r0: number, r1: number): Place[] => {
    const lean = Math.asin((r0 - r1) / length) / RAD;
    return [...arcOf([0, 0], r0, 90 - lean, 270 + lean, w.few(9)), ...arcOf([length, 0], r1, -90 + lean, 90 - lean, w.few(9))];
  };
  w.use('rubber', band, 2);
  w.slab(outline(base, tip), 0.26, 0.3, 0.05);
  w.use('enamel', body, 2);
  w.slab(outline(base - 0.06, tip - 0.055), 0.27, 0.44, 0.05);
  w.use('enamel', band, 2);
  w.slab(outline(0.13, 0.05), 0.49, 0.05, 0.015);
  w.use('brass', brass, 1);
  w.lathe(0, 0.48, 0, [[0.2, 0], [0.2, 0.06], [0.15, 0.11], [0, 0.125]], 18);
}

/** The direction of a line in space at one of its points, seen from above. */
export const sideAt = (points: readonly Vec3[], i: number): readonly [number, number] => {
  const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(b[2] - a[2]) / length, (a[0] - b[0]) / length];
};

/** Ramp of planks with rails of rope. `mouth`: how wide it is at its foot, over the first 1.2 units, where the ball gets in. */
export function plankRamp(w: Pen, points: readonly Vec3[], wide: number, wood: Color, rope: Color, seed = 1, mouth = wide) {
  const rail = 0.42;
  const chance = dice(seed);
  const from = points[0];
  const widthAt = ([x, y, z]: Vec3) => lerp(mouth, wide, clamp(Math.hypot(x - from[0], y - from[1], z - from[2]) / 1.2));
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const [dx, dy, dz] = minus(q, p);
    const flat = Math.hypot(dx, dz);
    w.use('wood', dim(wood, chance(0.82, 1.14)), chance(0, 40));
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => w.box(0, -0.045, 0, widthAt(p), 0.08, Math.hypot(flat, dy) * 0.93), Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  for (const side of [-1, 1]) {
    const edge = points.map((place, i): Vec3 => {
      const [nx, nz] = sideAt(points, i);
      const [[x, y, z], out] = [place, side * (widthAt(place) / 2 - 0.03)];
      return [x + nx * out, y, z + nz * out];
    });
    w.use('varnish', dim(wood, 0.6), 7);
    w.tube(w.thin(edge).map(([x, y, z]) => [x, y + 0.02, z]), 0.06);
    const posts = edge.filter((_, i) => i % 4 === 0);
    for (const [x, y, z] of posts) w.cylinder(x, y + rail / 2, z, 0.05, rail);
    w.use('fur', rope, 2);
    for (let i = 0; i + 1 < posts.length; i++) {
      const [a, b] = [posts[i], posts[i + 1]];
      const steps = w.few(5, 2);
      w.tube(times(steps + 1, (k) => {
        const t = k / steps;
        return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + rail - 0.02 - 0.48 * t * (1 - t), lerp(a[2], b[2], t)];
      }), 0.028, 5);
    }
  }
}

/**
 * Two wires with ties, and legs at these shares of its length. It stops where a ball on the floor could touch it. `wall`: the legs that stand near
 * this wall lean on it, so that the lane under the wire stays free.
 */
export function wireRail(w: Pen, path: readonly Point[], color: Color, legs: readonly number[], wall?: { x: number; height: number }) {
  const gauge = 0.3;
  const points = curve(path, 0.24).filter(([, y]) => y > 0.6);
  const under = (i: number): Vec3 => [points[i][0], points[i][1] - 0.06, points[i][2]];
  const wires = [1, -1].map((side) => points.map(([x, y, z], i): Vec3 => {
    const [nx, nz] = sideAt(points, i);
    return [x + nx * side * gauge, y + 0.12, z + nz * side * gauge];
  }));
  w.use('brass', color, 2);
  for (const wire of wires) w.tube(w.thin(wire), 0.036);
  for (let i = 2; i < points.length; i += w.cut > 1 ? 10 : 5) {
    const low = under(i);
    const half = (wire: Vec3): Vec3 => [(wire[0] + low[0]) / 2, low[1] + 0.03, (wire[2] + low[2]) / 2];
    w.tube([wires[0][i], half(wires[0][i]), low, half(wires[1][i]), wires[1][i]], 0.029, 5);
  }
  for (const share of legs) {
    const [x, y, z] = under(Math.round(share * (points.length - 1)));
    const [at, foot] = wall && Math.abs(wall.x - x) < 1.2 ? [wall.x, wall.height] : [x, 0];
    if (at !== x) w.rod([x, y, z], [at, y, z], 0.045);
    w.cylinder(at, (y + foot) / 2, z, 0.045, y - foot);
    w.cylinder(at, foot + 0.03, z, foot ? 0.075 : 0.12, 0.06);
  }
}

/** Storm lantern. Its halo is drawn with the lamps. */
export function lantern(w: Pen, x: number, y: number, z: number, brass: Color, light: Color) {
  w.at(x, y, z, () => {
    w.use('brass', brass, 3);
    w.lathe(0, 0, 0, [[0.19, 0], [0.19, 0.05], [0.13, 0.09], [0.13, 0.12]]);
    w.lathe(0, 0, 0, [[0.15, 0.4], [0.16, 0.43], [0.06, 0.53], [0.055, 0.58], [0, 0.59]]);
    for (let i = 0; i < 4; i++) w.cylinder(Math.cos(i * TURN / 4 + 0.6) * 0.125, 0.26, Math.sin(i * TURN / 4 + 0.6) * 0.125, 0.014, 0.3);
    w.tube(w.thin(times(9, (i): Vec3 => [0.13 * Math.cos((i * Math.PI) / 8), 0.5 + 0.2 * Math.sin((i * Math.PI) / 8), 0])), 0.012, 5);
    w.use('matte', light, 0, 1.6);
    w.lathe(0, 0, 0, [[0.09, 0.12], [0.105, 0.24], [0.085, 0.38], [0, 0.4]], 12);
  });
}
