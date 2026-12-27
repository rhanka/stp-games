import { describe, expect, it } from 'vitest';
import { darkTestTheme, STEP, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { INSTANCE_FLOATS } from '../../gl3d/scene';
import { BALLS, BEADS, hex } from './kit';
import { arrowAt } from './lamps';
import { ARC, compile, DISC, distance, GATE, SEG, type Solid } from './physics';
import { createRound } from './rules';
import { TABLE_NAMES, TABLES, type TableName } from './tables';
import { playTime } from './testing/playTime';
import { apart, drawn, DRAWN, loose, onFloor, openScene } from './testing/space';
import { PARTS, solidView } from './testing/parts';
import { tell } from './testing/story';

const open = (name: TableName = 'treasure-island', seed = 3) => {
  const round = createRound(compile(TABLES[name], 'classic'), seed);
  const view = solidView(round);
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  return { round, sim: round.sim, world: round.sim.world, view, step };
};
const record = (view: ReturnType<typeof solidView>, r = new RecordingRenderer3D({ width: 360, height: 592 })) => r.record({ render3d: (r3) => view.render(r3, null) });

/** Where a place of the table is on the view. */
const shownAt = (r: RecordingRenderer3D) => {
  const [{ projection: p, view: v }] = r.camera!.views;
  return (x: number, y: number, z: number): [number, number] => {
    const e = [0, 1, 2, 3].map((i) => v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]);
    const c = [0, 1, 2, 3].map((i) => p[i] * e[0] + p[4 + i] * e[1] + p[8 + i] * e[2] + p[12 + i] * e[3]);
    return [(c[0] / c[3] + 1) * 180, (1 - c[1] / c[3]) * 296];
  };
};

it.each(TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]))('has a scene that names every part it must draw: nothing else draws them: %s', (name) => {
  const world = compile(TABLES[name], 'classic');
  const named = PARTS[TABLES[name].id].scene(world).parts;
  const needed = world.parts.filter(({ kind, def }) => kind !== 'sling' && kind !== 'lane' && kind !== 'wall' && !def.floor).map(({ id }) => id);
  expect(needed.length).toBeGreaterThan(5);
  expect(needed.filter((id) => !named.includes(id))).toEqual([]);
});

describe('the camera', () => {
  it('gives the far end two thirds of the near one, and shows the whole table with the top of the ship', () => {
    const r = record(open().view);
    const at = shownAt(r);
    const wide = (z: number) => at(5, 0, z)[0] - at(-5, 0, z)[0];
    expect(wide(0) / wide(22)).toBeGreaterThan(0.64);
    expect(wide(0) / wide(22)).toBeLessThan(0.68);
    for (const [px, py, pz] of [[-5.62, 0.85, 21.9], [5.62, 0.85, 21.9], [0, 5, -1.6]]) {
      const [x, y] = at(px, py, pz);
      expect(Math.min(x, 360 - x, y, 592 - y)).toBeGreaterThan(-0.01);
    }
    // A ball of 15 units at the far end, and of 20 at the flippers.
    expect(at(0.36, 0, 0)[0] - at(-0.36, 0, 0)[0]).toBeGreaterThan(14);
    expect(at(0.36, 0, 18.6)[0] - at(-0.36, 0, 18.6)[0]).toBeGreaterThan(20);
  });

  it('looks from higher up on a tall screen, so that the table takes the height, and leaves room for a message over it', () => {
    const seen = (free: { x: number; y: number; width: number; height: number }) => {
      const r = new RecordingRenderer3D({ width: 360, height: 592 });
      r.free = free;
      const at = shownAt(record(open().view, r));
      const [near, far, top] = [at(0, 0.85, 21.9)[1], at(0, 0, 0)[1], at(0, 5, -1.6)[1]];
      expect(near).toBeLessThanOrEqual(free.y + free.height + 0.01);
      expect(Math.min(...[-5.62, 5.62].map((x) => at(x, 0.85, 21.9)[0]).map((x) => Math.min(x, free.x + free.width - x)))).toBeGreaterThan(free.x - 0.01);
      return { long: near - far, over: top - free.y };
    };
    const [short, tall] = [seen({ x: 0, y: 36, width: 360, height: 556 }), seen({ x: 0, y: -135, width: 360, height: 727 })];
    expect(tall.long / short.long).toBeGreaterThan(1.1);
    expect(tall.over).toBeGreaterThan(40);
  });

  it('moves by four units at most when the table is pushed, then comes back, and never with reduced motion', () => {
    const { view } = open();
    const [lively, calm] = [false, true].map((reducedMotion) => new RecordingRenderer3D({ width: 360, height: 592, reducedMotion }));
    const rest = shownAt(record(view, lively))(0, 0, 11);
    view.push(1, 0);
    let most = 0;
    for (let i = 0; i < 11; i++) {
      view.update(STEP);
      most = Math.max(most, shownAt(record(view, lively))(0, 0, 11)[0] - rest[0]);
      expect(shownAt(record(view, calm))(0, 0, 11)[0]).toBeCloseTo(rest[0], 3);
    }
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThanOrEqual(4.001);
    expect(shownAt(record(view, lively))(0, 0, 11)[0]).toBeCloseTo(rest[0], 3);
  });
});

