import { afterEach, describe, expect, it, vi } from 'vitest';
import { darkTestTheme, STEP, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { Renewal } from './cabinet';
import { hex } from './kit';
import { ARC, compile, DISC, GATE, SEG, type Solid } from './physics';
import { createRound } from './rules';
import { TABLE_NAMES, TABLES, type TableName } from './tables';
import { apart, drawn, DRAWN, loose, onFloor, openScene } from './testing/space';
import { solidView } from './testing/parts';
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

afterEach(() => vi.unstubAllGlobals());

describe('the models of another level', () => {
  it.each(TABLE_NAMES)('come some at a time, the table first, and the picture is then the one of that level: %s', (name) => {
    const { view } = open(name);
    const r = new RecordingRenderer3D({ width: 360, height: 592 });
    const still = r.still.bind(r);
    let made: string[] = [];
    r.still = (id, bake, draw, state) => still(id, bake, (inner) => {
      made.push(id);
      draw(inner);
    }, state);
    // The clock gives 5 ms to each model.
    let now = 0;
    vi.stubGlobal('performance', { now: () => (now += 5) });
    record(view, r);
    const known = new Set(made);
    const { late } = Renewal.now;
    expect(late.size).toBe(0);
    r.level = 'plain';
    const frames: string[][] = [];
    do {
      made = [];
      record(view, r);
      frames.push(made);
    } while (late.size > 0 && frames.length < 60);
    expect(frames[0].slice(0, 2)).toEqual(['cabinet', 'table']);
    // Those that this level shows for the first time come at once.
    for (const frame of frames) expect(frame.filter((id) => known.has(id)).length).toBeLessThanOrEqual(2);
    expect(frames.flat().toSorted(), 'each of them once').toEqual([...new Set(frames.flat())].toSorted());
    made = [];
    const shown = record(view, r).stats().triangles;
    expect(made).toEqual([]);
    expect(shown).toBe(record(view, new RecordingRenderer3D({ width: 360, height: 592, level: 'plain' })).stats().triangles);
  });
});

describe('a renewal', () => {
  /** A table whose models take 5 ms each, seen once at the best level. */
  const start = () => {
    let now = 0;
    vi.stubGlobal('performance', { now: () => (now += 5) });
    const opened = open('alice');
    const r = new RecordingRenderer3D({ width: 360, height: 592 });
    const { still } = r;
    const made: string[] = [];
    const states: unknown[] = [];
    r.still = (id, bake, draw, state) => {
      states.push(state);
      still.call(r, id, bake, (inner) => {
        made.push(id);
        draw(inner);
      }, state);
    };
    record(opened.view, r);
    return { ...opened, r, made, states };
  };
  const finish = ({ view, r }: ReturnType<typeof start>) => {
    let frames = 0;
    do record(view, r); while (view.renewing && ++frames < 60);
    expect(view.renewing).toBe(false);
  };

  it('makes what is hidden as well, and shows none of it: nothing is left to make in the middle of a round', () => {
    const all = start();
    const { r, made, round, view, step } = all;
    const { on, world: { parts } } = round.sim;
    const target = parts.find(({ id, kind }) => ['target', 'drop', 'door'].includes(kind) && made.includes(id))!;
    const down = parts.indexOf(target);
    on[down] = false;
    step(120);
    r.level = 'plain';
    made.length = 0;
    finish(all);
    expect(made).toContain(target.id);
    const shapes = record(view, r).shapes().length;
    on[down] = true;
    step(120);
    made.length = 0;
    expect(record(view, r).shapes().length).toBeGreaterThan(shapes);
    expect(made).toEqual([]);
  });

  it('is finished before another level is followed, and a device that hesitates makes no model without end', () => {
    const { r, made, states, view } = start();
    const all = made.length;
    made.length = 0;
    for (let i = 0; i < 12; i++) {
      states.length = 0;
      r.level = i % 2 ? 'high' : 'plain';
      record(view, r);
      expect(new Set(states.map((state) => String(state).at(-1))).has('2'), `frame ${i}`).toBe(true);
      if (!view.renewing) break;
    }
    // Never the same one twice before each of them has been made.
    expect(made.slice(0, all).toSorted()).toEqual([...new Set(made.slice(0, all))].toSorted());
  });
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
  const [steps, seen] = [new Set<string>(), { balls: 0, lamps: 0 }];
  let updates = 0;
  // Three stories: the steps begin with the other balls on a ramp, on a ride or on the way back.
  for (const last of [290, 330, 370]) tell(TABLES[name], solidView, (view, { step, told, since }) => {
    // The screens take turns: each one sees every tenth of a second.
    const r = record(view, screens[updates++ % screens.length]);
    const { triangles, still, drawCalls } = r.stats();
    // Every picture counts them, the worst one too: nothing is added by hand.
    const { discs, bubbles, sparks, balls, lamps } = loose(r);
    if (since >= 8) expect([sparks, bubbles || discs]).toEqual([40, bubbles ? 16 : 8]);
    seen.balls = Math.max(seen.balls, balls);
    seen.lamps = Math.max(seen.lamps, lamps);
    worst.triangles = Math.max(worst.triangles, triangles);
    worst.outside = Math.max(worst.outside, triangles - still);
    worst.drawCalls = Math.max(worst.drawCalls, drawCalls);
    steps.add(told ? 'told' : String(step));
  }, 'calm', last);
  // Each ball seen through what covers it: two of them, and a third one in the train or under the ram. Where no ramp leaves the floor, the second one rolls down there too.
  expect(seen.balls).toBeGreaterThanOrEqual(name === 'eighty-days' || name === 'odyssey' ? 6 : name === 'earth-to-moon' ? 3 : 4);
  expect(seen.lamps).toBeGreaterThanOrEqual(8);
  expect([...steps]).toEqual(['0', '1', '2', '3', 'told']);
  expect(worst.drawCalls).toBeLessThanOrEqual(40);
  expect(worst.triangles).toBeLessThanOrEqual(most);
  expect(worst.outside).toBeLessThanOrEqual(moving);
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

it('draws less when the device goes down, one model after the other so that no frame is long, and all of it again once it comes back', () => {
  let now = 0;
  vi.stubGlobal('performance', { now: () => (now += 10) });
  const { view, step } = open();
  const scene = openScene();
  const count = () => {
    drawn(view, scene);
    step(5);
    return scene.batches.filter(({ fixed, count }) => fixed && count > 0).reduce((sum, { model }) => sum + model!.indices.length / 3, 0);
  };
  /** How many models are new after one frame. */
  const renewed = () => {
    const before = new Set(scene.batches.map(({ model }) => model));
    count();
    return scene.batches.filter(({ model }) => model && !before.has(model)).length;
  };
  const settle = () => {
    const seen = Array.from({ length: 40 }, renewed);
    expect(Math.max(...seen)).toBe(1);
    expect(seen.slice(-10)).toEqual(Array(10).fill(0));
  };
  const full = count();
  expect([count(), count()]).toEqual([full, full]);
  scene.level = 'plain';
  settle();
  const light = count();
  expect(light).toBeLessThan(full / 4);
  expect([count(), count()]).toEqual([light, light]);
  scene.level = 'high';
  settle();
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
