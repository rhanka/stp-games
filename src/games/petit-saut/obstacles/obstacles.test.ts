/** Every obstacle is drawn in both views, by its world or by the game, and so is everything that floats on its row. */
import { expect, it } from 'vitest';
import type { GameInstance } from '../../../core/contract';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { createWorld, ensureRows, inShade, type Item, itemX, type Lane } from '../rules';
import { createStage } from '../stage';
import { module } from '../testing';
import { fr } from '../texts';
import { isThick, makeTrap } from '../traps';
import { createFlatView, createPortraits } from '../view';
import { createView3D } from '../view3d';
import { WORLDS } from '../worlds';
import type { PlayWorld } from '../worlds/world';
import type { Flat, Obstacle, Solid } from './obstacle';

/** Leaves that are only made of what floats. */
const PLAIN = ['pads'];
/** Those that draw themselves what floats on them, or add something to it, and the two that look at the hero who stands on them. */
const OWN_FLOATS = ['cranes', 'bridges', 'parades', 'cracks', 'shades', 'gutters', 'signs'];
const WATCHES = ['gates', 'shades'];
const VIEWS = ['solid', 'flat'] as const;
const HERE = 20;

const CASES = WORLDS.flatMap((data) => (data.course.traps ?? []).map((kind) => [data.id, kind, data] as const));

const nothing = () => {};
/** The same obstacle, which receives a row that is changed: the view keeps the right one, and draws all that is its own. */
const changed = ({ solid, flat }: Obstacle, change: <T extends Solid | Flat>(row: T) => T): Obstacle => ({ solid: (row) => solid(change(row)), flat: (row) => flat(change(row)) });
/** It leaves out its drawing of one thing that floats, not the thing itself, with the shadow and the lamp that the view gives to it. */
const without = (item: Item) => <T extends Solid | Flat>(row: T): T => ({
  ...row,
  lane: { ...row.lane, items: row.lane.items.filter((other) => other !== item) },
  items: (draw?: (...values: unknown[]) => void, over?: (...values: unknown[]) => void) => {
    const but = (run?: (...values: unknown[]) => void) => run && ((...values: unknown[]) => (values.includes(item) ? nothing() : run(...values)));
    (row.items as (draw: unknown, over: unknown) => void)(but(draw), but(over));
  },
});
/** The hero is somewhere else. */
const alone = <T extends Solid | Flat>(row: T): T => ({ ...row, index: row.index + 100 });

/** Where the hero of `gates` or `shades` can stand at that moment: in a passage, or in the sun, away from every shadow. */
const spotOn = (lane: Lane, time: number): number => {
  if (lane.trap!.kind === 'gates') return lane.trap!.cells[0].column;
  const x = Array.from({ length: 81 }, (_, i) => i / 10).find((at) => !inShade(lane, at, time, -0.5));
  if (x === undefined) throw new Error(`no sun at ${time}`);
  return x;
};

/** What both views ask for, as text, over one period. `obstacle`: in the place of the real one; `on`: the hero stands on the lane, or it waits in front of it. */
function pictures(data: PlayWorld, lane: Lane, obstacle?: Obstacle, on = false): Record<(typeof VIEWS)[number], Set<string>> {
  const world = createWorld(createRandom(3), 'vif', data.course);
  ensureRows(world, 60);
  for (let i = HERE - 2; i < HERE + 12; i++) world.rows[i] = { ...world.rows[1], kind: 'meadow', blocks: Array(9).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: undefined } as (typeof world.rows)[number];
  world.rows[HERE + 1] = lane;
  world.hog.row = on ? HERE + 1 : HERE;
  if (on) world.hog.sun = 0.5;
  const shown = obstacle ? { ...data, obstacles: { ...data.obstacles, [lane.trap!.kind]: obstacle } } : data;
  const stage = createStage(world, () => 'herisson');
  const solid = createView3D(world, { data: shown, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage, texts: fr, record: 0 });
  const flat = createFlatView(world, { data: shown, hero: () => 'herisson', hat: () => null, trail: () => null, stage, texts: fr, record: 0, portraits: createPortraits() });
  for (let i = 0; i < 60; i++) solid.follow(0.1);
  const seen = { solid: new Set<string>(), flat: new Set<string>() };
  for (let step = 0; step < 24; step++) {
    world.time = 100 + (step * lane.trap!.period) / 24;
    world.hog.x = on ? spotOn(lane, world.time) : 4;
    const r3 = createRecordingRenderer3D(module.meta.view);
    for (const shape of r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes()) seen.solid.add(`${step} ${JSON.stringify(shape)}`);
    const r = createRecordingRenderer(module.meta.view);
    flat.draw(r, HERE, null);
    for (const call of r.calls) seen.flat.add(`${step} ${JSON.stringify(call)}`);
  }
  return seen;
}

