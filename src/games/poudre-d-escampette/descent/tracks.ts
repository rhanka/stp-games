import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp } from '../maths';
import type { Sculptor } from '../sculptor';
import { drawLaterModel } from './panorama';
import type { RiderPose } from './rider';
import type { Ride } from './rules';
import type { Course } from './track';

/** Transforms a point on the rig to course coordinates, where distance increases downhill. */
export function coursePoint({ position: [x, y, z], heading, pitch }: RiderPose) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (side: number, up: number, back: number) => {
    const depth = cp * back - sp * up;
    return [x + ch * side - sh * depth, y + cp * up + sp * back, -z - sh * side - ch * depth] as const;
  };
}

const LIMIT = 72;
const SHADOWS = 12;
type Edge = { x: number; s: number; y: number };
interface Mark {
  rows: readonly Edge[][];
  s: number;
}

export function contacts(r: Readonly<Ride>): readonly [Pick<Edge, 'x' | 's'>, Pick<Edge, 'x' | 's'>] {
  const width = r.craft === 'board' ? 0.123 : 0.204;
  const sideX = Math.cos(r.heading) * width;
  const sideS = -Math.sin(r.heading) * width;
  const tailX = Math.sin(r.heading) * 0.36;
  const tailS = Math.cos(r.heading) * 0.36;
  const contact = (side: number) => {
    const x = r.x + side * sideX - tailX;
    const s = r.s + side * sideS - tailS;
    return { x, s };
  };
  return [contact(-1), contact(1)];
}

/** Sculpted props that never appear on the opening picture: mid-slope cliffs (s >= 715 m) and the finish banner (s = 1920 m). */
export function drawFarProps(o: Sculptor, course: Course, k: number) {
  const s0 = k * course.strip, end = s0 + course.strip;
  for (const { x, s, size, tone, kind } of course.featuresAt(k)) {
    if (kind !== 'cliff') continue;
    o.at(x, course.ground(x, s + 2.2), -(s + .2));
    for (const [col, ox, oy, oz, w, h, d] of [
      [0x475970, 0, .45, 0, 1.9, .92, 2.2], [0x6d7f96, -.55, .42, -.4, .65, .85, 1.5], [0x5a6c83, .55, .38, -.3, .65, .78, 1.6],
    ]) o.paint(col, 'stone').box(size * ox, tone * oy, oz, size * w, tone * h, d);
  }
  if (course.length >= s0 && course.length < end) {
    const cx = course.centre(course.length);
    for (const side of [-1, 1]) o.at(cx + side * 10, course.ground(cx + side * 10, course.length), -course.length).paint(0x18556b).box(0, 2.15, 0, .25, 4.3, .28);
    o.at(cx, course.ground(cx + 10, course.length) + 3.85, -course.length);
    for (let i = 0; i < 20; i++) for (let row = 0; row < 2; row++) o.paint((i + row) % 2 ? 0x174960 : 0xf5f6e9, 'cloth').box(i - 9.5, row * .37, 0, 1, .37, .13);
  }
}

