import { expect, it } from 'vitest';
import { bake } from '../../../gl3d/bake';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, type Model, type Scene } from '../../../gl3d/scene';
import type { Point2 } from '../../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { BALLS, LIP, Pen, sideAt, VEILS, WIRE_GAUGE } from '../kit';
import { BALL, compile, curve, type Rail, type World } from '../physics';
import { createRound } from '../rules';
import { caveHill, jarBody, jarLid, terraceRamp } from '../scenes/arabian-nights';
import { JARS } from '../scenes/arabian-nights.journey';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import type { Point } from '../tables/types';
import type { View3D } from '../view3d';
import { statesOf } from './check';
import { PARTS, solidView } from './parts';
import { apart, drawn, onFloor, openScene, type Triangle } from './space';

const shipped = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);
const spacing = 0.04;
/**
 * Tightened from 0.05 to 0.028: universal floor-exit landings sit 0.023 from the sling rope/cap
 * and Eighty Days quay sits 0.025 from the steamer.
 */
const contact = 0.028;
const wireContact = 0.01;
/**
 * See-through surfaces:
 * - Included in clearance checks (`translucent: true`): twenty-thousand-leagues `lock` glass cylinder
 *   (excluded only when testing `lock`'s own hugging brass side bars) and light shafts, treasure-island
 *   sunset clouds, and norse-myths northern lights curtains.
 * - Excluded: `VEILS` glow discs and `shadow`/`halo` billboards (non-solid light/shadow effects).
 */
/** Animation phases (frame counts from start) covering settled state and multiple oscillation extremes. */
const PHASES = [90, 84, 102, 114] as const;
type Sample = { point: Point; s: number; i: number };
const axes = [0, 1, 2] as const;

/** Wire return rails per shipped table (every table that has wire returns; norse-myths has only a solid glass bridge). */
const WIRE_RETURNS: Partial<Record<TableName, readonly string[]>> = {
  'treasure-island': ['wire'],
  'twenty-thousand-leagues': ['lock'],
  'eighty-days': ['coast'],
  odyssey: ['shore'],
  'arabian-nights': ['tower1', 'tower2', 'tower3'],
  'jungle-book': ['kaaL', 'kaaR'],
  'hansel-and-gretel': ['duck'],
  theseus: ['ship'],
};

/** Non-ride rails whose moving scenery depends on the ball's position along the rail. */
const BALL_DRIVEN = new Set(['quay', 'bifrost']);

/** Cull whole models far from the current section of path before reading their triangles. */
function modelNear() {
  const extents = new WeakMap<Model, readonly [Point, Point]>();
  return (batch: Batch, point: Point, reach: number) => {
    const { model, data, count } = batch;
    if (!model) return true;
    let box = extents.get(model);
    if (!box) {
      const min: [number, number, number] = [Infinity, Infinity, Infinity];
      const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      const { vertices } = model;
      for (let i = 0; i < vertices.length; i += MODEL_FLOATS) for (const axis of axes) {
        min[axis] = Math.min(min[axis], vertices[i + axis]);
        max[axis] = Math.max(max[axis], vertices[i + axis]);
      }
      box = [min, max];
      extents.set(model, box);
    }
    const [min, max] = box;
    for (let i = 0; i < count; i++) {
      const offset = i * INSTANCE_FLOATS;
      if (axes.every((axis) => {
        let lo = data[offset + axis * 4 + 3], hi = lo;
        for (const input of axes) {
          const factor = data[offset + axis * 4 + input];
          lo += factor * (factor < 0 ? max[input] : min[input]);
          hi += factor * (factor < 0 ? min[input] : max[input]);
        }
        return point[axis] + reach >= lo && point[axis] - reach <= hi;
      })) return true;
    }
    return false;
  };
}

const separation = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function direction(a: Point, b: Point): Point {
  const length = separation(a, b);
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length, (b[2] - a[2]) / length];
}

const triKey = (t: Triangle) => t.map((n) => Math.round(n * 1e4)).join(',');