it.each(CASES)('draws its obstacles, all that floats on them and what they do under the hero, in 2D and in 3D: %s, %s', (_, kind, data) => {
  const world = createWorld(createRandom(5), 'vif', data.course);
  ensureRows(world, 400);
  const lanes = world.rows.filter((row): row is Lane => row.kind !== 'meadow' && row.trap?.kind === kind);
  expect(lanes.length).toBeGreaterThan(0);
  const real = data.obstacles[kind];
  // Some obstacles are made of rows that are not alike: a wall, then what goes between two walls.
  const floating = lanes.find(({ items }) => items.length > 0);
  // The yard in front of the beetle is bare.
  const first = lanes.find(({ trap }) => trap!.mime) ?? lanes[0];
  for (const lane of new Set([first, floating ?? first])) {
    const all = pictures(data, lane);
    /** Something is only in the first ones, in both views. */
    const more = (some: typeof all, others: typeof all, what: string) => {
      for (const view of VIEWS) expect([...some[view]].filter((one) => !others[view].has(one)).length, `${view}: ${what}`).toBeGreaterThan(0);
    };
    if (!PLAIN.includes(kind)) more(all, pictures(data, lane, { solid: nothing, flat: nothing }), 'more than nothing');
    lane.items.forEach((item, i) => {
      more(all, pictures(data, { ...lane, items: lane.items.filter((other) => other !== item) }), `what floats, ${i}`);
      if (OWN_FLOATS.includes(kind)) more(all, pictures(data, lane, changed(real!, without(item))), `its own drawing of what floats, ${i}`);
    });
    if (!WATCHES.includes(kind)) continue;
    more(pictures(data, lane, undefined, true), pictures(data, lane, changed(real!, alone), true), 'the hero who stands on it');
  }
});

