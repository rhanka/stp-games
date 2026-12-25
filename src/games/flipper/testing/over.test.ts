/** What hides the ball hides it in both views, and nothing that follows the ball comes out over it. By the bodies in 3D: no list of things to keep up. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { compile } from '../physics';
import { ORIGIN, UNIT } from '../place';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import { createView2D } from '../view2d';
import { PARTS, solidView } from './parts';
import { drawn, onFloor, openScene, type Triangle } from './space';

const open = (name: TableName) => {
  const round = createRound(compile(TABLES[name], 'classic'), 5);
  const r = createRecordingRenderer({ width: 360, height: 592 });
  /** The first call and the last one of what is drawn under the ball. */
  const layer: [number, number] = [0, 0];
  const look = PARTS[round.sim.world.table.id].flat();
  const flat = createView2D(round, { ...look, things(b, view) {
    layer[0] = r.calls.length;
    look.things?.(b, view);
    layer[1] = r.calls.length;
  } });
  return { round, sim: round.sim, solid: solidView(round), flat, r, layer };
};
type Table = ReturnType<typeof open>;
const NAMES = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);

/** Where a ball rolls, between the arch and the flippers. */
function rolls({ sim }: Table) {
  const random = createRandom(5);
  const places = new Map<string, [number, number]>();
  for (let i = 0; i < 20_000; i++) {
    if (i % 20 === 0) sim.hold(random() < 0.5 ? -1 : 1, random() < 0.5);
    if (sim.balls.length === 0) sim.add();
    if (i % 40 === 0) sim.launch(0.6 + 0.4 * random());
    sim.step();
    for (const { x, z, rail, hole, floor } of sim.balls) if (!rail && !hole && !floor && z < 17 && x < 4.2) places.set(`${Math.round(x * 4)} ${Math.round(z * 4)}`, [x, z]);
  }
  sim.balls.length = 0;
  return [...places.values()];
}

/** Whether a triangle, all of it higher than a ball on the floor, lies over a place. */
const overIt = (t: Triangle, x: number, z: number) => {
  if (Math.min(t[1], t[4], t[7]) < 0.74) return false;
  const side = (i: number, j: number) => (t[j] - t[i]) * (z - t[i + 2]) - (t[j + 2] - t[i + 2]) * (x - t[i]);
  const [a, b, c] = [side(0, 3), side(3, 6), side(6, 0)];
  return Math.abs(a + b + c) > 1e-9 && ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0));
};
const ring = (radius: number) => [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [radius * Math.cos((i * Math.PI) / 4), radius * Math.sin((i * Math.PI) / 4)])];
/** The whole ball, then its middle: the planks of a track leave light between them. */
const [AROUND, MIDDLE] = [ring(0.3), ring(0.08)];

type Call = ReturnType<typeof createRecordingRenderer>['calls'][number];
/** Whether a flat shape covers a place of the screen. */
const covers = ({ method, args }: Call, px: number, pz: number) => {
  if (method === 'circle') return Math.hypot(args[0] - px, args[1] - pz) < args[2];
  if (method === 'line') {
    const [ax, az, bx, bz, wide] = args as unknown as number[];
    const k = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(ax + k * (bx - ax) - px, az + k * (bz - az) - pz) < wide / 2;
  }
  if (method !== 'poly') return false;
  const points = args[0];
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    if (points[i + 1] > pz !== points[j + 1] > pz && px < ((points[j] - points[i]) * (pz - points[i + 1])) / (points[j + 1] - points[i + 1]) + points[i]) inside = !inside;
  }
  return inside;
};
/** Whether the ball, at this place, lies over a thing of the table: one is drawn there before it, and none after it. */
function rollsOver({ flat, r, layer }: Table, x: number, z: number) {
  r.reset();
  flat.render(r, null);
  const [px, pz] = [ORIGIN.x + UNIT * x, ORIGIN.y + UNIT * z];
  let at = r.calls.findLastIndex(({ method, args }) => method === 'circle' && Math.hypot(args[0] - px, args[1] - pz) < 0.2 * UNIT && Math.abs(args[2] - 0.36 * UNIT) < 0.12 * UNIT);
  if (at < 0) throw new Error(`no ball at ${x.toFixed(1)} ${z.toFixed(1)}`);
  // Its shine is a part of it.
  for (let next = r.calls[at + 1]; next?.method === 'circle' && Math.hypot(next.args[0] - px, next.args[1] - pz) < 0.3 * UNIT && next.args[2] < 0.3 * UNIT; next = r.calls[at + 1]) at++;
  return r.calls.slice(...layer).some((call) => covers(call, px, pz)) && !r.calls.slice(at + 1).some((call) => covers(call, px, pz));
}