/** Places along the middle of a solid. */
const placesOf = (s: Solid): [number, number][] => {
  if (s.k === DISC) return Array.from({ length: 12 }, (_, i) => [s.cx + s.r * Math.cos(i * 0.5236), s.cz + s.r * Math.sin(i * 0.5236)]);
  if (s.k === ARC) {
    const [from, to] = [Math.atan2(s.sz, s.sx), Math.atan2(s.ez, s.ex)];
    let turn = to - from;
    if (turn > 0) turn -= 2 * Math.PI; // from the end to the start, as in `compile`
    return Array.from({ length: 12 }, (_, i) => [s.cx + s.r * Math.cos(from + (turn * i) / 11), s.cz + s.r * Math.sin(from + (turn * i) / 11)]);
  }
  const steps = Math.max(2, Math.ceil(s.len / 0.25));
  return Array.from({ length: steps + 1 }, (_, i) => [s.ax + ((s.bx - s.ax) * i) / steps, s.az + ((s.bz - s.az) * i) / steps]);
};

it.each(DRAWN.flatMap((level) => TABLE_NAMES.map((name) => [level, name] as const)))('shows something wherever the ball is stopped, at the level %s: %s', (level, name) => {
  const { world, sim, view } = open(name);
  // Up to the height where a ramp stops the ball that is under it.
  const near = onFloor(drawn(view, openScene(level)), 0.02, 1.35, 0.4);
  const bare: string[] = [];
  for (const s of world.solids) {
    // The gate of the launcher and what a table hides for now stop nothing that is seen; an upper floor comes with its table.
    if (s.k === GATE || s.floor !== 0 || (s.part && !sim.on[s.part.index])) continue;
    if (s.k === SEG && s.len < 0.05) continue;
    for (const [x, z] of placesOf(s)) {
      if (x > 5.05 || x < -5.05 || z > 21.4 || z < 0) continue;
      const gap = Math.min(...near(x, z).map((t) => apart([t[0], 0, t[2], t[3], 0, t[5], t[6], 0, t[8]], x, 0, z)), 9);
      if (gap > 0.16) bare.push(`${s.part?.id ?? 'wall'} ${x.toFixed(2)} ${z.toFixed(2)}: ${gap.toFixed(2)}`);
    }
  }
  expect(bare).toEqual([]);
});