it.each([['calme', false, 3], ['calme', true, 2], ['vif', false, 2]] as const)('draws one paper dragon over all of its rows, with the same arrows in 2D and in 3D: %s, first time %s, %i rows', (pace, gentle, rows) => {
  const data = WORLDS.find(({ id }) => id === 'marche')!;
  for (let seed = 1; seed <= 6; seed++) {
    const lanes = makeTrap(createRandom(seed), 'parades', { pace, haste: 1, level: 0, gentle });
    expect(lanes).toHaveLength(rows);
    const world = createWorld(createRandom(3), pace, data.course);
    ensureRows(world, 60);
    for (let i = HERE - 2; i < HERE + 12; i++) world.rows[i] = { ...world.rows[1], kind: 'meadow', blocks: Array(9).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: undefined } as (typeof world.rows)[number];
    lanes.forEach((lane, i) => (world.rows[HERE + 1 + i] = lane));
    world.hog.row = HERE;
    const { solid, flat } = data.obstacles.parades!;
    type Arrow = { index: number; x: number; way: number; color: string };
    const arrows: Record<(typeof VIEWS)[number], Arrow[]> = { solid: [], flat: [] };
    /** From the near side of its first row to the far side of its last one. In metres, then in pixels. */
    const deep: number[] = [];
    const paper: { left: number; right: number; near: number; far: number }[] = [];
    const down: number[] = [];
    let [near, far] = [0, 0];
    const shown = {
      ...data,
      obstacles: {
        ...data.obstacles,
        parades: {
          solid: (row: Solid) => {
            const box: Solid['r3']['box'] = (...values) => {
              const [x, , z, wide, high, long, color] = values;
              if (high === 0.01) {
                const last = arrows.solid.at(-1);
                if (last?.index === row.index) last.way = Math.sign(x - last.x);
                else arrows.solid.push({ index: row.index, x, way: 0, color: JSON.stringify(color) });
              } else if (high > 0.1) {
                deep.push(z - long / 2, z + long / 2);
                if (high === 1) paper.push({ left: x - wide / 2, right: x + wide / 2, near: z + long / 2, far: z - long / 2 });
              }
              return row.r3.box(...values);
            };
            // The view gives its own row to what draws a body: here it gets this one.
            const r3: Solid['r3'] = new Proxy(row.r3, {
              get(target, prop) {
                const value = Reflect.get(target, prop);
                return prop === 'box' ? box : typeof value === 'function' ? value.bind(target) : value;
              },
            });
            const mine: Solid = { ...row, r3, items: (draw) => row.items(draw && ((_, ...rest) => draw(mine, ...rest))) };
            solid(mine);
          },
          flat: (row: Flat) => {
            if (row.index === HERE + 1) near = row.y;
            if (row.index === HERE + rows) far = row.y - row.tools.ROW_DEPTH;
            const rect: Flat['r']['rect'] = (...values) => {
              down.push(values[1], values[1] + values[3]);
              return row.r.rect(...values);
            };
            const drawArrow: Flat['tools']['drawArrow'] = (r, x, y, way, color) => {
              arrows.flat.push({ index: row.index, x: x / row.tools.CELL - row.tools.screenX(0) / row.tools.CELL, way: way === 'right' ? 1 : -1, color: JSON.stringify(color) });
              row.tools.drawArrow(r, x, y, way, color);
            };
            const mine: Flat = { ...row, r: Object.assign(Object.create(row.r), { rect }), tools: { ...row.tools, drawArrow }, items: (draw) => row.items(draw && ((_, ...rest) => draw(mine, ...rest))) };
            flat(mine);
          },
        },
      },
    };
    const stage = createStage(world, () => 'herisson');
    const inSpace = createView3D(world, { data: shown, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage, texts: fr, record: 0 });
    const onPaper = createFlatView(world, { data: shown, hero: () => 'herisson', hat: () => null, trail: () => null, stage, texts: fr, record: 0, portraits: createPortraits() });
    for (let i = 0; i < 60; i++) inSpace.follow(0.1);
    /** Each view has colours of its own. */
    const colors = new Set<string>();
    let bodies = 0;
    for (let step = 0; step < 24; step++) {
      world.time = 100 + (step * lanes[0].trap!.period) / 24;
      for (const list of [arrows.solid, arrows.flat, deep, paper, down]) list.length = 0;
      createRecordingRenderer3D(module.meta.view).record({ render3d: inSpace.draw } as unknown as GameInstance);
      onPaper.draw(createRecordingRenderer(module.meta.view), HERE, null);
      const order = (list: Arrow[]) => [...list].sort((a, b) => a.index - b.index).map(({ index, x, way }) => [index, x.toFixed(3), way]);
      expect(arrows.solid.map(({ index }) => index).sort()).toEqual(lanes.map((_, i) => HERE + 1 + i));
      expect(order(arrows.solid)).toEqual(order(arrows.flat));
      for (const { way } of arrows.solid) expect(way).toBe(lanes[0].trap!.way);
      colors.add(new Set([arrows.solid, arrows.flat].map((list) => new Set(list.map(({ color }) => color)).size).concat(1)).size === 1 ? `${arrows.solid[0].color} ${arrows.flat[0].color}` : 'not alike');
      if (!paper.length) continue;
      bodies += paper.length;
      // Every body closes all of its rows, and no paper hangs over the ground before them or behind them.
      for (const body of paper) {
        expect(body.near).toBeCloseTo(-(HERE + 1) + 0.5, 1);
        expect(body.far).toBeCloseTo(-(HERE + rows) - 0.5, 1);
        const item = lanes[0].items.find((one) => [-1, 0, 1].some((turn) => Math.abs(itemX(lanes[0], one, world.time) + turn * lanes[0].loop - (body.left + body.right) / 2) < 0.01));
        expect(item?.size).toBeCloseTo(body.right - body.left, 3);
      }
      expect(Math.max(...deep)).toBeLessThan(-(HERE + 1) + 0.6);
      expect(Math.min(...deep)).toBeGreaterThan(-(HERE + rows) - 0.6);
      expect(Math.max(...down)).toBeLessThan(near + 4);
      expect(Math.min(...down)).toBeGreaterThan(far - 80);
      expect(Math.min(...down)).toBeLessThan(far);
    }
    // They light up together before it comes.
    expect(bodies).toBeGreaterThan(24);
    expect(colors.size).toBe(2);
    expect(colors).not.toContain('not alike');
  }
});

