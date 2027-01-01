/** What is behind stays behind, on every table: the shadow of the ball, the lights, and the depth of the still picture. By the bodies that are drawn, and by the shaders that are sent. */
import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { BACK, LAY_FRAGMENT, LAY_VERTEX } from '../../../gl3d/fluid';
import { QUALITIES } from '../../../gl3d/quality';
import { eyeOf } from '../../../gl3d/renderer';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { BACKDROP_FRAGMENT, BACKDROP_VERTEX, DISC_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment, PLAIN_FRAGMENT, PLAIN_VERTEX } from '../../../gl3d/shaders';
import { withoutNotes } from '../../../shell/build/shaders';
import { LIP } from '../kit';
import { CLEAR, ordered } from '../order3d';
import { type Ball, compile, type Rail } from '../physics';
import { createRound } from '../rules';
import { mirrored } from '../steel3d';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import { PARTS, solidView } from './parts';
import { apart, DRAWN, drawn, openScene, steelAt, type Triangle } from './space';

const NAMES = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);
type Point = readonly number[];

/** Where a line between two places meets a triangle, as a share of it; Infinity when it does not. */
function where(t: Triangle, from: Point, to: Point): number {
  const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const u = [t[3] - t[0], t[4] - t[1], t[5] - t[2]];
  const v = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
  const cross = (a: Point, b: Point) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const p = cross(way, v);
  const size = dot(u, p);
  if (Math.abs(size) < 1e-12) return Infinity;
  const s = [from[0] - t[0], from[1] - t[1], from[2] - t[2]];
  const a = dot(s, p) / size;
  if (a < 0 || a > 1) return Infinity;
  const q = cross(s, u);
  const b = dot(way, q) / size;
  const k = dot(v, q) / size;
  return b >= 0 && a + b <= 1 && k > 0 && k < 1 ? k : Infinity;
}
const between = (t: Triangle, from: Point, to: Point) => where(t, from, to) < 1;
/** Those near a line, so that the rest is quick. */
const along = (all: readonly Triangle[], from: Point, to: Point, wide: number) => all.filter((t) => [0, 1, 2].every((i) =>
  Math.min(t[i], t[i + 3], t[i + 6]) <= Math.max(from[i], to[i]) + wide && Math.max(t[i], t[i + 3], t[i + 6]) >= Math.min(from[i], to[i]) - wide));

const start = (name: TableName) => {
  const round = createRound(compile(TABLES[name], 'classic'), 5);
  const { sim } = round;
  const view = solidView(round);
  const scene = openScene();
  /** A ball on a rail, between two of its points as in the round. */
  const stand = (rail: Rail, s: number): Partial<Ball> => {
    const i = Math.max(0, Math.min(rail.pts.length - 2, rail.s.findLastIndex((far) => far <= s)));
    const t = (s - rail.s[i]) / (rail.s[i + 1] - rail.s[i]);
    const [x, y, z] = rail.pts[i].map((k, axis) => k + t * (rail.pts[i + 1][axis] - k));
    return { rail, i, s, x, y, z };
  };
  /** One moment: a step of the story, and a ball on a rail or none. `s`: exactly there, and not at the nearest point. */
  const at = (step: number, rail?: Rail, share = 0, s?: number) => {
    sim.balls.length = 0;
    round.step = step;
    if (rail) {
      const i = Math.round(share * (rail.pts.length - 1));
      const [x, y, z] = rail.pts[i];
      Object.assign(sim.add(), { rail, i, s: rail.s[i], x, y, z, wait: share * rail.ride }, s === undefined ? {} : stand(rail, s));
    }
    for (let i = 0; i < 90; i++) view.update(STEP);
    return drawn(view, scene);
  };
  const look = () => {
    scene.reset();
    view.render(scene, null);
  };
  /** A ball anywhere, then one at a place of a rail, between its points as in the round. */
  const free = (more: Partial<Ball>) => {
    sim.balls.length = 0;
    sim.add(more);
    look();
  };
  const put = (rail: Rail, s: number) => free(stand(rail, s));
  /** The discs of the last picture: shadows, then lights. */
  const discs = () => scene.batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => {
    const m = data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
    return { place: [m[3], m[7], m[11]], size: m[12], kind: m[23] };
  })));
  return { sim, scene, view, at, free, look, put, discs };
};
/** Where a rail that comes down passes this height for the last time. */
const downTo = ({ pts, s }: Rail, high: number) => {
  const i = pts.findLastIndex(([, y]) => y > high);
  return s[i] + ((s[i + 1] - s[i]) * (pts[i][1] - high)) / (pts[i][1] - pts[i + 1][1]);
};