const BUDGET = [['high', 100_000, 12_000], ['medium', 100_000, 12_000], ['low', 45_000, 6_000], ['plain', 25_000, 4_000]] as const;
/** What is free for the table on a phone of 360 x 640, on one of 412 x 915 and on a screen of 1280 x 800, by day and in the evening. */
const SCREENS = [{ x: 0, y: 36, width: 360, height: 556 }, { x: 0, y: -135, width: 360, height: 727 }, { x: -348, y: 0, width: 1055, height: 592 }].flatMap((free) => [testTheme, darkTestTheme].map((theme) => ({ free, theme })));
it.each(BUDGET.flatMap((level) => TABLE_NAMES.map((name) => [...level, name] as const)))('stays under the budget of the level %s (%i triangles, %i outside the models) through whole stories with a ball on every way, a full trail and all the sparks, on each screen: %s', (level, most, moving, name) => {
  const screens = SCREENS.map(({ free, theme }) => Object.assign(new RecordingRenderer3D({ width: 360, height: 592, theme, level }), { free }));
  const worst = { triangles: 0, outside: 0, drawCalls: 0 };
  const [steps, seen] = [new Set<string>(), { balls: 0, lamps: 0, bubbles: 0, discs: 0 }];
  let updates = 0;
  // Three stories: the steps begin with the other balls on a ramp, on a ride or on the way back.
  for (const last of [290, 330, 370]) tell(TABLES[name], solidView, (view, { step, told, since }) => {
    // The screens take turns: each one sees every tenth of a second.
    const r = record(view, screens[updates++ % screens.length]);
    const { triangles, still, drawCalls } = r.stats();
    // Every picture counts them, the worst one too: nothing is added by hand.
    const { discs, bubbles, sparks, balls, lamps } = loose(r);
    const several = balls > 1;
    // A ball under a ramp leaves no bubble higher than it.
    if (since >= 8 && bubbles) expect([sparks, bubbles > 0 && bubbles <= 16]).toEqual([40, true]);
    // Several balls: the trail follows the one nearest to the flippers, and begins again with another one.
    else if (since >= 8) expect([sparks, several ? discs <= 8 : discs === 8]).toEqual([40, true]);
    seen.discs = Math.max(seen.discs, discs);
    seen.bubbles = Math.max(seen.bubbles, bubbles);
    seen.balls = Math.max(seen.balls, balls);
    seen.lamps = Math.max(seen.lamps, lamps);
    worst.triangles = Math.max(worst.triangles, triangles);
    worst.outside = Math.max(worst.outside, triangles - still);
    worst.drawCalls = Math.max(worst.drawCalls, drawCalls);
    steps.add(told ? 'told' : String(step));
  }, 'calm', last);
  expect(seen.balls).toBeGreaterThanOrEqual(name === 'eighty-days' || name === 'odyssey' ? 3 : 2);
  expect(seen.lamps).toBeGreaterThanOrEqual(8);
  if (!seen.bubbles) expect(seen.discs).toBe(8);
  if (name === 'twenty-thousand-leagues') expect(seen.bubbles).toBe(16);
  expect([...steps]).toEqual(['0', '1', '2', '3', 'told']);
  expect(worst.drawCalls).toBeLessThanOrEqual(40);
  expect(worst.triangles).toBeLessThanOrEqual(most);
  expect(worst.outside).toBeLessThanOrEqual(moving);
});

