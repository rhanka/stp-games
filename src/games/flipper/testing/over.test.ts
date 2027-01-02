/** What hides the ball hides it in both views, and nothing that follows the ball comes out over it. By the bodies in 3D: no list of things to keep up. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { hold } from '../lamps';
import { CLEAR } from '../order3d';
import { BALL, compile, distance } from '../physics';
import { ORIGIN, UNIT } from '../place';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import { flatView, PARTS, solidView } from './parts';
import { drawn, onFloor, openScene, type Triangle } from './space';

const open = (name: TableName) => {
  // Without the ball that waits on the ramp: it would be taken for the ball that is looked for.
  const round = createRound(compile(TABLES[name], 'classic'), 5, true);
  const r = createRecordingRenderer({ width: 360, height: 592 });
  return { round, sim: round.sim, solid: solidView(round), flat: flatView(round), r };
};
type Table = ReturnType<typeof open>;
const NAMES = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);

/** Where a ball rolls, between the arch and the flippers. */
function rolls({ sim }: Table, fine?: Map<string, [number, number]>) {
  const random = createRandom(5);
  const places = new Map<string, [number, number]>();
  for (let i = 0; i < 20_000; i++) {
    if (i % 20 === 0) sim.hold(random() < 0.5 ? -1 : 1, random() < 0.5);
    if (sim.balls.length === 0) sim.add();
    if (i % 40 === 0) sim.launch(0.6 + 0.4 * random());
    sim.step();
    for (const { x, z, rail, hole, floor } of sim.balls) if (!rail && !hole && !floor && z < 17 && x < 4.2) {
      const position: [number, number] = [x, z];
      places.set(`${Math.round(x * 4)} ${Math.round(z * 4)}`, position);
      fine?.set(`${Math.round(x * 8)} ${Math.round(z * 8)}`, position);
    }
  }
  sim.balls.length = 0;
  return [...places.values()];
}

/** Whether a triangle lies over or under a place. */
const within = (t: Triangle, x: number, z: number) => {
  const side = (i: number, j: number) => (t[j] - t[i]) * (z - t[i + 2]) - (t[j + 2] - t[i + 2]) * (x - t[i]);
  const [a, b, c] = [side(0, 3), side(3, 6), side(6, 0)];
  return Math.abs(a + b + c) > 1e-9 && ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0));
};
/** Whether a triangle, all of it higher than a ball on the floor, lies over a place. */
const overIt = (t: Triangle, x: number, z: number) => Math.min(t[1], t[4], t[7]) >= 0.74 && within(t, x, z);
/** The height of a triangle over a place. */
const heightOf = (t: Triangle, x: number, z: number) => {
  const area = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2]);
  const p = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / area;
  const q = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / area;
  return t[1] + p * (t[4] - t[1]) + q * (t[7] - t[1]);
};
const ring = (radius: number) => [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [radius * Math.cos((i * Math.PI) / 4), radius * Math.sin((i * Math.PI) / 4)])];
/** The whole ball, then its middle: the planks of a track leave light between them. */
const [AROUND, MIDDLE] = [ring(0.3), ring(0.08)];

