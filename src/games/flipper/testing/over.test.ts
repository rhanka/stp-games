/** What hides the ball hides it in both views, and nothing that follows the ball comes out over it. By the bodies in 3D: no list of things to keep up. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { compile } from '../physics';
import { ORIGIN, UNIT } from '../place';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import { flatView, PARTS, solidView } from './parts';
import { drawn, onFloor, openScene, type Triangle } from './space';

const open = (name: TableName) => {
  const round = createRound(compile(TABLES[name], 'classic'), 5);
  const r = createRecordingRenderer({ width: 360, height: 592 });
  return { round, sim: round.sim, solid: solidView(round), flat: flatView(round), r };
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
/** As near as this, a figure in profile and a body that turns have not the same edge. */
const EDGE = ring(0.2);
/** Whether the whole 2D view, as it is played, draws something over a ball at this place. */
function hides({ flat, r }: Table, x: number, z: number) {
  r.reset();
  flat.render(r, null);
  const [px, pz] = [ORIGIN.x + UNIT * x, ORIGIN.y + UNIT * z];
  let at = r.calls.findLastIndex(({ method, args }) => method === 'circle' && Math.hypot(args[0] - px, args[1] - pz) < 0.2 * UNIT && Math.abs(args[2] - 0.36 * UNIT) < 0.12 * UNIT);
  if (at < 0) throw new Error(`no ball at ${x.toFixed(1)} ${z.toFixed(1)}`);
  // Its shine is a part of it.
  for (let next = r.calls[at + 1]; next?.method === 'circle' && Math.hypot(next.args[0] - px, next.args[1] - pz) < 0.3 * UNIT && next.args[2] < 0.3 * UNIT; next = r.calls[at + 1]) at++;
  return r.calls.slice(at + 1).some((call) => EDGE.some(([dx, dz]) => covers(call, px + dx * UNIT, pz + dz * UNIT)));
}

/** Where 2D shows a thing otherwise than 3D, and why nothing lies over the ball there. */
const OTHERWISE: Partial<Record<TableName, (x: number, z: number, ride: string, share: number) => boolean>> = {
  // The flank of the Nautilus hangs over the arch in 3D. In 2D the ship is drawn whole, beyond the arch: no ball meets it.
  'twenty-thousand-leagues': (x, z) => z < 1 && x > -0.5 && x < 2.2,
  // The wagon tips at the end of its way and leans over the floor. Seen from above, only its box opens.
  'eighty-days': (x, z, ride, share) => ride === 'train' && share === 1 && Math.hypot(x - 3.8, z - 9.3) < 0.3,
  // The ram stands in profile in 2D: at the end of its way its feet are where the ball comes out, not over it.
  odyssey: (x, z, ride, share) => ride === 'ram' && share === 1 && Math.hypot(x + 3.1, z - 12.6) < 0.3,
};

/** The ways that lie over the places of the second test; `other` is all that is no way: palms, caps, the ship. A roof that no ball can be sent under any more is seen here. */
const ROOFS: Partial<Record<TableName, string[]>> = {
  'treasure-island': ['plank'], 'twenty-thousand-leagues': ['hatch', 'lock', 'other', 'salon'], 'eighty-days': ['quay', 'train'], odyssey: ['plank'], 'norse-myths': ['bifrost'],
};
const roofsOf = ({ sim }: Table, under: readonly (readonly number[])[]) => [...new Set(under.map(([x, z]) => sim.world.rails.find(({ part, pts }) => pts.some(([px, py, pz]) => py > 0.74 && Math.hypot(px - x, pz - z) < 0.2 + (part.def.wide ?? 0.9) / 2))?.part.id ?? 'other'))].sort();