it.each(TABLE_NAMES)('draws a ball once, at its place, and nothing nearer to the eye that would show where it is: %s', (name) => {
  for (const level of DRAWN) {
    const { view, sim } = open(name);
    const scene = openScene(level);
    /** What is drawn outside the models, one text for each thing. */
    const things = () => {
      view.before();
      scene.reset();
      view.render(scene, null);
      return scene.batches.flatMap(({ model, shape, mesh, data, count }) => (model ? [] : Array.from({ length: count }, (_, i) => ({ shape, ball: BALLS.some((one) => one === mesh), at: [...data.slice(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)] }))));
    };
    sim.balls.length = 0;
    const without = new Set(things().map(({ at }) => at.join()));
    const rail = sim.world.rails.find(({ part }) => !part.def.ride)!;
    const middle = rail.pts.length >> 1;
    for (const put of [{ x: 0, z: 4 }, { x: 1.8, z: 5 }, { x: -4.5, z: 6.4 }, { x: 0, z: 17.5 }, null]) {
      sim.balls.length = 0;
      const ball = sim.add(put ?? {});
      if (!put) Object.assign(ball, { rail, i: middle, s: rail.s[middle], x: rail.pts[middle][0], y: rail.pts[middle][1], z: rail.pts[middle][2] });
      const more = things().filter(({ at }) => !without.has(at.join()));
      const drawnAt = more.filter((one) => one.ball).map(({ at }) => Math.hypot(at[3] - ball.x, at[7] - ball.y - ball.r, at[11] - ball.z));
      expect(drawnAt.length).toBe(1);
      expect(drawnAt[0]).toBeLessThan(0.02);
      // The rest is its shadow and its light: discs that lie flat, no higher than the ball.
      for (const { shape, ball: itself, at } of more) {
        if (itself) continue;
        expect(shape).toBe('shadow');
        expect(at[23], 'turned to the eye, a halo comes nearer to it').toBeLessThan(2);
        expect(at[7]).toBeLessThan(ball.y + 1.2);
      }
    }
  }
});

it.each(TABLE_NAMES)('takes a lost ball under the plate of the near end, and never through it: %s', (name) => {
  for (const level of DRAWN) {
    const { view, sim } = open(name);
    sim.balls.length = 0;
    const near = onFloor(drawn(view, openScene(level)), 0, 3, 0.4);
    // The places that a ball can reach from the middle, once past the flippers.
    const places: [number, number][] = [[-0.4, 19.9]];
    const met = new Set<string>();
    for (const [x, z] of places) for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const [nx, nz] = [x + dx, z + dz];
      const key = `${nx.toFixed(1)} ${nz.toFixed(1)}`;
      if (met.has(key) || nz < 19.8 || nz > 20.95 || nx > 3.8 || sim.world.solids.some((s) => !s.floor && distance(s, nx, nz) < 0.36)) continue;
      met.add(key);
      places.push([nx, nz]);
    }
    expect(places.length).toBeGreaterThan(80);
    const wrong: string[] = [];
    for (const [x, z] of places) {
      if (z < 20.25 && Math.abs(x + 0.4) < 2.1) continue; // a flipper is there
      const gap = Math.min(...near(x, z).map((t) => (Math.max(t[1], t[4], t[7]) < 0.1 ? 9 : apart(t, x, 0.36, z))), 9);
      if (gap < 0.34) wrong.push(`${x.toFixed(1)} ${z.toFixed(1)}: ${gap.toFixed(2)}`);
    }
    expect(wrong, level).toEqual([]);
  }
});

it.each(TABLE_NAMES)('makes no model again from one frame to the next: %s', (name) => {
  const { view, step } = open(name);
  const scene = openScene();
  const models = () => scene.batches.filter(({ model }) => model).map(({ model }) => model);
  drawn(view, scene);
  const first = models();
  step(120);
  drawn(view, scene);
  expect(models().filter((model) => !first.includes(model)).length).toBe(0);
});

it('keeps the same batches and models in ten rounds of one table, and none of those of another table or level', () => {
  const scene = openScene();
  const models = () => scene.batches.flatMap(({ model }) => (model ? [model] : []));
  drawn(open().view, scene);
  const [first, batches] = [models(), scene.batches.length];
  for (let seed = 4; seed < 13; seed++) {
    drawn(open('treasure-island', seed).view, scene);
    expect(scene.batches.length).toBe(batches);
    expect(models().every((model, i) => model === first[i])).toBe(true);
  }
  expect(scene.dropped).toEqual([]);
  drawn(solidView(createRound(compile(TABLES['treasure-island'], 'quick'), 3)), scene);
  expect(models().some((model) => first.includes(model))).toBe(false);
  expect(scene.batches.length).toBe(batches);
  const second = models();
  drawn(open('alice').view, scene);
  expect(models().some((model) => second.includes(model))).toBe(false);
});