describe.each(NAMES)('%s', (name) => {
  it('draws in 2D after the ball every thing that lies over it in 3D', () => {
    const table = open(name);
    const places = rolls(table);
    const { round, sim, solid, flat } = table;
    const wrong = new Set<string>();
    let covered = 0;
    for (const ride of [null, ...sim.world.rails.filter(({ part }) => part.def.ride)]) for (const share of ride ? [0, 0.5, 1] : [0]) for (const step of [0, 2]) {
      sim.balls.length = 0;
      round.step = step;
      if (ride) {
        const i = Math.round(share * (ride.pts.length - 1));
        Object.assign(sim.add(), { rail: ride, i, s: ride.s[i], x: ride.pts[i][0], y: ride.pts[i][1], z: ride.pts[i][2] });
      }
      for (const view of [solid, flat]) for (let i = 0; i < 90; i++) view.update(STEP);
      const near = onFloor(drawn(solid), 0.74, 9, 0.4);
      for (const [x, z] of places) {
        const above = near(x, z);
        if (!MIDDLE.every(([dx, dz]) => above.some((t) => overIt(t, x + dx, z + dz)))) continue;
        covered++;
        const ball = sim.add({ x, z });
        if (rollsOver(table, x, z)) wrong.add(`${x.toFixed(1)} ${z.toFixed(1)} ${ride?.part.id ?? 'rest'} ${share}`);
        sim.balls.splice(sim.balls.indexOf(ball), 1);
      }
    }
    expect(covered).toBeGreaterThan(5);
    expect([...wrong]).toEqual([]);
  });

  it('lets nothing that follows a ball come out over what lies on it, in 3D', () => {
    // The same moments twice, on two tables: with a ball that comes under the thing at full speed, and without.
    const [table, empty] = [open(name), open(name)];
    const places = rolls(table);
    const scene = openScene();
    const near = onFloor(drawn(empty.solid, scene), 0.74, 9, 0.4);
    const under = places.filter(([x, z]) => AROUND.every(([dx, dz]) => near(x, z).some((t) => overIt(t, x + dx, z + dz))));
    expect(under.length).toBeGreaterThan(5);
    const wrong = new Set<string>();
    let lights = 0;
    /** The lights of a picture, at the depth where the renderer puts them. */
    const seen = ({ solid }: Table) => {
      scene.reset();
      solid.render(scene, null);
      const { view: v } = scene.camera!.views[0];
      return scene.batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => {
        const m = data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
        const nearer = m[23] > 1.5 ? m[12] : 0;
        return [m[3] + nearer * v[2], m[7] + nearer * v[6], m[11] + nearer * v[10], m[12]].map((k) => +k.toFixed(4));
      })));
    };
    for (const [x, z] of under) {
      table.sim.balls.length = 0;
      const ball = table.sim.add({ x, z: z + 1.6, vz: -24 });
      for (let i = 0; i < 5; i++) {
        for (const { solid } of [table, empty]) solid.before();
        ball.z -= 0.32;
        for (const { solid } of [table, empty]) solid.update(STEP);
      }
      const without = new Set(seen(empty).map(String));
      for (const light of seen(table)) {
        if (without.has(String(light))) continue;
        lights++;
        const [lx, ly, lz] = light;
        if (near(lx, lz).some((t) => overIt(t, lx, lz) && Math.min(t[1], t[4], t[7]) < ly)) wrong.add(`${x.toFixed(1)} ${z.toFixed(1)}: a light at ${light.join(' ')}`);
      }
      // The trail of this one is over before the next.
      table.sim.balls.length = 0;
      for (let i = 0; i < 12; i++) for (const { solid } of [table, empty]) solid.update(STEP);
    }
    expect(lights).toBeGreaterThan(5);
    expect([...wrong]).toEqual([]);
  });

  it('shows a goal on its lamp, wherever the ball is', () => {
    const sparks = (x: number, z: number) => {
      const { round, sim, solid } = open(name);
      sim.balls.length = 0;
      const ball = sim.add({ x, z });
      round.events.push({ type: 'goal', id: round.left[0].id } as never);
      solid.see();
      sim.balls.splice(sim.balls.indexOf(ball), 1);
      const scene = openScene();
      solid.render(scene, null);
      return scene.batches.flatMap(({ shape, data, count, model }) => (model || (shape !== 'box' && shape !== 'bevelBox') ? [] : Array.from({ length: count }, (_, n) => [...data.slice(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS)])));
    };
    const one = sparks(-2, 6);
    expect(one.length).toBeGreaterThan(8);
    expect(sparks(2, 12)).toEqual(one);
  });
});
