/** Under the ramps of every table, drawn or not: what stops the ball is what is seen, in both views, and nothing holds it there. */
import { describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { BALLS, RINGS } from '../kit';
import { compile, createSim, distance, GATE, type Rail, type World } from '../physics';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES } from '../tables';
import { ORIGIN, UNIT } from '../place';
import { statesOf } from './check';
import { flatView, solidView } from './parts';
import { apart, drawn, DRAWN, onFloor, openScene } from './space';

/** The lower side of the boards of a ramp, under its line. */
const UNDER = 0.085;
/** Half of the widest boards: `boards` looks no further than 2.2 from their middle, and its numbers are only right up to 1.3. */
const WIDEST = 0.9;
const rampsOf = ({ rails }: World) => rails.filter(({ sides }) => sides.length);
const largest = ({ byId }: World) => Math.max(0.36, ...Object.values(byId).map(({ def }) => def.size ?? 0));

/** The ways across a ramp, one for each point of its line: middle, across, height, half of its boards, that are as wide as the mouth at its foot. */
const waysOf = ({ pts, s, part: { def: { mouth, wide } } }: Rail) => pts.slice(1, -1).map(([x, y, z], i) => {
  const [dx, dz] = [pts[i + 2][0] - pts[i][0], pts[i + 2][2] - pts[i][2]];
  const long = Math.hypot(dx, dz);
  const [foot, half] = [Math.hypot(mouth![0][0] - mouth![1][0], mouth![0][1] - mouth![1][1]) / 2, wide! / 2 + 0.01];
  if (Math.max(foot, half) > WIDEST) throw new Error('boards too wide for the quick distance');
  return { x, y, z, nx: dz / long, nz: -dx / long, half: foot + (half - foot) * Math.min(1, s[i + 1] / 1.2) };
});
/** From the middle of a ball on the floor to the nearest board, 9 when it is far. */
const boards = (rail: Rail, ways = waysOf(rail)) => {
  return (px: number, pz: number, r: number) => {
    let least = 9;
    for (const { x, y, z, nx, nz, half } of ways) {
      const [dx, dz, up] = [x - px, z - pz, y - UNDER - r];
      if (dx * dx + dz * dz > 5) continue;
      for (let i = -7; i <= 7; i++) {
        const [ax, az] = [dx + (nx * half * i) / 7, dz + (nz * half * i) / 7];
        const flat = ax * ax + az * az;
        least = Math.min(least, flat < 0.0144 && up < 0 ? 0 : Math.sqrt(flat + up * up));
      }
    }
    return least;
  };
};
/** The ways up to the top. The rest comes down, to the floor on some tables, and has no walls. */
const climbOf = (rail: Rail) => {
  const ways = waysOf(rail);
  const top = ways.findIndex(({ y }, i) => i > 0 && y < ways[i - 1].y - 1e-6);
  return top < 0 ? ways : ways.slice(0, top);
};
/** Places of a chain, every 0.1. */
const along = (chain: readonly (readonly [number, number])[]) => chain.slice(1).flatMap(([bx, bz], i) => {
  const [ax, az] = chain[i];
  const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
  return Array.from({ length: count }, (_, k) => [ax + ((bx - ax) * k) / count, az + ((bz - az) * k) / count] as const);
});