it('draws less from the frame where the device goes down, and all of it again once it comes back', () => {
  const { view, step } = open();
  const scene = openScene();
  const count = () => {
    drawn(view, scene);
    step(5);
    return scene.batches.find(({ fixed }) => fixed)!.model!.indices.length / 3;
  };
  const full = count();
  expect([count(), count()]).toEqual([full, full]);
  scene.level = 'plain';
  const light = count();
  expect(light).toBeLessThan(full / 4);
  expect([count(), count()]).toEqual([light, light]);
  scene.level = 'high';
  expect([count(), count()]).toEqual([full, full]);
});

it('keeps the ball brighter or darker than what it rolls on', () => {
  const { view } = open();
  const mood = moodOf(record(view).look);
  const ball = shade(mood, [0, 1, 0], hex('c4cad4'), { lit: 1, air: 1, material: 'steel' });
  const edge = shade(mood, [0, -0.5, 0.87], hex('c4cad4'), { lit: 0, air: 0.5, material: 'steel' });
  for (const floor of ['e6c98f', '86b0a3', '4a2b1e']) {
    const under = shade(mood, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
    expect(Math.max(contrast(ball, under), contrast(edge, under)), floor).toBeGreaterThan(1.8);
  }
});

describe('what moves', () => {
  it('answers a bumper at once, and is at rest again after half a second', () => {
    const { view, sim } = open();
    const boxes = () => record(view).shapes('mesh').filter(({ position: [x, , z] }) => Math.hypot(x + 1.3, z - 2.9) < 0.9).map(({ position }) => position);
    const rest = boxes();
    sim.events.push({ type: 'hit', id: 'barrel1', x: -1.3, z: 3.7, speed: 9, ball: null });
    view.see();
    expect(boxes()).not.toEqual(rest);
    sim.events.length = 0;
    for (let i = 0; i < 30; i++) view.update(STEP);
    expect(boxes()).toEqual(rest);
  });

  it('shows only ends with reduced motion: no spark, no trail, the same picture whatever the time', () => {
    const { view, sim } = open();
    const r = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion: true });
    const seen = () => JSON.stringify(record(view, r).shapes().map(({ position, color, glow }) => [position, color, glow]));
    const rest = seen();
    sim.events.push({ type: 'hit', id: 'chest', x: -4, z: 12, speed: 9, ball: null });
    view.see();
    sim.events.length = 0;
    expect(seen()).toBe(rest);
    for (let i = 0; i < 20; i++) view.update(STEP);
    expect(seen()).toBe(rest);
  });
});