/** Subdivide a polyline so no step exceeds `step`. */
function subdivide(line: readonly Vec3[], step = spacing): Vec3[] {
  const out: Vec3[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = separation(a, b);
    const count = Math.max(1, Math.ceil(length / step));
    for (let j = 1; j <= count; j++) {
      const t = j / count;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

type CapturedCall =
  | { kind: 'tube'; points: readonly Vec3[]; radius: number; sides?: number; closed?: boolean }
  | { kind: 'cylinder'; x: number; y: number; z: number; radius: number; height: number }
  | { kind: 'lathe'; x: number; y: number; z: number; profile: readonly Point2[]; sides?: number };

interface CapturedWire {
  id: string;
  wires: { line: readonly Vec3[]; radius: number }[];
  arms: { line: readonly Vec3[]; radius: number }[];
  posts: { x: number; y0: number; y1: number; z: number; radius: number; footRadius: number }[];
  calls: CapturedCall[];
}

/** Capture every wire, tie/hoop, arm and foot drawn in `still` for the wire returns of a table. */
function captureWireReturns(view: View3D, scene: Scene, world: World, ids: readonly string[]) {
  const rails = ids.map((id) => world.byId[id].rail!);
  const byId = new Map<string, CapturedWire>(ids.map((id) => [id, { id, wires: [], arms: [], posts: [], calls: [] }]));
  const armEnds = new Map<string, { x: number; y: number; z: number }[]>();
  const highPts = new Map(rails.map((r) => [r.part.id, r.pts.filter(([, y]) => y > LIP - 0.15)]));
  const nearestRail = (points: readonly Vec3[], limit: number) => {
    let bestId = '';
    let bestScore = Infinity;
    for (const r of rails) {
      const pts = highPts.get(r.part.id)!;
      let worst = 0;
      let sum = 0;
      for (const p of points) {
        let d = Infinity;
        for (const q of pts) {
          const dist = separation(p, q);
          if (dist < d) d = dist;
        }
        if (d > worst) worst = d;
        sum += d;
      }
      if (worst < limit && sum / points.length < bestScore) {
        bestScore = sum / points.length;
        bestId = r.part.id;
      }
    }
    return bestId;
  };
  const { tube, cylinder, lathe } = Pen.prototype;
  Pen.prototype.tube = function record(this: Pen, points, radius, sides, closed) {
    if ((this.r as Scene).depth === 0 && typeof radius === 'number' && radius <= 0.07) {
      if (points.length > 10 && !closed) {
        const id = nearestRail(points, 0.85);
        if (id) {
          const entry = byId.get(id)!;
          entry.wires.push({ line: points, radius });
          entry.calls.push({ kind: 'tube', points, radius, sides, closed });
        }
      } else if (points.length >= 5) {
        const id = nearestRail(points, 0.85);
        if (id) byId.get(id)!.calls.push({ kind: 'tube', points, radius, sides, closed });
      } else if (points.length === 2) {
        // Horizontal or angled leg arm from under/beside the rail to a wall or frame.
        const id = nearestRail([points[0]], 0.65);
        if (id && separation(points[0], points[1]) > 1e-4 && (Math.abs(points[0][1] - points[1][1]) < 0.05 || Math.abs(points[1][0] + 5.2) < 0.05)) {
          const entry = byId.get(id)!;
          entry.arms.push({ line: points, radius });
          entry.calls.push({ kind: 'tube', points, radius, sides, closed });
          (armEnds.get(id) ?? (armEnds.set(id, []), armEnds.get(id)!)).push({ x: points[1][0], y: points[1][1], z: points[1][2] });
        }
      }
    }
    tube.call(this, points, radius, sides, closed);
  };
  const matchPost = (x: number, topY: number, z: number) => {
    for (const [id, ends] of armEnds) {
      if (ends.some((e) => Math.hypot(e.x - x, e.z - z) < 0.05 && Math.abs(e.y - topY) < 0.12)) return id;
    }
    return nearestRail([[x, topY, z]], 0.25);
  };
  Pen.prototype.cylinder = function record(this: Pen, x, y, z, radius, height) {
    if ((this.r as Scene).depth === 0 && radius <= 0.13) {
      const top = y + height / 2;
      const isShaft = radius < 0.06;
      const id = isShaft ? matchPost(x, top, z) : (() => {
        for (const [rid, entry] of byId) {
          if (entry.posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.02 && Math.abs(p.y0 - (y - height / 2)) < 0.02)) return rid;
        }
        return '';
      })();
      if (id) {
        const entry = byId.get(id)!;
        if (isShaft) entry.posts.push({ x, y0: y - height / 2, y1: top, z, radius, footRadius: radius });
        else {
          const p = entry.posts.find((q) => Math.hypot(q.x - x, q.z - z) < 0.02);
          if (p) p.footRadius = Math.max(p.footRadius, radius);
        }
        entry.calls.push({ kind: 'cylinder', x, y, z, radius, height });
      }
    }
    cylinder.call(this, x, y, z, radius, height);
  };
  Pen.prototype.lathe = function record(this: Pen, x, y, z, profile, sides) {
    if ((this.r as Scene).depth === 0) {
      const maxR = Math.max(...profile.map((p) => p[0]));
      const maxH = Math.max(...profile.map((p) => p[1]));
      if (maxR <= 0.18 && maxH > 0.2) {
        const id = matchPost(x, y + maxH, z);
        if (id) {
          const entry = byId.get(id)!;
          entry.posts.push({ x, y0: y, y1: y + maxH, z, radius: 0.07, footRadius: maxR });
          entry.calls.push({ kind: 'lathe', x, y, z, profile, sides });
        }
      }
    }
    lathe.call(this, x, y, z, profile, sides);
  };
  try {
    scene.reset();
    view.render(scene, null);
  } finally {
    Object.assign(Pen.prototype, { tube, cylinder, lathe });
  }
  return [...byId.values()];
}

/** Bake captured Pen calls in isolation to get their exact triangle signatures. */
function ownTriangleKeys(calls: readonly CapturedCall[], camera: NonNullable<Scene['camera']>) {
  const scratch = openScene();
  const tris = drawn({
    render(r: Renderer3D) {
      r.begin(camera);
      r.still('own', bake, (inner: Renderer3D) => {
        const w = new Pen(inner);
        for (const call of calls) {
          if (call.kind === 'tube') w.tube(call.points, call.radius, call.sides, call.closed);
          else if (call.kind === 'cylinder') w.cylinder(call.x, call.y, call.z, call.radius, call.height);
          else w.lathe(call.x, call.y, call.z, call.profile, call.sides);
        }
      });
    },
  } as unknown as View3D, scratch);
  const counts = new Map<string, number>();
  for (const t of tris) {
    const k = triKey(t);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return { counts, total: tris.length };
}

it('joins the terrace, carpet and tower rails at the same height and heading', () => {
  const { byId } = compile(TABLES['arabian-nights']);
  for (const [from, to] of [['terrace', 'carpet'], ['carpet', 'tower1'], ['carpet', 'tower2'], ['carpet', 'tower3']]) {
    const incoming = byId[from].rail!.pts;
    const outgoing = byId[to].rail!.pts;
    expect(separation(incoming.at(-1)!, outgoing[0]), `${from} to ${to}`).toBeLessThan(1e-6);
    const a = direction(incoming.at(-2)!, incoming.at(-1)!);
    const b = direction(outgoing[0], outgoing[1]);
    expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], `${from} to ${to}`).toBeGreaterThan(Math.cos(Math.PI / 6));
  }
});

it('clears the terrace, cave and jars with the whole middle-return ball and its wires', () => {
  const world = compile(TABLES['arabian-nights']);
  const { byId } = world;
  const view = solidView(createRound(world, 1, true));
  const scene = openScene();
  view.render(scene, null);
  const camera = scene.camera!;
  const obstacles = drawn({ ...view, render(r) {
    r.begin(camera);
    const pen = new Pen(r);
    terraceRamp(pen, curve(byId.terrace.def.path!, 0.3));
    caveHill(pen);
    for (const id of JARS) {
      const { at: [x, z] = [0, 0], r = 0.62 } = byId[id].def;
      pen.at(x, 0, z, () => pen.scaled(r / 0.62, 1, r / 0.62, () => {
        jarBody(pen);
        pen.at(0, 1.1, 0, () => jarLid(pen));
      }));
    }
  } }, scene);
  const near = onFloor(obstacles, 0, 5, BALL + spacing);
  for (const { point: [x, y, z] } of samples(byId.tower2.rail!)) {
    const closest = Math.min(9, ...near(x, z).map((t) => apart(t, x, y + BALL, z)));
    expect(closest, `ball at ${x}, ${y}, ${z}`).toBeGreaterThan(BALL + spacing / 2);
  }
  const line = curve(byId.tower2.def.path!, 0.24).filter(([, y]) => y > LIP);
  for (const [x, y, z] of line.slice(6).flatMap(([x, y, z], i) => {
    const [nx, nz] = sideAt(line, i + 6);
    return [-WIRE_GAUGE, WIRE_GAUGE].map((side) => [x + nx * side, y + 0.12, z + nz * side]);
  })) {
    const closest = Math.min(9, ...near(x, z).map((t) => apart(t, x, y, z)));
    expect(closest, `wire at ${x}, ${y}, ${z}`).toBeGreaterThan(0.036 + 0.09);
  }
});

/** The exact line of the simulation, subdivided to sample the swept sphere. */
function samples({ pts, s }: Rail): Sample[] {
  return [{ point: pts[0], s: 0, i: 0 }, ...pts.slice(1).flatMap((end, i) => {
    const start = pts[i];
    const count = Math.ceil((s[i + 1] - s[i]) / spacing);
    return Array.from({ length: count }, (_, j): Sample => {
      const t = (j + 1) / count;
      return { point: [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t, start[2] + (end[2] - start[2]) * t],
        s: s[i] + (s[i + 1] - s[i]) * t, i };
    });
  })];
}

it.each(shipped)('%s keeps the ball, wires and feet clear on every rail', (name) => {
  const world = compile(TABLES[name]);
  const hits = new Map<string, string>();
  const wireHits = new Map<string, string>();
  const translucentSeen = new Set<string>();

  const isLightVeil = (batch: Batch) => VEILS.some((one) => one.mesh === batch.mesh);

  const states = statesOf(world);
  const wireIds = WIRE_RETURNS[name] ?? [];
  let captured: CapturedWire[] = [];

  for (let si = 0; si < states.length; si++) {
    const state = states[si];
    const round = createRound(world, 1, true);
    round.step = state.step;
    round.left = world.table.story[state.step].goals.map(({ id }) => ({ id, count: 1 }));
    state.prepare(round.sim);
    round.sim.balls.length = 0;
    round.balls = 1;
    const view = solidView(round);
    const scene = openScene();
    const names = new Map<Batch, string>();
    const labels = new Map<Triangle, readonly [Batch, number]>();
    const still = scene.still.bind(scene);
    scene.still = (id, ...args) => {
      const counts = new Map(scene.batches.map((batch) => [batch, batch.count]));
      still(id, ...args);
      for (const batch of scene.batches) if (batch.model && batch.count > (counts.get(batch) ?? 0)) names.set(batch, id);
    };
    const visit = (triangle: Triangle, batch: Batch, vertex: number) => labels.set(triangle, [batch, vertex]);
    const label = (triangle: Triangle) => {
      const [batch, vertex] = labels.get(triangle)!;
      const paint = batch.model && new Uint8Array(batch.model.vertices.buffer, vertex * MODEL_FLOATS * 4 + 20, 3);
      return (names.get(batch) ?? batch.shape) + (batch.translucent ? '[glass]' : '') + (paint ? ' #' + Array.from(paint, (byte) => byte.toString(16).padStart(2, '0')).join('') : '');
    };

    // Capture wire returns once on the first state (still geometry is identical across states).
    for (let i = 0; i < PHASES[0]; i++) view.update(1 / 60);
    if (si === 0 && wireIds.length) captured = captureWireReturns(view, scene, world, wireIds);

    const fixed = drawn(view, scene, { keep: (batch) => batch.fixed === true && !isLightVeil(batch), visit, translucent: true });
    for (const batch of scene.batches) if (batch.count > 0 && batch.translucent && batch.shape !== 'shadow') {
      translucentSeen.add(`${names.get(batch) ?? batch.shape} fixed=${!!batch.fixed} veil=${isLightVeil(batch)} count=${batch.count}`);
    }
    const radius = Math.max(BALL, round.sim.size);
    const stillNear = onFloor(fixed, 0, 15, radius);
    const nearby = modelNear();

    // Check captured wires and feet against non-self fixed triangles (state 0) and moving figures (every state & phase).
    const checkWirePoints = (
      entry: CapturedWire,
      nearFn: (x: number, z: number) => readonly Triangle[],
      tag: string,
    ) => {
      for (const [wi, { line, radius: r }] of entry.wires.entries()) {
        for (const [x, y, z] of subdivide(line, spacing)) {
          let gap = r;
          let obstacle: Triangle | undefined;
          for (const t of nearFn(x, z)) {
            if (Math.max(t[1], t[4], t[7]) < y - r || Math.min(t[1], t[4], t[7]) > y + r) continue;
            const d = apart(t, x, y, z);
            if (d < gap) { gap = d; obstacle = t; }
          }
          if (gap < r - 0.01) {
            const key = `${tag} ${entry.id} w${wi} ${Math.round(x * 2)} ${Math.round(z * 2)}`;
            wireHits.set(key, `WIRE(${tag}) ${entry.id}[${wi}] at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), dist ${gap.toFixed(3)} (r=${r}) from ${label(obstacle!)}`);
          }
        }
      }
      for (const [ai, { line, radius: r }] of entry.arms.entries()) {
        // Horizontal arm ends at the wall (for lock it plugs into the frame at x = -5.2); check up to 0.08 from the wall mount.
        const pts = subdivide(line, spacing);
        const end = line[line.length - 1];
        for (const [x, y, z] of pts) {
          if (tag === 'fixed' && Math.hypot(x - end[0], z - end[2]) < 0.08) continue;
          let gap = r;
          let obstacle: Triangle | undefined;
          for (const t of nearFn(x, z)) {
            if (Math.max(t[1], t[4], t[7]) < y - r || Math.min(t[1], t[4], t[7]) > y + r) continue;
            const d = apart(t, x, y, z);
            if (d < gap) { gap = d; obstacle = t; }
          }
          if (gap < r - 0.01) {
            const key = `${tag} ${entry.id} arm${ai} ${Math.round(x * 2)} ${Math.round(z * 2)}`;
            wireHits.set(key, `ARM(${tag}) ${entry.id}[${ai}] at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), dist ${gap.toFixed(3)} (r=${r}) from ${label(obstacle!)}`);
          }
        }
      }
      for (const [pi, post] of entry.posts.entries()) {
        // Foot attaches at y0 (floor=0 or wall top=0.55/0.85, whose brass trim rises 0.03 above y0).
        // On treasure-island, wire[0] stands offshore in the sea (z < 0, y0 = 0) and passes through the water/foam surface (y <= 0.65).
        const seaPier = name === 'treasure-island' && post.z < 0 && post.y0 === 0;
        const startY = tag === 'fixed' ? (seaPier ? 0.66 : post.y0 + 0.03 + post.radius) : post.y0;
        if (post.y1 <= startY) continue;
        for (const [x, y, z] of subdivide([[post.x, startY, post.z], [post.x, post.y1 - 0.06, post.z]], spacing)) {
          let gap = post.radius;
          let obstacle: Triangle | undefined;
          for (const t of nearFn(x, z)) {
            if (Math.max(t[1], t[4], t[7]) < y - post.radius || Math.min(t[1], t[4], t[7]) > y + post.radius) continue;
            const d = apart(t, x, y, z);
            if (d < gap) { gap = d; obstacle = t; }
          }
          if (gap < post.radius - wireContact) {
            const key = `${tag} ${entry.id} post${pi} ${Math.round(y * 4)}`;
            wireHits.set(key, `POST(${tag}) ${entry.id}[${pi}] at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), dist ${gap.toFixed(3)} (r=${post.radius}) from ${label(obstacle!)}`);
          }
        }
      }
    };

    if (si === 0 && captured.length) {
      const camera = scene.camera!;
      for (const entry of captured) {
        expect(entry.wires.length, `${name} ${entry.id} wires`).toBeGreaterThanOrEqual(2);
        const { counts, total } = ownTriangleKeys(entry.calls, camera);
        let matched = 0;
        const otherFixed = fixed.filter((t) => {
          const k = triKey(t);
          const n = counts.get(k);
          if (n && n > 0) {
            counts.set(k, n - 1);
            matched++;
            return false;
          }
          return true;
        });
        expect(matched, `${name} ${entry.id} own triangles`).toBe(total);
        checkWirePoints(entry, onFloor(otherFixed, 0, 15, 0.2), 'fixed');
      }
    }

    const ball = round.sim.add({ r: radius });
    for (let phase = 0; phase < PHASES.length; phase++) {
      if (phase > 0) for (let i = 0; i < PHASES[phase]; i++) view.update(1 / 60);
      if (captured.length) {
        // Check wire returns against moving figures at rest in this state & phase.
        // For twenty-thousand-leagues `lock`, its brass side bars hug its own translucent glass cylinder by design.
        const movingAtRest = drawn(view, scene, {
          keep: (batch) => !batch.fixed && !BALLS.some((mesh) => batch.mesh === mesh) && !isLightVeil(batch) && !(name === 'twenty-thousand-leagues' && batch.translucent),
          visit, translucent: true,
        });
        const movingRestNear = onFloor(movingAtRest, 0, 15, 0.2);
        for (const entry of captured) checkWirePoints(entry, movingRestNear, `s${state.step}p${phase}`);
        for (const t of movingAtRest) labels.delete(t);
      }
      for (const rail of world.rails) {
        const id = rail.part.id;
        const swap = rail.part.def.swap;
        const reaches = world.parts.filter((part) => part.def.to === id || part.def.fork?.includes(id));
        if (reaches.length && reaches.every((part) => !round.sim.on[part.index])) continue;
        const wasOn = round.sim.on[rail.part.index];
        if (!wasOn && !swap) continue;
        const swapWasOn = swap && round.sim.on[world.byId[swap].index];
        if (swap) {
          round.sim.set(swap, false);
          round.sim.set(id, true);
        }
        const way = samples(rail);
        const perSample = Boolean(rail.ride) || BALL_DRIVEN.has(id);
        if (!perSample) {
          // Moving scenery does not depend on ball position on this rail; draw once for this phase.
          const mid = way[way.length >> 1];
          Object.assign(ball, { x: mid.point[0], y: mid.point[1], z: mid.point[2], s: mid.s, i: mid.i, rail, wait: 0 });
          const moving = drawn(view, scene, {
            keep: (batch) => !batch.fixed && !BALLS.some((mesh) => batch.mesh === mesh) && !isLightVeil(batch),
            visit, translucent: true,
          });
          for (const batch of scene.batches) if (batch.count > 0 && batch.translucent && batch.shape !== 'shadow') {
            translucentSeen.add(`${names.get(batch) ?? batch.shape} fixed=${!!batch.fixed} veil=${isLightVeil(batch)} count=${batch.count}`);
          }
          const movingNear = onFloor(moving, 0, 15, radius);
          for (const sample of way) {
            const { point: [x, y, z] } = sample;
            let gap = radius;
            let obstacle: Triangle | undefined;
            const list = phase === 0 ? [...stillNear(x, z), ...movingNear(x, z)] : movingNear(x, z);
            for (const triangle of list) {
              if (Math.max(triangle[1], triangle[4], triangle[7]) < y + 0.13 || Math.min(triangle[1], triangle[4], triangle[7]) > y + 2 * radius) continue;
              const distance = apart(triangle, x, y + radius, z);
              if (distance >= gap) continue;
              gap = distance;
              obstacle = triangle;
            }
            if (gap <= radius - contact) {
              const key = [id, Math.round(x * 2), Math.round(z * 2)].join(' ');
              hits.set(key, `${id} p${phase} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), distance ${gap.toFixed(3)} from ${label(obstacle!)}`);
            }
          }
          for (const triangle of moving) labels.delete(triangle);
        } else {
          // Ride or ball-driven scenery: evaluate moving geometry at EVERY sample position.
          // For bifrost, only the gate moves (last 2.6 units); bridge is static across samples in this phase.
          const bridgeBatch = id === 'bifrost' ? new Set(['bridge']) : null;
          let staticBridgeNear: ((x: number, z: number) => readonly Triangle[]) | null = null;
          let staticBridgeTris: Triangle[] = [];
          if (bridgeBatch) {
            const mid = way[0];
            Object.assign(ball, { x: mid.point[0], y: mid.point[1], z: mid.point[2], s: mid.s, i: mid.i, rail, wait: 0 });
            staticBridgeTris = drawn(view, scene, {
              keep: (batch) => !batch.fixed && bridgeBatch.has(names.get(batch) ?? ''),
              visit, translucent: true,
            });
            staticBridgeNear = onFloor(staticBridgeTris, 0, 15, radius);
          }
          for (const sample of way) {
            const { point: [x, y, z], s, i } = sample;
            Object.assign(ball, { x, y, z, s, i, rail, wait: rail.ride ? rail.ride * s / rail.len : 0 });
            const moving = drawn(view, scene, {
              keep: (batch) => !batch.fixed && !(bridgeBatch?.has(names.get(batch) ?? '')) && !BALLS.some((mesh) => batch.mesh === mesh) && !isLightVeil(batch) && nearby(batch, [x, y + radius, z], radius + spacing),
              visit, translucent: true,
            });
            let gap = radius;
            let obstacle: Triangle | undefined;
            if (phase === 0) {
              for (const triangle of stillNear(x, z)) {
                if (Math.max(triangle[1], triangle[4], triangle[7]) < y + 0.13 || Math.min(triangle[1], triangle[4], triangle[7]) > y + 2 * radius) continue;
                const distance = apart(triangle, x, y + radius, z);
                if (distance >= gap) continue;
                gap = distance;
                obstacle = triangle;
              }
            }
            if (staticBridgeNear) {
              for (const triangle of staticBridgeNear(x, z)) {
                if (Math.max(triangle[1], triangle[4], triangle[7]) < y + 0.13 || Math.min(triangle[1], triangle[4], triangle[7]) > y + 2 * radius) continue;
                const distance = apart(triangle, x, y + radius, z);
                if (distance >= gap) continue;
                gap = distance;
                obstacle = triangle;
              }
            }
            for (const triangle of moving) {
              if (Math.max(triangle[1], triangle[4], triangle[7]) < y + 0.13 || Math.min(triangle[1], triangle[4], triangle[7]) > y + 2 * radius) continue;
              const distance = apart(triangle, x, y + radius, z);
              if (distance >= gap) continue;
              gap = distance;
              obstacle = triangle;
            }
            if (gap <= radius - contact) {
              const key = [id, Math.round(x * 2), Math.round(z * 2)].join(' ');
              hits.set(key, `${id} p${phase} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), distance ${gap.toFixed(3)} from ${label(obstacle!)}`);
            }
            for (const triangle of moving) labels.delete(triangle);
          }
          for (const triangle of staticBridgeTris) labels.delete(triangle);
        }
        if (swap) {
          round.sim.set(swap, !!swapWasOn);
          round.sim.set(id, wasOn);
        }
      }
    }
  }
  expect([...hits.values()]).toEqual([]);
  expect([...wireHits.values()]).toEqual([]);
}, 60_000);