export function createTracks(course: Course) {
  const history: (Mark | null)[] = [];
  const data = new Float32Array((LIMIT * 2 * 5 + SHADOWS * 15) * MODEL_FLOATS);
  const packed = new Uint16Array(data.buffer);
  const triangles = new Uint32Array(LIMIT * 48 + SHADOWS * 48);
  const model = { vertices: data, indices: triangles, revision: 0 } satisfies Model;
  let vertex = 0;
  let index = 0;
  let next = 0;
  let lastTick = -1;

  function point(x: number, s: number, across: number, along: number, mode: 3 | 4, y: number) {
    const v = vertex++ * MODEL_FLOATS;
    data[v] = x;
    data[v + 1] = y;
    data[v + 2] = -s;
    packed[v * 2 + 16] = half(across);
    packed[v * 2 + 17] = half(along);
    packed[v * 2 + 19] = half(mode);
  }

  /** Joins two rows at the supplied column, using the next vertex of each row. */
  function quad(a: number, b: number) {
    triangles[index++] = a; triangles[index++] = a + 1; triangles[index++] = b + 1;
    triangles[index++] = a; triangles[index++] = b + 1; triangles[index++] = b;
  }

  function shadow(pose: RiderPose) {
    const { crouch, landing, air, edge, position: [x, , z], craft } = pose;
    const s = -z;
    const board = craft === 'board';
    const sag = Math.max(crouch, landing * .93, air ? .65 : 0, .20 + Math.abs(edge) * .27);
    const lean = -.6 * edge * (air ? .3 : 1) + 1.15 * Math.sin(Math.PI * Math.sqrt(pose.fall));
    const height = .91 - .24 * sag;
    const chest = height + .37;
    const cl = Math.cos(lean), sl = Math.sin(lean);
    const toCourse = coursePoint(pose);
    const gx = course.grade(x, s, .5, true);
    const gs = course.grade(x, s, .5);
    const rate = Math.max(.26, .40 - gx * .76 - gs * .48);
    type Joint = readonly [number, number, number];
    const project = ([u, v, w]: Joint) => {
      const [ox, oy, os] = toCourse(u * cl - v * sl, v * cl + u * sl, w);
      const t = Math.max(0, (oy - course.ground(ox, os)) / rate);
      return [ox - t * .76, os - t * .48];
    };
    const segment = (a: Joint, b: Joint, radius: number) => {
      const [ax, as] = project(a);
      const [bx, bs] = project(b);
      const dx = bx - ax, ds = bs - as;
      const length = Math.hypot(dx, ds) || 1;
      const width = radius + .07;
      const ux = dx / length, us = ds / length;
      const padding = width * 1.35;
      const rows = [-padding, 0, length * .5, length, length + padding];
      for (let row = 0; row < rows.length; row++) {
        const at = rows[row];
        for (let i = 0; i < 3; i++) {
          const u = i - 1;
          const px = ax + ux * at + us * u * width;
          const ps = as + us * at - ux * u * width;
          point(px, ps, u, row === 0 ? -1 : row === 4 ? 1 : 0, 4, course.ground(px, ps) + .034);
          const n = vertex - 1;
          if (row && i) quad(n - 4, n - 1);
        }
      }
    };
    const hip: Joint = [0, height, .06 * sag];
    const shoulders: Joint = [0, chest, -.13 - .19 * sag];
    segment(hip, shoulders, .21);
    segment([0, chest + .09, shoulders[2]], [0, chest + .26, shoulders[2] - .03], .135);
    for (const side of [-1, 1]) {
      const foot: Joint = [side * .18, .09, board ? side * .25 : 0];
      const knee: Joint = [side * .18, .45, foot[2] - .08 - .20 * sag];
      segment(foot, knee, .08);
      segment(knee, [side * .12, hip[1], hip[2]], .10);
      const elbow: Joint = [side * (.34 + .08 * Number(air)), chest - .13, shoulders[2] + .08];
      segment([side * .20, chest, shoulders[2]], elbow, .074);
      segment(elbow, [side * .44, chest - .25 + .18 * Number(air), shoulders[2] - .20], .055);
      if (!board) segment([foot[0], .025, -.78], [foot[0], .025, .73], .064);
    }
    if (board) segment([0, .035, -.72], [0, .035, .72], .13);
  }

  return {
    step(r: Readonly<Ride>) {
      if (r.s < next - 2) { history.length = 0; next = 0; }
      if (r.air || r.fall || r.railId) {
        if (history.at(-1)) history.push(null);
        return;
      }
      if (r.s < next && history.at(-1)) return;
      next = r.s + 0.30;
      const width = 0.049 + clamp((r.skid - 0.13) * 0.26, 0, 0.105);
      const dx = Math.cos(r.direction) * width;
      const ds = -Math.sin(r.direction) * width;
      const rows = contacts(r).map(edge => [-1, -.5, 0, .5, 1].map(u => {
        const x = edge.x + u * dx;
        const s = edge.s + u * ds;
        const height = 0.014 + Math.max(0, 1 - Math.abs(Math.abs(u) - .54) * 2) * .016;
        return { x, s, y: course.ground(x, s) + height };
      }));
      history.push({ rows, s: r.s });
      if (history.length > LIMIT) history.splice(0, history.length - LIMIT);
    },
    draw(r: Renderer3D, ride: Readonly<Ride>, eyeS: number, pose: RiderPose) {
      if (ride.tick !== lastTick) {
        lastTick = ride.tick;
        vertex = index = 0;
        for (const side of [0, 1] as const) {
          let previous = -1;
          for (const mark of history) {
            if (!mark || mark.s < eyeS - 1.2) {
              previous = -1;
              continue;
            }
            const start = vertex;
            const fade = clamp((22 - (ride.s - mark.s)) / 12, 0, 1);
            for (const [i, { x, s, y }] of mark.rows[side].entries()) point(x, s, i / 2 - 1, fade, 3, y);
            if (previous >= 0) for (let j = 0; j < 4; j++) quad(previous + j, start + j);
            previous = start;
          }
        }
        shadow(pose);
        model.vertices = data.subarray(0, vertex * MODEL_FLOATS);
        model.indices = triangles.subarray(0, index);
        model.revision++;
      }
      drawLaterModel(r, 'descent-grooves', model, true);
    },
  };
}