describe.each(TABLE_NAMES)('%s', (name) => {
  const world = compile(TABLES[name], 'classic');
  const ramps = rampsOf(world);

  it('has walls under its ramp only where the largest ball has no room', () => {
    const r = largest(world);
    for (const rail of ramps) {
      const room = boards(rail);
      const wrong: string[] = [];
      for (const { x, z, nx, nz } of waysOf(rail).slice(0, 2 * rail.sides[0].length + 6)) for (const side of [-1, 1]) {
        // A ball pushed across the ramp, up to the wall that stops it.
        for (let out = 1.6; out > 0; out -= 0.02) {
          const [px, pz] = [x + nx * side * out, z + nz * side * out];
          const at = world.solids.find((s) => !s.part && s.k !== GATE && s.floor === 0 && rail.sides.slice(0, 2).some((chain) => chain.some(([ax, az], i) => ax === s.ax && az === s.az && chain[i + 1]?.[0] === s.bx)) && distance(s, px, pz) < r);
          if (!at) continue;
          // With room up to the middle of the ramp, the wall stands in a free way.
          if (Array.from({ length: 1 + Math.ceil(out * 20) }, (_, i) => Math.max(0, out - i * 0.05)).every((o) => room(x + nx * side * o, z + nz * side * o, r) > r + 0.08)) wrong.push(`${px.toFixed(1)} ${pz.toFixed(1)}`);
          break;
        }
      }
      expect(wrong).toEqual([]);
    }
  });

  it('ends its ramp, and puts its rocks under it, only where the largest ball has no room further down', () => {
    const r = largest(world);
    for (const rail of ramps) {
      const room = boards(rail);
      const ways = waysOf(rail);
      // The end: a ball that rolls down against it, then 0.3 further. A point in its middle only turns the ball away.
      const { x, z, nx, nz, half } = ways[2 * rail.sides[0].length - 3];
      const up = r - 0.3;
      for (const across of [-half, -half / 2, 0, half / 2, half]) expect(room(x - nz * up + nx * across, z + nx * up + nz * across, r), 'at the end').toBeLessThanOrEqual(r + 0.08);
      // The walls of the table under the boards that climb: a little more room than at the end, for the slope that they need. The boards that come down have no walls of their
      // own, and may pass over those between two lanes, which are drawn from the floor.
      const climb = climbOf(rail);
      for (const side of rail.sides.slice(0, 2)) expect(2 * side.length - 2, 'walls under the boards that climb only').toBeLessThanOrEqual(climb.length);
      const wrong = (TABLES[name].walls ?? []).filter(({ floor }) => !floor).flatMap(({ p }) => along(p)).filter(([px, pz]) => room(px, pz, r) > r + 0.16 && climb.some((way) => {
        const [across, down] = [(px - way.x) * way.nx + (pz - way.z) * way.nz, (px - way.x) * way.nz - (pz - way.z) * way.nx];
        return Math.abs(down) < 0.12 && Math.abs(across) < way.half;
      }));
      expect(wrong.map(([px, pz]) => `${px.toFixed(1)} ${pz.toFixed(1)}`), 'rocks').toEqual([]);
    }
  });

  it.each(DRAWN)('shows a wall wherever one stops the ball under its ramp: %s', (level) => {
    if (!ramps.length) return;
    const near = onFloor(drawn(solidView(createRound(world, 1)), openScene(level)), 0, 0.8, 0.4);
    for (const rail of ramps) {
      const chains = [...rail.sides, ...(TABLES[name].walls ?? []).filter(({ id, floor }) => !id && !floor).map(({ p }) => p)];
      const missing: string[] = [];
      // At a third of the height of the ball; the first boards lie lower than that, with their rail.
      for (const chain of chains) for (const [x, z] of along(chain)) if (Math.min(...near(x, z).map((t) => apart(t, x, 0.24, z)), 9) > 0.2) missing.push(`${x.toFixed(1)} ${z.toFixed(1)}`);
      expect(missing).toEqual([]);
    }
  });

  it('fills the ramp of the flat view where no ball goes, and leaves it clear where one does', () => {
    const r = createRecordingRenderer({ width: 360, height: 592 });
    flatView(createRound(world, 1)).render(r, null);
    /** The pieces of ribbon: shapes of four corners that let something through. */
    const pieces = r.calls.flatMap(({ method, args }) => (method === 'poly' && args[0].length === 8 && (args[1][3] ?? 1) < 1 ? [args] : [])) as [readonly number[], readonly number[]][];
    const hides = (x: number, z: number) => {
      const [px, pz] = [ORIGIN.x + UNIT * x, ORIGIN.y + UNIT * z];
      let clear = 1;
      for (const [points, color] of pieces) {
        let inside = false;
        for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
          if (points[i + 1] > pz !== points[j + 1] > pz && px < ((points[j] - points[i]) * (pz - points[i + 1])) / (points[j + 1] - points[i + 1]) + points[i]) inside = !inside;
        }
        if (inside) clear = Math.min(clear, 1 - color[3]); // two pieces share an edge
      }
      return 1 - clear;
    };
    for (const rail of ramps) {
      const { pts, sides } = rail;
      const last = 2 * sides[0].length - 2;
      for (let i = 1; i < pts.length && pts[i][1] < 1.4; i++) {
        if (i === last) continue; // the edge itself
        const hidden = hides(pts[i][0], pts[i][2]);
        if (i < last) expect(hidden, `${i} of ${last}`).toBeGreaterThan(0.8);
        else if (i % 2) expect(hidden, `${i} of ${last}`).toBeCloseTo(0.5, 5); // the others are on the seam of two pieces
      }
    }
  });

  it.each(DRAWN)('shows where a ball is under its ramp with two thin rings, never with a second ball: %s', (level) => {
    for (const rail of ramps) {
      const round = createRound(world, 1);
      const view = solidView(round);
      const scene = openScene(level);
      /** Where the shapes of this kind are, with their colour and strength. */
      const shown = (put: () => void, of: typeof BALLS | typeof RINGS) => {
        round.sim.balls.length = 0;
        put();
        view.before();
        scene.reset();
        view.render(scene, null);
        return scene.batches.flatMap(({ mesh, data, count }) => (of.some((one) => one === mesh)
          ? Array.from({ length: count }, (_, i) => data.slice(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)) : []));
      };
      const { x, z } = climbOf(rail).find(({ y }) => y > 0.95)!;
      const puts = {
        under: () => void round.sim.add({ x, z }),
        on: () => void Object.assign(round.sim.add({ x, z }), { rail, i: 20, s: rail.s[20], y: rail.pts[20][1], x: rail.pts[20][0], z: rail.pts[20][2] }),
        near: () => void round.sim.add({ x: 0, z: 17.5 }),
      };
      for (const [where, put] of Object.entries(puts)) {
        expect(shown(put, BALLS), where).toHaveLength(1);
        const rings = shown(put, RINGS);
        expect(rings, where).toHaveLength(where === 'near' ? 0 : 2); // nothing hides it near the flippers
        for (const one of rings) expect(one[19]).toBeGreaterThan(0.9);
        if (!rings.length) continue;
        // A light one and a dark one: on snow as on night, one of the two shows.
        const [light, dark] = rings.map((one) => [...one.slice(16, 20)]);
        expect(Math.min(...light.slice(0, 3))).toBeGreaterThan(0.9);
        expect(Math.max(...dark.slice(0, 3))).toBeLessThan(0.2);
        // Around the ball on the screen, as the camera sees it.
        const { view: eye, projection } = scene.camera!.views[0];
        const seen = (m: Float32Array) => {
          const at = [m[3], m[7], m[11], 1];
          const e = [0, 1, 2, 3].map((row) => at.reduce((sum, n, k) => sum + eye[k * 4 + row] * n, 0));
          const c = [0, 1, 2, 3].map((row) => e.reduce((sum, n, k) => sum + projection[k * 4 + row] * n, 0));
          return [(c[0] / c[3]) * 180, (c[1] / c[3]) * 296, c[3]]; // the last one: its distance, as the projection divides by it
        };
        const [ball] = shown(put, BALLS);
        const [bx, by] = seen(ball);
        for (const one of rings) {
          const [rx, ry] = seen(one);
          expect(Math.hypot(rx - bx, ry - by), `${where}: px between the ball and its rings`).toBeLessThan(1);
          // Its inner edge, brought back to the distance of the ball, is outside the ball.
          const width = (m: Float32Array) => Math.hypot(m[0], m[4], m[8]) / seen(m)[2];
          expect(width(ball)).toBeGreaterThan(0);
          expect(0.86 * width(one), `${where}: a ring covers the edge of the ball`).toBeGreaterThanOrEqual(width(ball));
        }
      }
    }
  });

  it('gives back every ball that goes under its ramp, and lets none through the boards', () => {
    const states = statesOf(world);
    const [kept, through] = [new Set<string>(), new Set<string>()];
    let sent = 0;
    let under = 0;
    for (const rail of ramps) {
      const [room, climbing] = [boards(rail), boards(rail, climbOf(rail))];
      // Every place, at every step of the story as it is, and with each size at the first one: balls put down, slow, quick, and the fastest shot.
      const tries = [...new Set([0.36, largest(world)])].map((size) => ({ state: states[0], size }));
      tries.push(...states.slice(1).map((state) => ({ state, size: 0 })));
      for (const { state, size: asked } of tries) for (const { x, y, z, nx, nz } of waysOf(rail)) {
        if (y > 1.6 || z < 1) continue;
        for (const side of [-1, 1]) for (const [out, speed] of [[1.4, 5], [1.4, 14], [1.4, 40], [0.2, 0]]) {
          const [px, pz] = [x + nx * side * out, z + nz * side * out];
          const sim = createSim(world, sent + 1);
          state.prepare(sim);
          const size = asked || sim.size;
          sim.size = size;
          if (px < -4.6 || px > 3.8 || (pz < 5 && Math.hypot(px, pz - 5) > 5 - size) || room(px, pz, size) < size || world.solids.some((s) => s.floor === 0 && (!s.part || sim.on[s.part.index]) && distance(s, px, pz) < size)) continue;
          const b = sim.add({ x: px, z: pz, vx: -nx * side * speed, vz: -nz * side * speed });
          sent++;
          let low = false;
          for (let t = 0; t < 3600 && b.live && (b.z < 16.6 || b.rail || b.hole) && !sim.stuck; t++) {
            sim.step();
            if (b.rail || b.hole) continue;
            const gap = Math.hypot(b.x - x, b.z - z) < 3 ? room(b.x, b.z, size) : 9;
            if (gap < 0.9) low = true;
            // The mouth is where a ball does touch the boards: it goes up on them.
            if (gap < size - 0.08 && climbing(b.x, b.z, size) < size - 0.08 && b.z < rail.sides[0][1][1] - 1.5) through.add(`${b.x.toFixed(1)} ${b.z.toFixed(1)}`);
          }
          if (low) under++;
          if (sim.stuck || (b.live && b.z < 16.6)) kept.add(`${b.x.toFixed(1)} ${b.z.toFixed(1)}`);
        }
      }
    }
    if (ramps.length) expect(under).toBeGreaterThan(20);
    expect([...kept], 'kept').toEqual([]);
    expect([...through], 'through the boards').toEqual([]);
  });
});