type Call = ReturnType<typeof createRecordingRenderer>['calls'][number];
/** Whether a flat shape covers a place of the screen. */
const covers = ({ method, args }: Call, px: number, pz: number) => {
  if (method === 'circle') {
    const [d, stroke] = [Math.hypot(args[0] - px, args[1] - pz), (args[4] as unknown as { stroke?: number } | undefined)?.stroke];
    return stroke ? Math.abs(d - args[2]) < stroke / 2 : d < args[2];
  }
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
/** As near as this, a figure in profile and a body that turns have not the same edge. */
const EDGE = ring(0.2);
const INNER = [...ring(0.12), ...ring(0.26).slice(1)];
/**
 * What the whole 2D view, as it is played, draws after a ball at this place: which of these spots around its middle it covers. Null when no ball is drawn there.
 * The steel body of the ball has 0.88 of its radius, and a ball that is carried is larger by 1 + 0.06 * y: neither is taken for the other.
 */
function covered({ flat, r }: Table, x: number, z: number, radius: number, spots: readonly (readonly number[])[]) {
  r.reset();
  flat.render(r, null);
  const [px, pz] = [ORIGIN.x + UNIT * x, ORIGIN.y + UNIT * z];
  let at = r.calls.findLastIndex(({ method, args }) => method === 'circle' && Math.hypot(args[0] - px, args[1] - pz) < 0.01 * UNIT && Math.abs(args[2] - radius * 0.88 * UNIT) < 0.001 * UNIT);
  if (at < 0) return null;
  // Its shine is a part of it.
  for (let next = r.calls[at + 1]; next?.method === 'circle' && Math.hypot(next.args[0] - px, next.args[1] - pz) < 0.3 * UNIT && next.args[2] < 0.3 * UNIT; next = r.calls[at + 1]) at++;
  const later = r.calls.slice(at + 1);
  return spots.filter(([dx, dz]) => later.some((call) => covers(call, px + dx * UNIT, pz + dz * UNIT)));
}
/** Whether the 2D view draws something over a ball on the floor at this place. */
function hides(table: Table, x: number, z: number) {
  const over = covered(table, x, z, BALL, EDGE);
  if (!over) throw new Error(`no ball at ${x.toFixed(1)} ${z.toFixed(1)}`);
  return over.length > 0;
}

/** Where 2D shows a thing otherwise than 3D, and why nothing lies over the ball there. */
const OTHERWISE: Partial<Record<TableName, (x: number, z: number, ride: string, share: number) => boolean>> = {
  // The flank of the Nautilus hangs over the arch in 3D. In 2D the ship is drawn whole, beyond the arch: no ball meets it.
  'twenty-thousand-leagues': (x, z) => z < 1 && x > -0.5 && x < 2.2,
  // The ram stands in profile in 2D: at the end of its way its feet are where the ball comes out, not over it.
  odyssey: (x, z, ride, share) => ride === 'ram' && share === 1 && Math.hypot(x + 3.1, z - 12.6) < 0.7,
};

/** The ways that lie over the places of the second test; `other` is all that is no way: palms, caps, the ship. A roof that no ball can be sent under any more is seen here. */
const ROOFS: Partial<Record<TableName, string[]>> = {
  'treasure-island': ['plank', 'wire'], 'twenty-thousand-leagues': ['hatch', 'lock', 'other', 'salon'], 'eighty-days': ['coast', 'quay', 'train'], odyssey: ['plank'], 'arabian-nights': ['carpet', 'terrace', 'tower1'], 'norse-myths': ['bifrost'], 'jungle-book': ['kaaL', 'kaaR'], 'hansel-and-gretel': ['duck'], 'sleeping-beauty': ['tower'], theseus: ['ship'], momotaro: ['road'], 'jack-et-le-haricot': ['stalk'], 'magicien-d-oz': ['road'],
};
const roofsOf = ({ sim }: Table, under: readonly (readonly number[])[]) => [...new Set(under.map(([x, z]) => sim.world.rails.find(({ part, pts }) => pts.some(([px, py, pz]) => py > 0.74 && Math.hypot(px - x, pz - z) < 0.2 + (part.def.wide ?? 0.9) / 2))?.part.id ?? 'other'))].sort();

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
        const i = Math.min(ride.pts.length - 2, Math.round(share * (ride.pts.length - 1)));
        Object.assign(sim.add(), { rail: ride, i, s: ride.s[i], x: ride.pts[i][0], y: ride.pts[i][1], z: ride.pts[i][2] });
      }
      for (const view of [solid, flat]) for (let i = 0; i < 90; i++) view.update(STEP);
      const near = onFloor(drawn(solid), 0.74, 9, 0.4);
      for (const [x, z] of places) {
        const above = near(x, z);
        if (!MIDDLE.every(([dx, dz]) => above.some((t) => overIt(t, x + dx, z + dz)))) continue;
        if (OTHERWISE[name]?.(x, z, ride?.part.id ?? 'rest', share)) continue;
        covered++;
        const ball = sim.add({ x, z });
        if (!hides(table, x, z)) wrong.add(`${x.toFixed(1)} ${z.toFixed(1)} ${ride?.part.id ?? 'rest'} ${share}`);
        sim.balls.splice(sim.balls.indexOf(ball), 1);
      }
    }
    expect(covered).toBeGreaterThan(5);
    expect([...wrong]).toEqual([]);
  });

  it('draws in 2D nothing over a ball on a rail but what lies over it in 3D, at any step of the story', () => {
    const table = open(name);
    const { round, sim, solid, flat } = table;
    const scene = openScene();
    const wrong = new Set<string>();
    const unseen = new Set<string>();
    sim.world.table.story.forEach(({ goals, on = [], off = [] }, step) => {
      for (const id of on) sim.set(id, true);
      for (const id of off) sim.set(id, false);
      round.step = step;
      round.left = goals.map(({ id, by }) => ({ id, by, count: 1 })) as never;
      sim.balls.length = 0;
      for (const view of [solid, flat]) for (let i = 0; i < 90; i++) view.update(STEP);
      for (const rail of sim.world.rails) for (let i = 0; i < rail.pts.length; i += 3) {
        const [x, y, z] = rail.pts[i];
        sim.balls.length = 0;
        sim.add({ rail, i: Math.min(i, rail.pts.length - 2), s: rail.s[i], x, y, z, v: 6, wait: rail.ride * (rail.s[i] / rail.len) });
        const over = covered(table, x, z, BALL * (1 + 0.06 * y), INNER);
        if (!over) unseen.add(rail.part.id);
        if (!over || over.length < INNER.length / 4) continue;
        const near = onFloor(drawn(solid, scene), y + BALL, 20, 0.45)(x, z);
        const bare = over.filter(([dx, dz]) => !near.some((t) => within(t, x + dx, z + dz) && heightOf(t, x + dx, z + dz) > y + 2 * BALL - 0.1));
        if (bare.length >= INNER.length / 4) wrong.add(`${rail.part.id} at ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}, step ${step}`);
      }
    });
    expect([...unseen]).toEqual(name === 'twenty-thousand-leagues' ? ['salon'] : []); // in the ship
    expect([...wrong]).toEqual([]);
  });

  it('lets nothing that follows a ball come out over what lies on it, in 3D', () => {
    // The same moments twice, on two tables: with a ball that comes under the thing at full speed, and without.
    const [table, empty] = [open(name), open(name)];
    const fine = new Map<string, [number, number]>();
    const places = rolls(table, fine);
    const scene = openScene();
    const near = onFloor(drawn(empty.solid, scene), 0.74, 9, 0.4);
    // Most of the ball: treads leave light between them. Each light is then held against what lies over its own place.
    const beneath = ([x, z]: readonly [number, number]) => AROUND.filter(([dx, dz]) =>
      near(x, z).some((t) => overIt(t, x + dx, z + dz))).length > AROUND.length / 2;
    const rolled = (x: number, z: number) => places.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.2);
    const directions = ring(0.32).slice(1);
    const under = places.filter(beneath).flatMap(([x, z]) => {
      const side = directions.find(([dx, dz]) => [1, 2, 3, 4, 5].every((i) => rolled(x + i * dx, z + i * dz)));
      return side ? [[x, z, ...side]] : [];
    });

    if (under.length <= 5) {
      // A narrow roof can fall between recorded samples. Test additional
      // approaches on the same floor, keeping the simulation at 20,000 updates.
      const { sim } = table;
      const obstacles = sim.world.solids.filter((solid) => solid.floor === 0 && BALL >= solid.lets && (!solid.part || sim.on[solid.part.index]));
      const clear = (x: number, z: number, margin: number) => obstacles.every((solid) => distance(solid, x, z) >= BALL + margin);
      const spacing = 0.125;
      const cell = (x: number, z: number) => Math.round(x / spacing) + ',' + Math.round(z / spacing);
      const seen = new Set(under.map(([x, z]) => cell(x, z)));
      const steps = Array.from({ length: 17 }, (_, i) => i * 5 / 16);
      const details = [...fine.values()];
      const observed = (x: number, z: number) => details.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.2);
      const offsets = ring(spacing);
      for (const [x, z] of details) {
        for (const [ox, oz] of clear(x, z, spacing) ? offsets : [[0, 0]]) {
          const point = [x + ox, z + oz] as const;
          const key = cell(...point);
          if (seen.has(key) || !beneath(point)) continue;
          const side = directions.find(([dx, dz]) => [1, 2, 3, 4, 5].every((i) =>
            observed(point[0] + dx * i, point[1] + dz * i)))
            ?? directions.find(([dx, dz]) => steps.every((i) =>
              clear(point[0] + dx * i, point[1] + dz * i, 0.05)));
          if (!side) continue;
          seen.add(key);
          under.push([...point, ...side]);
        }
      }
    }
    expect(under.length).toBeGreaterThan(5);
    expect(roofsOf(table, under)).toEqual(ROOFS[name]);
    const wrong = new Set<string>();
    let lights = 0;
    /** The lights of a picture, at the depth where the renderer puts them. */
    const seen = ({ solid }: Table) => {
      scene.reset();
      solid.render(scene, null);
      hold(scene);
      const { view: v, projection: p } = scene.camera!.views[0];
      return scene.batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => {
        const m = data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
        const [x, y, z] = [m[3], m[7], m[11]];
        // As DISC_VERTEX does: a light turned to the eye comes nearer along the ray of the eye, by its size and no more than CLEAR, less its phase.
        const ray = [0, 1, 2].map((i) => p[11] * (v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]) + (i === 2 ? p[15] : 0));
        const nearer = m[23] > 1.5 ? (Math.min(m[12], CLEAR) - m[21]) / Math.hypot(...ray) : 0;
        const [mx, my, mz] = [0, 4, 8].map((k) => nearer * (v[k] * ray[0] + v[k + 1] * ray[1] + v[k + 2] * ray[2]));
        return { at: [x + mx, y + my, z + mz, m[12]].map((k) => +k.toFixed(4)), from: [x, y, z, m[12]].map((k) => k.toFixed(4)).join() };
      })));
    };
    for (const [x, z, dx, dz] of under) {
      table.sim.balls.length = 0;
      const ball = table.sim.add({ x: x + 5 * dx, z: z + 5 * dz, vx: -75 * dx, vz: -75 * dz });
      for (let i = 0; i < 5; i++) {
        for (const { solid } of [table, empty]) solid.before();
        ball.x -= dx;
        ball.z -= dz;
        for (const { solid } of [table, empty]) solid.update(STEP);
      }
      // A lamp that the ball only holds back is there without it too.
      const without = new Set(seen(empty).map(({ from }) => from));
      for (const { at: light, from } of seen(table)) {
        if (without.has(from)) continue;
        const [lx, ly, lz] = light;
        if (near(lx, lz).some((t) => overIt(t, lx, lz))) lights++;
        if (near(lx, lz).some((t) => overIt(t, lx, lz) && heightOf(t, lx, lz) < ly)) wrong.add(`${x.toFixed(1)} ${z.toFixed(1)}: a light at ${light.join(' ')}`);
      }
      // The trail of this one is over before the next.
      table.sim.balls.length = 0;
      for (let i = 0; i < 12; i++) for (const { solid } of [table, empty]) solid.update(STEP);
    }
    expect(lights).toBeGreaterThan(5);
    expect([...wrong]).toEqual([]);
  });

  it('lets no lamp shine over a ball that is before it, at any step of the story, in 3D', () => {
    const { round, sim, solid } = open(name);
    const scene = openScene();
    /** The lights of a picture that are turned to the eye: place, size, and how far they come. */
    const lights = () => {
      scene.reset();
      solid.render(scene, null);
      hold(scene);
      return scene.batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => data.slice(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS))))
        .filter((m) => m[23] === 2).map((m) => ({ at: [m[3], m[7], m[11]], size: m[12], comes: Math.min(m[12], CLEAR) - m[21] }));
    };
    const wrong = new Set<string>();
    sim.world.table.story.forEach(({ goals, on = [], off = [] }, step) => {
      for (const id of on) sim.set(id, true);
      for (const id of off) sim.set(id, false);
      round.step = step;
      round.left = goals.map(({ id, by }) => ({ id, by, count: 1 })) as never;
      sim.balls.length = 0;
      for (let i = 0; i < 90; i++) solid.update(STEP);
      const { view: v } = (lights(), scene.camera!.views[0]);
      const onEye = (row: number, way: readonly number[]) => v[row] * way[0] + v[4 + row] * way[1] + v[8 + row] * way[2];
      for (const { at: [lx, ly, lz] } of lights()) {
        if (ly > 1.2 || lz < 0.5 || lz > 18 || Math.abs(lx) > 5) continue;
        for (const [dx, dz] of [[0, 0.1], [0, 0.35], [0, 0.6], [0.3, 0.2], [-0.3, 0.2], [0, 1]]) {
          sim.balls.length = 0;
          const ball = [lx + dx, BALL, lz + dz];
          sim.add({ x: ball[0], z: ball[2] });
          for (const { at, size, comes } of lights()) {
            const way = at.map((k, i) => k - ball[i]);
            const before = onEye(2, way);
            if (before > 0 || Math.hypot(onEye(0, way), onEye(1, way)) >= size / 2 + BALL) continue;
            // It comes, but never before the middle of the ball.
            if (comes < -1e-5 || before + comes > 1e-5) wrong.add(`step ${step}: ${at.map((k) => k.toFixed(2)).join(' ')}, a ball at ${ball.map((k) => k.toFixed(2)).join(' ')}`);
          }
        }
      }
    });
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