describe('several balls and the treasure', () => {
  const BALL_RING = hex('fff4d2');
  const isBallRing = (m: ArrayLike<number>) => m[23] === 1
    && Math.abs(m[16] - BALL_RING[0]) < 0.01
    && Math.abs(m[17] - BALL_RING[1]) < 0.01
    && Math.abs(m[18] - BALL_RING[2]) < 0.01;

  it('draws the waiting ball at its place and removes it when freed', () => {
    const { round, view } = open('treasure-island');
    playTime(round);
    const at = round.waitAt!;
    expect(at).not.toBeNull();
    const waitingCount = () => {
      const scene = openScene();
      view.render(scene, null);
      return scene.batches
        .filter((b) => !b.model && b.mesh === BEADS[0])
        .flatMap((b) => Array.from({ length: b.count }, (_, i) => b.data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)))
        .filter((m) => Math.hypot(m[3] - at[0], m[7] - (at[1] + 0.36), m[11] - at[2]) < 0.02).length;
    };
    expect(waitingCount()).toBe(1);
    round.loose = true;
    expect(round.waitAt).toBeNull();
    expect(waitingCount()).toBe(0);
  });

  it('draws rings under balls only when several play, with the nearest twice as bright', () => {
    const { round, sim, view } = open('treasure-island');
    const rings = () => {
      const scene = openScene();
      view.before();
      view.render(scene, null);
      return scene.batches
        .filter((b) => b.shape === 'shadow')
        .flatMap((b) => Array.from({ length: b.count }, (_, i) => b.data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)))
        .filter(isBallRing)
        .map((m) => ({ z: m[11], alpha: m[19] }));
    };
    round.told = true;
    expect(rings()).toEqual([]);
    round.told = false;
    round.loose = true;
    sim.balls.length = 0;
    sim.add({ x: 0, z: 6 });
    sim.add({ x: 0, z: 16 });
    const seen = rings().sort((a, b) => a.z - b.z);
    expect(seen).toHaveLength(2);
    expect(seen[1].alpha).toBeCloseTo(2 * seen[0].alpha, 4);
  });

  it('draws the violet treasure halo on its arrow, steady with a second ring in reduced motion', () => {
    const { round, world, view } = open('treasure-island');
    round.loose = true;
    const id = round.treasure!;
    expect(id).not.toBeNull();
    const arrow = arrowAt(world, id);
    const veilsAt = (reducedMotion: boolean) => {
      const scene = openScene();
      scene.reducedMotion = reducedMotion;
      view.render(scene, null);
      return scene.batches
        .filter((b) => b.shape === 'shadow')
        .flatMap((b) => Array.from({ length: b.count }, (_, i) => b.data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)))
        .filter((m) => m[23] === 1 && Math.hypot(m[3] - arrow.x, m[11] - arrow.z) < 0.05)
        .map((m) => ({ size: m[12], r: m[16], g: m[17], b: m[18], a: m[19] }));
    };
    const lively = veilsAt(false);
    expect(lively).toHaveLength(1);
    expect(lively[0].b).toBeGreaterThan(lively[0].r);
    expect(lively[0].r).toBeGreaterThan(lively[0].g);
    expect(lively[0].size).toBeGreaterThan(0.34 * 3.1 * 1.8);
    const calmFirst = veilsAt(true);
    expect(calmFirst).toHaveLength(2);
    view.update(0.3);
    expect(veilsAt(true)).toEqual(calmFirst);
  });

  it('keeps the camera still during a ride when several balls play', () => {
    const { round, world, sim, view } = open('treasure-island');
    const rest = shownAt(record(view))(0, 0, 11);
    const ride = world.rails.find((rail) => rail.ride)!;
    sim.balls.length = 0;
    sim.add({ rail: ride, x: ride.pts[0][0], y: ride.pts[0][1], z: ride.pts[0][2], v: 10, wait: 0.4 });
    round.loose = true;
    expect(shownAt(record(view))(0, 0, 11)).toEqual(rest);
    round.loose = false;
    expect(shownAt(record(view))(0, 0, 11)).not.toEqual(rest);
  });

  it('stays under the budget with three live balls at high, low and plain, switching the rack beads at high', () => {
    for (const [level, most, moving] of [['high', 100_000, 12_000], ['low', 45_000, 6_000], ['plain', 25_000, 4_000]] as const) {
      for (const name of ['treasure-island', 'twenty-thousand-leagues'] as const) {
        const round = createRound(compile(TABLES[name], 'quick'), 3);
        round.loose = true;
        round.sim.balls.length = 0;
        round.sim.add({ x: -1, z: 10 });
        round.sim.add({ x: 0, z: 12 });
        round.sim.add({ x: 1, z: 14 });
        const view = solidView(round);
        const r = record(view, new RecordingRenderer3D({ width: 360, height: 592, level }));
        const { triangles, still, drawCalls } = r.stats();
        expect(drawCalls, `${level} ${name}`).toBeLessThanOrEqual(40);
        expect(triangles, `${level} ${name}`).toBeLessThanOrEqual(most);
        expect(triangles - still, `${level} ${name}`).toBeLessThanOrEqual(moving);
        if (level === 'high') {
          const scene = openScene('high');
          view.render(scene, null);
          expect(scene.batches.some((b) => b.mesh === BEADS[1] && b.count === round.balls - 1), name).toBe(true);
          expect(scene.batches.some((b) => b.mesh === BEADS[0] && b.count > 0), name).toBe(false);
        }
      }
    }
  });
});