/** What goes over places where balls roll, and lies over none of them at rest. The other rides stay beyond the arch or over what stops a ball, and so does what a door opens. */
const PASSES: Partial<Record<TableName, string[]>> = { 'eighty-days': ['train'], odyssey: ['ram'] };
/** The things that move: each ride at four places of its way, each door open. The rock of the Odyssey rolls up when its door opens. */
function moves({ sim }: Table): { id: string; moments: ((table: Table) => void)[] }[] {
  const { rails, parts } = sim.world;
  return [
    ...rails.filter(({ part }) => part.def.ride).map(({ part: { id }, pts, s }) => ({
      id,
      moments: [0.25, 0.5, 0.75, 1].map((share) => (table: Table) => {
        const i = Math.round(share * (pts.length - 1));
        const rail = table.sim.world.rails.find(({ part }) => part.id === id)!;
        Object.assign(table.sim.add(), { rail, i, s: s[i], x: pts[i][0], y: pts[i][1], z: pts[i][2] });
      }),
    })),
    ...parts.filter(({ def }) => def.kind === 'door').map(({ id }) => ({ id, moments: [(table: Table) => table.sim.set(id, false)] })),
  ];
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

  /** The places that a thing covers, and the lights that a ball brings there. `moment`: what has moved; only the places and the lights that it covers then, and that nothing covers at rest, are counted. */
  const lightsUnder = (places: readonly [number, number][], moment?: (table: Table) => void) => {
    // The same moments twice, on two tables: with a ball that comes under the thing at full speed, and without.
    const [table, empty] = [open(name), open(name)];
    const scene = openScene();
    const covered = (near: ReturnType<typeof onFloor>) => ([x, z]: readonly [number, number]) => AROUND.filter(([dx, dz]) => near(x, z).some((t) => overIt(t, x + dx, z + dz))).length > AROUND.length / 2;
    // A third table, where nothing has happened, at the same time of the clock: a parrot or a screw turns there too.
    const rest = moment && open(name);
    if (moment) for (const one of [table, empty, rest!]) {
      one.sim.balls.length = 0;
      if (one !== rest) moment(one);
      for (let i = 0; i < 180; i++) one.solid.update(STEP);
    }
    const nearRest = rest && onFloor(drawn(rest.solid, scene), 0.74, 9, 0.4);
    const others = moment ? table.sim.balls.length : 0;
    const near = onFloor(drawn(empty.solid, scene), 0.74, 9, 0.4);
    // Most of the ball: treads leave light between them. Each light is then held against what lies over its own place.
    // It comes from a side where balls roll, not through a bumper.
    const rolled = (x: number, z: number) => places.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.2);
    const under = places.filter((place) => covered(near)(place) && !(nearRest && covered(nearRest)(place))).flatMap(([x, z]) => {
      const side = ring(0.32).slice(1).find(([dx, dz]) => [1, 2, 3, 4, 5].every((i) => rolled(x + dx * i, z + dz * i)));
      return side ? [[x, z, ...side]] : [];
    });
    const wrong = new Set<string>();
    let lights = 0;
    /** The lights of a picture, at the depth where the renderer puts them. */
    const seen = ({ solid }: Table) => {
      scene.reset();
      solid.render(scene, null);
      const { view: v, projection: p } = scene.camera!.views[0];
      return scene.batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => {
        const m = data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
        const [x, y, z] = [m[3], m[7], m[11]];
        // As DISC_VERTEX does: a light turned to the eye comes nearer along the ray of the eye, by its size.
        const ray = [0, 1, 2].map((i) => p[11] * (v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]) + (i === 2 ? p[15] : 0));
        const nearer = m[23] > 1.5 ? m[12] / Math.hypot(...ray) : 0;
        const [mx, my, mz] = [0, 4, 8].map((k) => nearer * (v[k] * ray[0] + v[k + 1] * ray[1] + v[k + 2] * ray[2]));
        return [x + mx, y + my, z + mz, m[12]].map((k) => +k.toFixed(4));
      })));
    };
    for (const [x, z, dx, dz] of under) {
      table.sim.balls.length = others;
      const ball = table.sim.add({ x: x + 5 * dx, z: z + 5 * dz, vx: -75 * dx, vz: -75 * dz });
      for (let i = 0; i < 5; i++) {
        for (const { solid } of [table, empty]) solid.before();
        ball.x -= dx;
        ball.z -= dz;
        for (const { solid } of [table, empty]) solid.update(STEP);
      }
      const without = new Set(seen(empty).map(String));
      for (const light of seen(table)) {
        if (without.has(String(light))) continue;
        const [lx, ly, lz] = light;
        if (near(lx, lz).some((t) => overIt(t, lx, lz)) && !nearRest?.(lx, lz).some((t) => overIt(t, lx, lz))) lights++;
        if (near(lx, lz).some((t) => overIt(t, lx, lz) && heightOf(t, lx, lz) < ly)) wrong.add(`${x.toFixed(1)} ${z.toFixed(1)}: a light at ${light.join(' ')}`);
      }
      // The trail of this one is over before the next.
      table.sim.balls.length = others;
      for (let i = 0; i < 12; i++) for (const { solid } of [table, empty]) solid.update(STEP);
    }
    return { table, under, lights, wrong: [...wrong] };
  };

  it('lets nothing that follows a ball come out over what lies on it, in 3D', () => {
    const { table, under, lights, wrong } = lightsUnder(rolls(open(name)));
    expect(under.length).toBeGreaterThan(5);
    expect(roofsOf(table, under)).toEqual(ROOFS[name]);
    expect(lights).toBeGreaterThan(5);
    expect(wrong).toEqual([]);
  });

  it('nor over a ram or a train that goes by, and no other thing that moves covers a ball', () => {
    const table = open(name);
    const places = rolls(table);
    const seen = moves(table).map(({ id, moments }) => ({ id, all: moments.map((moment) => lightsUnder(places, moment)) }));
    expect(seen.flatMap(({ id, all }) => all.flatMap(({ wrong }) => wrong.map((what) => `${id}: ${what}`)))).toEqual([]);
    // A thing that begins, or ceases, to go over the balls is seen here.
    expect(seen.filter(({ all }) => all.some(({ under }) => under.length > 0)).map(({ id }) => id)).toEqual(PASSES[name] ?? []);
    for (const { id, all } of seen) if (PASSES[name]?.includes(id)) expect(all.reduce((sum, { lights }) => sum + lights, 0)).toBeGreaterThan(5);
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