it('draws a thin block that cracks from the very step on, more and more, then only what is left of it, in 2D and in 3D', () => {
  const data = WORLDS.find(({ id }) => id === 'village')!;
  const world = createWorld(createRandom(5), 'vif', data.course);
  ensureRows(world, 400);
  // A copy: the river itself can be on the picture too.
  const lane = { ...world.rows.find((row): row is Lane => row.kind !== 'meadow' && row.trap?.kind === 'cracks')! };
  const trap = lane.trap!;
  const one = lane.items.find((item) => !isThick(trap, item))!;
  world.rows[HERE + 1] = lane;
  world.hog.row = HERE;
  world.time = 100;
  const stage = createStage(world, () => 'herisson');
  const solid = createView3D(world, { data, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage, texts: fr, record: 0 });
  const flat = createFlatView(world, { data, hero: () => 'herisson', hat: () => null, trail: () => null, stage, texts: fr, record: 0, portraits: createPortraits() });
  for (let i = 0; i < 60; i++) solid.follow(0.1);
  /** How many shapes there are, and how many whole sheets of ice. The hero does not move, so only the ice changes. */
  const look = (broken: number | null) => {
    lane.items = lane.items.map((item) => (item.at === one.at ? { ...item, dive: broken === null ? null : { period: 1e6, at: world.time - broken * trap.hot, under: 1e6 - trap.hot } } : item));
    const boxes = createRecordingRenderer3D(module.meta.view).record({ render3d: solid.draw } as unknown as GameInstance).shapes('box');
    const r = createRecordingRenderer(module.meta.view);
    flat.draw(r, HERE, null);
    return [boxes.length, boxes.filter(({ size }) => Math.abs(size[0] - 0.92) + Math.abs(size[1] - 0.08) < 1e-4).length, r.calls.length];
  };
  const whole = look(null);
  expect(whole[1]).toBeGreaterThan(0);
  const change = (broken: number) => look(broken).map((count, i) => count - whole[i]);
  // Three splinters and the first line, in the place of the glint: on the picture of the step itself.
  expect(change(0)).toEqual([3, 0, 3]);
  expect(change(0.5)).toEqual([7, 0, 7]);
  expect(change(0.95)).toEqual([11, 0, 11]);
  // Three bits on the water: no sheet, no shadow, no glint.
  expect(change(1)).toEqual([1, -1, 0]);
  expect(change(9)).toEqual([1, -1, 0]);
});