/** Places of the face of a light, from its middle: near its edge there is nothing left of it. */
const FACE = [-0.6, 0, 0.6];
/** How far a shader puts a light in front of its source: read in the shader itself. */
const nearer = (shader: string) => {
  const [, how] = shader.match(/eP\.xyz ?\+= ?(.*?) ?\* ?normalize/)!;
  const way = new Function('size', 'min', 'own', `return ${how}`) as (size: { x: number }, min: typeof Math.min, own: { y: number }) => number;
  return (size: number, phase = 0) => way({ x: size }, Math.min, { y: phase });
};

describe.each(NAMES)('%s', (name) => {
  /** The shadows of the last picture, and how wide: the large one is the one along the light. */
  const shadowsOf = (discs: { place: number[]; size: number; kind: number }[]) => discs.filter(({ kind }) => kind === 0).map(({ place, size }) => ({ place, radius: size / 2 }));

  it('lays the shadow of the ball on the first thing under it, on every rail', () => {
    const { sim, scene, at, discs } = start(name);
    const open = PARTS[TABLES[name].id].scene!(sim.world).open ?? [];
    const wrong: string[] = [];
    let judged = 0;
    const moments: [rail: Rail, share: number, s?: number][] = sim.world.rails.flatMap((rail) => [
      ...[0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95].map((share): [Rail, number] => [rail, share]),
      // On open wire there is a shadow only near the end: under the ball, as it comes down.
      ...(open.includes(rail.part.id) ? [0.45, 0.4, 0.35, 0.3].map((high): [Rail, number, number] => [rail, 1, downTo(rail, high)]) : []),
    ]);
    for (const [rail, share, s] of moments) {
      const all = at(0, rail, share, s);
      const [{ r }] = sim.balls;
      const [middle] = steelAt(scene);
      const [x, , z] = middle;
      // Neither the ball, nor the wires that carry it: the light passes between them.
      const wires = open.includes(rail.part.id);
      const own = (t: Triangle) => [0, 3, 6].every((k) => rail.pts.some(([px, py, pz]) => Math.hypot(t[k] - px, t[k + 2] - pz) < 0.7 && t[k + 1] > py - 0.2 && t[k + 1] < py + 0.6));
      const bodies = all.filter((t) => [0, 3, 6].some((k) => Math.hypot(t[k] - x, t[k + 1] - middle[1], t[k + 2] - z) > r * 1.05));
      const shadows = shadowsOf(discs());
      if (share > 0.1 && share < 0.9 && !wires && (rail.ride || rail.part.def.solid)) expect(shadows.length, `${rail.part.id} ${share}`).toBe(1);
      for (const { place } of shadows) {
        const long = Math.hypot(place[0] - x, place[1] - middle[1], place[2] - z);
        if (long < r + 0.12) continue; // where it touches
        judged++;
        const way = place.map((to, i) => (to - middle[i]) / long);
        // From the side of the ball to right over the shadow: most of the light must come through.
        const [from, to] = [r + 0.02, long - 0.1].map((far) => middle.map((k, i) => k + far * way[i]));
        const near = along(bodies, from, to, 0.25).filter((t) => !(wires && own(t)));
        const stopped = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((n) => {
          const [dx, dz] = n ? [0.2 * Math.cos((n * Math.PI) / 4), 0.2 * Math.sin((n * Math.PI) / 4)] : [0, 0];
          return near.some((t) => between(t, [from[0] + dx, from[1], from[2] + dz], [to[0] + dx, to[1], to[2] + dz]));
        }).length;
        if (stopped > 4) wrong.push(`${rail.part.id} ${share}: ${stopped} of 9 before ${place.map((k) => k.toFixed(2)).join(' ')}`);
      }
    }
    // Rays have been judged where the way is open.
    if (open.length > 0) expect(judged).toBeGreaterThan(3);
    // A shadow that has gone away proves nothing: at the end of a way that is on the floor, the ball has one.
    let floors = 0;
    for (const rail of sim.world.rails) for (const share of [0, 1]) {
      if (rail.ride || rail.pts.at(-share)![1] > 0.05) continue;
      at(0, rail, share);
      expect(shadowsOf(discs()).length, `${rail.part.id} ${share}`).toBe(2);
      floors++;
    }
    expect(floors).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it('moves the shadow without a leap, and no wider than what carries it', () => {
    const { sim, put, discs } = start(name);
    const wrong: string[] = [];
    let steps = 0;
    for (const rail of sim.world.rails) {
      if (rail.ride) continue;
      let last: { place: number[]; radius: number } | null = null;
      for (let s = 0.02; s < rail.len; s += 0.04) {
        put(rail, s);
        const [ball] = sim.balls;
        const [large] = shadowsOf(discs()).filter(({ place }) => Math.hypot(place[0] - ball.x, place[2] - ball.z) > 0.02);
        const now: { place: number[]; radius: number } = large ?? { place: last?.place ?? [0, 0, 0], radius: 0 };
        steps++;
        if (last && Math.abs(now.radius - last.radius) > 0.2) wrong.push(`${rail.part.id} ${s.toFixed(2)}: ${last.radius.toFixed(2)} to ${now.radius.toFixed(2)} wide`);
        // From the floor to a rail or back, it is nearly nothing on the way.
        if (last && Math.abs(now.place[1] - last.place[1]) > 0.15 && Math.min(now.radius, last.radius) > 0.16) wrong.push(`${rail.part.id} ${s.toFixed(2)}: from ${last.place[1].toFixed(2)} to ${now.place[1].toFixed(2)} high`);
        if (large && large.place[1] > 0.1) {
          // The mouth of a ramp is wider than its way.
          const ends = Math.min(s, rail.len - s) < 0.64;
          const fits = ends || sim.world.rails.some(({ part: { def }, pts }) => pts.some(([x, y, z]) => Math.abs(y + 0.07 - large.place[1]) < 0.12 && Math.hypot(x - large.place[0], z - large.place[2]) + large.radius < (def.wide ?? 0.9) / 2 + 0.08));
          if (!fits) wrong.push(`${rail.part.id} ${s.toFixed(2)}: wider than what is under it`);
        }
        last = now;
      }
    }
    expect(steps).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it('keeps the size of the shadow when the ball leaves its rail, and brings it down no further than the ball falls', () => {
    const { sim, scene, view, put, look, discs } = start(name);
    let left = 0;
    /** The place of the ball in the picture after these seconds, with the shadow where it touches, then the one along the light. */
    const under = (seconds: number) => {
      view.between(seconds);
      look();
      const [[x, y, z]] = steelAt(scene);
      return { foot: y - sim.balls[0].r, x, z, shadows: [false, true].map((away) => shadowsOf(discs()).filter(({ place }) => (Math.hypot(place[0] - x, place[2] - z) > 0.02) === away)) };
    };
    const wide = (shadows: { radius: number }[]) => Math.max(0, ...shadows.map(({ radius }) => radius));
    for (const rail of sim.world.rails) {
      if (rail.to || rail.fork) continue;
      put(rail, rail.len - 0.6);
      const [ball] = sim.balls;
      Object.assign(ball, { v: 6, wait: rail.ride - 5 * STEP });
      let before = under(STEP);
      for (let i = 0; i < 60 && ball.rail; i++) {
        before = under(STEP);
        view.before();
        sim.step();
      }
      expect(ball.rail, rail.part.id).toBeNull();
      // The rules put it on the floor in that very step, from as high as the rail ends: 0.4 for the train. A ball without a rail has no height.
      expect(Math.abs(ball.y), rail.part.id).toBeLessThan(1e-9);
      // The first picture after it still shows it at its last place.
      const after = under(0);
      expect(Math.hypot(after.x - before.x, after.foot - before.foot, after.z - before.z), rail.part.id).toBeLessThan(1e-4);
      after.shadows.forEach((shadows, i) => {
        for (const { place: [, high] } of shadows) {
          expect(high, rail.part.id).toBeLessThan(0.06);
          for (const { place: [, from] } of before.shadows[i]) expect(from - high, rail.part.id).toBeLessThan(before.foot + 0.03);
        }
      });
      // Then it falls, and its shadows grow on the floor as it comes to it: from the size that they had, but for a ball that rolls out of a thing with a floor of its own.
      let last = after;
      if (before.foot < 0.2) after.shadows.forEach((shadows, i) => expect(Math.abs(wide(shadows) - wide(before.shadows[i])), `${rail.part.id}, ${i ? 'along the light' : 'where it touches'}`).toBeLessThan(0.2));
      for (let i = 0; i < 16; i++) {
        const now = under(STEP);
        expect(now.foot, rail.part.id).toBeLessThanOrEqual(last.foot + 1e-6);
        now.shadows.forEach((shadows, k) => {
          expect(wide(shadows), `${rail.part.id} ${i}`).toBeGreaterThan(wide(last.shadows[k]) - 1e-6);
          expect(wide(shadows) - wide(last.shadows[k]), `${rail.part.id} ${i}`).toBeLessThan(2 * (last.foot - now.foot) + 1e-6);
        });
        last = now;
        view.before();
        sim.step();
      }
      expect(last.foot, rail.part.id).toBeCloseTo(0, 5);
      expect(last.shadows.map((shadows) => shadows.length), rail.part.id).toEqual([1, 1]);
      left++;
    }
    expect(left).toBeGreaterThan(0);
  });

  it('keeps the shadow on the floor under a thing, on the edge of a hole, and under a ball that falls', () => {
    const { sim, put, free, discs } = start(name);
    const { world } = sim;
    const radius = () => sim.balls[0].r;
    // On the floor, under a rail.
    const roofs = world.rails.flatMap(({ ride, pts }) => (ride ? [] : pts.filter(([, y, z], i) => i % 6 === 0 && y > 1 && z > 2)));
    expect(roofs.length).toBeGreaterThan(3);
    for (const [x, , z] of roofs) {
      free({ x, z });
      const shadows = shadowsOf(discs());
      expect(shadows).toHaveLength(2);
      for (const { place } of shadows) {
        expect(place[1]).toBeLessThan(0.06);
        expect(Math.hypot(place[0] - x, place[2] - z)).toBeLessThan(1.2);
      }
    }
    // At the bottom of a hole: only where it touches.
    for (const hole of world.holes) {
      free({ x: hole.x, z: hole.z, hole, wait: 0 });
      for (const { place, radius: wide } of shadowsOf(discs())) {
        expect(Math.hypot(place[0] - hole.x, place[2] - hole.z)).toBeLessThan(0.02);
        expect(wide).toBeLessThanOrEqual(radius());
      }
    }
    // In the air, after the end of a wire or of a glass: nothing while the ball is high, then it grows on the floor.
    for (const rail of world.rails) {
      const { ride, pts, part: { def } } = rail;
      if (ride || def.solid || pts.at(-1)![1] >= 0.09) continue;
      const wide = [0.5, 0.15, 0.09].map((high) => {
        put(rail, downTo(rail, high));
        const shadows = shadowsOf(discs());
        for (const { place } of shadows) expect(place[1], rail.part.id).toBeLessThan(0.06);
        return Math.max(0, ...shadows.map(({ radius }) => radius));
      });
      expect(Math.abs(wide[0]), rail.part.id).toBeLessThan(1e-9);
      expect(wide[2], rail.part.id).toBeGreaterThan(0.1);
      expect(wide[1], rail.part.id).toBeLessThanOrEqual(wide[2]);
    }
  });

  it('carries the ball to its last wire, then brings it down as a fall: as fast forward, and down faster and faster', () => {
    const { sim, at } = start(name);
    const back = sim.world.rails.filter(({ ride, pts }) => !ride && pts.at(-1)![1] < 0.2);
    expect(back.length).toBeGreaterThan(0);
    const all = at(0);
    for (const rail of back) {
      const { part: { id, def }, pts } = rail;
      const lip = pts.findLastIndex(([, y]) => y > LIP);
      expect(lip, `${id} goes over LIP`).toBeGreaterThan(0);
      const [[x, y, z], end] = [pts[lip], pts.at(-1)!];
      expect(y - end[1], id).toBeGreaterThan(0.5 * Math.hypot(end[0] - x, end[2] - z));
      // Something still holds it one point before.
      const [bx, by, bz] = pts[lip - 1];
      expect(Math.min(...along(all, [bx, by + 0.36, bz], [bx, by + 0.36, bz], 0.6).map((t) => apart(t, bx, by + 0.36, bz))), id).toBeLessThan(0.5);
      if (def.solid) continue; // planks to the floor
      // From where the ride leaves it (or from the crest of a swapped ramp), slowly then fast.
      const fromIndex = def.mouth ? rail.s.findIndex((s) => s >= rail.crest) : 0;
      for (const speed of [6, 12]) {
        sim.balls.length = 0;
        const ball = sim.add({ rail, v: speed, i: fromIndex, s: rail.s[fromIndex], x: pts[fromIndex][0], y: pts[fromIndex][1], z: pts[fromIndex][2] });
        const ways: { forward: number; down: number }[] = [];
        for (let step = 0; step < 900 && ball.rail; step++) {
          const from = { ...ball };
          sim.step();
          if (ball.rail && from.s > rail.s[lip]) ways.push({ forward: Math.hypot(ball.x - from.x, ball.z - from.z) / STEP, down: (from.y - ball.y) / STEP });
        }
        expect(ways.length, id).toBeGreaterThan(4);
        // It neither stops nor leaps forward: the height that it loses goes into its way down.
        for (const { forward } of ways) expect(Math.abs(forward / ways[0].forward - 1), `${id} ${JSON.stringify(ways)}`).toBeLessThan(0.35);
        ways.slice(1).forEach(({ down }, n) => expect(down, `${id} ${JSON.stringify(ways)}`).toBeGreaterThan(ways[n].down));
      }
    }
  });

  if (name === 'twenty-thousand-leagues') it('holds the whole ball inside the ship, from one door to the other', () => {
    const { sim, scene, view, at } = start(name);
    const salon = sim.world.rails.find(({ part }) => part.id === 'salon')!;
    // The still picture is put back by 0.04 at most: the ball stays further than that under the plates.
    const under = 0.05;
    const scenes = DRAWN.map((level) => [level, openScene(level)] as const);
    // The eye of a phone, and the lower one of a wide screen.
    const cameras = [false, true].map((clear) => {
      const scene = openScene();
      if (clear) Object.assign(scene.free, { x: 0, y: 0, width: 1280, height: 800, clear });
      return scene;
    });
    const wrong: string[] = [];
    for (let n = 1; n < 20; n++) {
      at(1, salon, n / 20);
      const [{ r }] = sim.balls;
      const [middle] = steelAt(scene);
      const [x, , z] = middle;
      const bodies = scenes.map(([level, scene]) => [level, drawn(view, scene).filter((t) => [0, 3, 6].some((k) => Math.hypot(t[k] - x, t[k + 1] - middle[1], t[k + 2] - z) < 1.8))] as const);
      cameras.forEach((scene, wide) => {
        scene.reset();
        view.render(scene, null);
        const [first] = scene.camera!.views;
        const v = first.view;
        const eye = eyeOf(new Float64Array(4), first);
        const way = middle.map((k, i) => eye[i] - k);
        const long = Math.hypot(...way);
        for (const [level, near] of bodies) {
          let out = 0;
          for (let a = -0.95; a < 1; a += 0.19) for (let b = -0.95; b < 1; b += 0.19) {
            if (a * a + b * b > 0.98) continue;
            // A place of the side of the ball that the eye sees, and a little further on the way to the eye.
            const front = Math.sqrt(1 - a * a - b * b) * r + under;
            const from = middle.map((k, i) => k + r * (a * v[4 * i] + b * v[4 * i + 1]) + (front * way[i]) / long);
            if (!near.some((t) => between(t, from, from.map((k, i) => k + (6 * way[i]) / long)))) out++;
          }
          if (out) wrong.push(`${wide ? 'wide' : 'phone'} ${level} ${n / 20}: ${out}`);
        }
      });
    }
    expect(wrong).toEqual([]);
  });

  if (name === 'twenty-thousand-leagues') it('keeps the ring of each door clear of the hull', () => {
    const { sim, view, at } = start(name);
    at(0);
    const { pts: up } = sim.world.rails.find(({ part }) => part.id === 'hatch')!;
    const { pts: down } = sim.world.rails.find(({ part }) => part.id === 'lock')!;
    for (const level of DRAWN) {
      const all = drawn(view, openScene(level));
      for (const [[x, y, z], [nx, , nz]] of [[up.at(-1)!, up.at(-3)!], [down[0], down[2]]]) {
        const long = Math.hypot(nx - x, nz - z);
        const [dx, dz] = [(nx - x) / long, (nz - z) / long];
        // Its upper half, 0.77 before the end of the way: no plate stands further out.
        for (const a of [30, 60, 90, 120, 150]) {
          const [side, high] = [0.53 * Math.cos((a * Math.PI) / 180), 0.53 * Math.sin((a * Math.PI) / 180)];
          const on = (out: number) => [x + dx * out + dz * side, y + 0.36 + high, z + dz * out - dx * side];
          expect(all.some((t) => between(t, on(0.77), on(2))), `${level} ${x} ${a}`).toBe(false);
          expect(all.some((t) => between(t, on(0.77), on(0.7))), `${level} ${x} ${a}: the ring`).toBe(true);
        }
      }
    }
  });

  if (name === 'treasure-island') it('keeps the glow of the sun before the sky and the sun, and behind the ship, over all its face', () => {
    const { scene, at, discs } = start(name);
    const all = at(0);
    const { view: v, projection: p } = scene.camera!.views[0];
    const glows = discs().filter(({ kind, place }) => kind > 1.5 && place[2] < -4);
    expect(glows.length).toBeGreaterThan(1);
    const world = (e: Point) => [0, 1, 2].map((i) => [0, 1, 2].reduce((sum, k) => sum + v[4 * i + k] * (e[k] - v[12 + k]), 0));
    let cut = 0;
    for (const { place: [x, y, z], size } of glows) for (const a of FACE) for (const b of FACE) {
      const e = [0, 1, 2].map((i) => v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]);
      e[0] += (size / 2) * a;
      e[1] += (size / 2) * b;
      // As the shader does: along the ray of the eye, to the sheet.
      const ray = e.map((k, i) => p[11] * k + (i === 2 ? p[15] : 0));
      const [from, way] = [world(e), [0, 1, 2].map((i) => [0, 1, 2].reduce((sum, k) => sum + v[4 * i + k] * ray[k], 0))];
      expect(way[2]).toBeGreaterThan(0);
      if (from[2] < z - 1) cut++; // where it would stand without the sheet
      const on = from.map((k, i) => k + (way[i] * (z + CLEAR - from[2])) / way[2]);
      if (on[1] < y) continue; // under the horizon, behind the sea
      const eye = on.map((k, i) => k + 40 * (way[i] / Math.hypot(...way)));
      const back = on.map((k, i) => k - 6 * (way[i] / Math.hypot(...way)));
      // Nothing of the sky just before it: what hides it is the ship and the table.
      for (const t of along(all, on, eye, 0)) if (between(t, on, eye)) expect(Math.max(t[2], t[5], t[8])).toBeGreaterThan(-6);
      expect(along(all, back, on, 0).some((t) => between(t, back, on))).toBe(true);
    }
    expect(cut).toBeGreaterThan(0);
  });
  // Why the game has a rule of its own. That the rule holds is for the test of the shader, below, and for over.test.ts, which follows the lights near the ball.
  if (name === 'treasure-island') it('would put the sun before the ship by the rule of the 3D part alone', () => {
    const { sim, scene, at, discs } = start(name);
    const wrong = new Set<string>();
    let lights = 0;
    const moments: [step: number, rail?: Rail][] = [[0], [1], [2], [3], ...sim.world.rails.map((rail): [number, Rail] => [1, rail])];
    for (const [step, rail] of moments) {
      const all = at(step, rail, 0.5);
      const { view: v, projection: p } = scene.camera!.views[0];
      const seen = new Set<string>();
      for (const { place: [x, y, z], size, kind } of discs()) {
        const name = [x, y, z, size].map((k) => k.toFixed(1)).join(' ');
        if (kind < 1.5) continue;
        lights++;
        // The small ones come by their size, which is less than CLEAR, under both rules.
        if (size <= CLEAR || seen.has(name)) continue;
        seen.add(name);
        // The whole face of the light, place by place, where it would stand with no step towards the eye.
        for (const a of FACE) for (const b of FACE) {
          const from = [x, y, z].map((k, i) => k + (size / 2) * (a * v[4 * i] + b * v[4 * i + 1]));
          const ray = [0, 1, 2].map((i) => p[11] * (v[i] * from[0] + v[4 + i] * from[1] + v[8 + i] * from[2] + v[12 + i]) + (i === 2 ? p[15] : 0));
          const long = Math.hypot(...ray);
          const way = [0, 4, 8].map((k) => (v[k] * ray[0] + v[k + 1] * ray[1] + v[k + 2] * ray[2]) / long);
          const front = from.map((k, i) => k + CLEAR * way[i]);
          const eye = from.map((k, i) => k + 40 * way[i]);
          // How far in front of the source the last thing before the eye stands: the light must be behind it.
          for (const t of along(all, front, eye, 0)) {
            const far = CLEAR + (40 - CLEAR) * where(t, front, eye);
            if (!Number.isFinite(far)) continue;
            if (nearer(DISC_VERTEX)(size) > far) wrong.add(`step ${step} ${rail?.part.id ?? ''}: the light ${name} before ${far.toFixed(1)}`);
          }
        }
      }
    }
    expect(lights).toBeGreaterThan(0);
    expect([...wrong].filter((one) => /-6\.7 .* (9|26)\.0 before/.test(one)).length).toBeGreaterThan(3);
  });
});

describe('the shaders of the game', () => {
  it.each([['as written', (text: string) => text], ['as built', withoutNotes]] as const)('hold a light near its source, and let it fade before the floor, %s', (_, built) => {
    const [vertex, fragment] = [ordered(built(DISC_VERTEX)), ordered(built(DISC_FRAGMENT))];
    for (const text of [vertex, fragment]) for (const [open, close] of ['()', '{}']) expect(text.split(open).length).toBe(text.split(close).length);
    expect(vertex.match(/\bout float vAbove;/g)).toHaveLength(1);
    expect(fragment.match(/\bin float vAbove;/g)).toHaveLength(1);
    expect(vertex).toContain('vAbove = 1.0;');
    expect(vertex).toMatch(/\+= \(min\(size\.x, 0\.50\) - own\.y\) \* normalize\(/);
    expect(fragment).toContain('alp *= smoothstep(0.0, 1.0, vAbove);');
    expect(nearer(vertex)(26)).toBe(CLEAR);
    expect(nearer(vertex)(0.2)).toBe(0.2);
    expect(nearer(vertex)(26, CLEAR)).toBe(0); // at its true depth
    // What the new lines read is there before them, by name.
    const before = built(DISC_VERTEX).split(/eP\.xyz ?\+=/)[0];
    for (const name of [/vec4 eP ?=/, /\bvec3 pla\(vec3 /, /uniform mat4 view;/, /in vec4 size;/, /in vec4 own;/]) expect(before).toMatch(name);
    expect(before).not.toMatch(/\bsource\b/);
    // The depth of a sheet for the lights of the sky, once the place on the screen is known: by a point of the same ray of the eye.
    const [place, sheet] = vertex.split(/gl_Position ?= ?projection ?\* ?eP;/);
    expect(place).not.toMatch(/\b(rear|ray|sheet)\b/);
    expect(place).toMatch(/uniform mat4 projection;/);
    expect(sheet).toContain('if (own.w > 1.5 && rear < -4.0) {');
    expect(sheet.match(/gl_Position[^;]*=/g)).toEqual(['gl_Position.z =']);
    expect(built(DISC_FRAGMENT)).toMatch(/float alp ?= ?vColor\.a/);
  });

  it.each([['as written', (text: string) => text], ['as built', withoutNotes]] as const)('put back a slope of the still picture, and never a rod before the ball, %s', (_, built) => {
    const text = ordered(built(LAY_FRAGMENT));
    expect(text.match(/fwidth\(depth\)/g)).toHaveLength(1);
    const before = built(LAY_FRAGMENT).split('gl_FragDepth')[0];
    for (const name of [/uniform sampler2D nextDepth;/, /in vec2 vNext;/, /float depth ?= ?texture\(nextDepth, ?vNext\)\.r;/]) expect(before).toMatch(name);
    expect(before).not.toMatch(/\b(slope|a|b|c|d)\b/);
    const slope = text.match(/\nslope = ([^;]*);/)![1];
    const share = text.match(/gl_FragDepth = depth \+ min\(([\d.]+) \* slope, ([\d.]+)\);/)!;
    expect([+share[1], +share[2]]).toEqual([BACK.slope, BACK.most]);
    const read = new Function('a', 'b', 'c', 'd', 'min', 'abs', `return ${slope}`);
    const back = (row: Point) => Math.min(BACK.slope * read(row[0], row[1], row[2], row[3], Math.min, Math.abs), BACK.most);
    const floor = 0.0001;
    // The floor goes back as before.
    expect(back([-floor, floor, floor, -floor])).toBeCloseTo(BACK.slope * 2 * floor, 9);
    // A rod with the table far behind it on both sides: across it, nothing; along it, its own slope.
    expect(back([0.004, 0.004, 0.00001, -0.00001])).toBeCloseTo(BACK.slope * 0.00001, 9);
    // The edge of a wide thing, then the floor right beside it: each keeps its own slope.
    expect(back([-0.00002, 0.004, 0.00001, -0.00001])).toBeCloseTo(BACK.slope * 0.00003, 9);
    expect(back([-0.004, floor, floor, -floor])).toBeCloseTo(BACK.slope * 2 * floor, 9);
  });

  it('are those of the 3D part for all the rest', () => {
    const others = [LIT_VERTEX, ...Object.values(QUALITIES).map(litFragment), PLAIN_VERTEX, PLAIN_FRAGMENT, BACKDROP_VERTEX, BACKDROP_FRAGMENT, LAY_VERTEX];
    for (const one of others) for (const text of [one, withoutNotes(one)]) for (const sent of [text, mirrored(text)]) expect(ordered(sent)).toBe(sent);
    // And once is enough.
    for (const one of [DISC_VERTEX, DISC_FRAGMENT, LAY_FRAGMENT]) for (const text of [one, withoutNotes(one)]) {
      expect(ordered(text)).not.toBe(text);
      expect(ordered(ordered(text))).toBe(ordered(text));
    }
    // The other games send these as they are.
    expect(DISC_VERTEX).toContain('eP.xyz += size.x * normalize(');
    expect(LAY_FRAGMENT).toContain(`gl_FragDepth = depth + min(${BACK.slope} * fwidth(depth), ${BACK.most});`);
  });
});
