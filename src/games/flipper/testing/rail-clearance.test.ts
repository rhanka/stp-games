import { expect, it } from 'vitest';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import { BALLS, LIP, Pen, sideAt, WIRE_GAUGE } from '../kit';
import { BALL, compile, curve, type Rail } from '../physics';
import { createRound } from '../rules';
import { caveHill, jarBody, jarLid, terraceRamp } from '../scenes/arabian-nights';
import { JARS } from '../scenes/arabian-nights.journey';
import { TABLE_NAMES, TABLES } from '../tables';
import type { Point } from '../tables/types';
import { statesOf } from './check';
import { PARTS, solidView } from './parts';
import { apart, drawn, onFloor, openScene, type Triangle } from './space';

const shipped = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);
const spacing = 0.04;
const contact = 0.05;
type Sample = { point: Point; s: number; i: number };
const axes = [0, 1, 2] as const;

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

it.each(shipped)('%s keeps the ball clear on every rail', (name) => {
  const world = compile(TABLES[name]);
  const hits = new Map<string, string>();
  for (const state of statesOf(world)) {
    const round = createRound(world, 1, true);
    round.step = state.step;
    round.left = world.table.story[state.step].goals.map(({ id }) => ({ id, count: 1 }));
    state.prepare(round.sim);
    round.sim.balls.length = 0;
    round.balls = 1;
    const view = solidView(round);
    for (let i = 0; i < 90; i++) view.update(1 / 60);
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
      return (names.get(batch) ?? batch.shape) + (paint ? ' #' + Array.from(paint, (byte) => byte.toString(16).padStart(2, '0')).join('') : '');
    };
    const fixed = drawn(view, scene, { keep: (batch) => batch.fixed === true, visit });
    const radius = Math.max(BALL, round.sim.size);
    const stillNear = onFloor(fixed, 0, 15, radius);
    const nearby = modelNear();
    const ball = round.sim.add({ r: radius });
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
      // The moving figures are drawn with the ball on the ride, so a vessel moored elsewhere
      // or a drawn bridge that lifts out of the way cannot be mistaken for an obstacle.
      const group = rail.ride ? 2 : 8;
      for (let start = 0; start < way.length; start += group) {
        const current = way[Math.min(start + (group >> 1), way.length - 1)];
        const { point: [x, y, z], s, i } = current;
        Object.assign(ball, { x, y, z, s, i, rail, wait: rail.ride * s / rail.len });
        const moving = drawn(view, scene, {
          keep: (batch) => !batch.fixed && !BALLS.some((mesh) => batch.mesh === mesh) && nearby(batch, [x, y + radius, z], radius + group * spacing),
          visit,
        });
        const movingNear = onFloor(moving, y - 0.5, y + 2 * radius + 0.5, radius);
        for (const sample of way.slice(start, start + group)) {
          const { point: [x, y, z] } = sample;
          const figures = !rail.ride || sample === current ? movingNear(x, z) : [];
          let gap = radius;
          let obstacle: Triangle | undefined;
          for (const triangle of [...stillNear(x, z), ...figures]) {
            // Planks, ties and the floor meet the foot of the ball. Ignore small rendering
            // differences around that contact, with the same penetration limit as rods.test.ts.
            if (Math.max(triangle[1], triangle[4], triangle[7]) < y + 0.13 || Math.min(triangle[1], triangle[4], triangle[7]) > y + 2 * radius) continue;
            const distance = apart(triangle, x, y + radius, z);
            if (distance >= gap) continue;
            gap = distance;
            obstacle = triangle;
          }
          if (gap > radius - contact) continue;
          const key = [id, Math.round(x * 2), Math.round(z * 2)].join(' ');
          hits.set(key, `${id} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}), distance ${gap.toFixed(2)} from ${label(obstacle!)}`);
        }
        for (const triangle of moving) labels.delete(triangle);
      }
      if (swap) {
        round.sim.set(swap, !!swapWasOn);
        round.sim.set(id, wasOn);
      }
    }
  }
  expect([...hits.values()]).toEqual([]);
}, 40_000);
