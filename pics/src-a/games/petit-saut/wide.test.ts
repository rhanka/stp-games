// The round and the camp on a screen held flat. What a player sees in time must stay that of a phone held upright: docs/WIDE_SCREENS.md.
import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { pickGround, project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { placeWide } from '../../shell/placeBoard';
import { FIELD_HEIGHT, isOnChoose, layoutFor, PAD, padAt, padButton, UPRIGHT, VIEW } from './layout';
import { progress } from './progress';
import { COLUMNS } from './rules';
import { BANK, FOV, halfWidth, LONG_FOV, MIDDLE, rowsIn, uprightSight, wideSight } from './sight';
import { module } from './testing';
import { WORLDS } from './worlds';

/** The stage of a tablet of 1280 x 800, 1280 x 720 and 1024 x 768, then of a phone, held flat. */
const STAGES = [[1256, 776], [1256, 696], [1000, 744], [616, 336]] as const;
const TABLETS = STAGES.slice(0, 3);
const shapeOf = ([width, height]: readonly [number, number]) => placeWide({ width, height }, module.meta.wide!.height).shape;

function open(options: Record<string, string> = {}, seed = 3) {
  progress.introduced = true;
  return module.create(createTestContext({ meta: module.meta, options, seed }));
}

it.each(STAGES.flatMap((stage) => [FOV, LONG_FOV].map((fov) => [...stage, fov] as const)))('shows as many rows ahead as a phone held upright, and no sooner what comes from the sides: %i x %i, %f', (across, down, fov) => {
  const { width, height } = shapeOf([across, down]);
  const UP = uprightSight(VIEW.width, FIELD_HEIGHT, fov);
  const sight = wideSight(width, height, rowsIn(UP).ahead, 106, fov);
  const upright = rowsIn(UP);
  const wide = rowsIn(sight);
  expect(wide.ahead).toBeCloseTo(upright.ahead, 6);
  expect(wide.behind).toBeGreaterThan(1.5);
  // The land hides what is further than `BANK`. On the rows of the next hops, a phone shows as much on the side where the hero is, a hand's breadth apart.
  for (const row of [0, 1, 2, 3]) {
    for (const column of [0, MIDDLE, COLUMNS - 1]) {
      const aside = 0.09 * Math.abs(column - MIDDLE);
      expect(BANK, `row ${row}, column ${column}`).toBeLessThanOrEqual(halfWidth(UP, row) + aside + 0.4);
    }
  }
  // Every column is in the box, on all the rows.
  expect(halfWidth(sight, -wide.behind)).toBeGreaterThan(COLUMNS / 2 + 0.2);
});

it('is the same round whatever the shape of the screen', () => {
  const play = (stages: readonly (readonly [number, number])[]) => {
    const game = open({ rythme: 'vif' });
    const told: string[] = [];
    for (let turn = 0; turn < 24 && !game.outcome.value; turn++) {
      if (stages.length > 0) game.fit!(shapeOf(stages[turn % stages.length]));
      press(game, turn % 5 === 3 ? 'left' : 'up');
      advance(game, 0.55);
      told.push(`${game.status.value} ${game.score.value}`);
    }
    return told;
  };
  expect(play(STAGES)).toEqual(play([]));
});

it.each(TABLETS)('has buttons of 44 px at least, off the path and away from the pieces of the page: %i x %i', (...stage) => {
  const shape = shapeOf(stage);
  const layout = layoutFor(shape);
  const px = stage[1] / shape.height;
  const game = open();
  game.fit!(shape);
  // The left side of the path, from its top to its foot.
  const [farX, , , , , , nearX] = game.field!();
  for (const direction of PAD) {
    const { x, y, width, height } = padButton(direction, layout);
    expect(Math.min(width, height) * px).toBeGreaterThanOrEqual(44);
    expect(padAt(x + width / 2, y + height / 2, layout)).toBe(direction);
    for (const [cx, cy] of [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]) {
      expect(cx >= 0 && cx <= shape.width && cy >= 0 && cy <= shape.height).toBe(true);
      expect(padAt(cx, cy, layout)).toBe(direction);
      const edge = farX + ((nearX - farX) * cy) / shape.height;
      // Beside the hero, off the path; behind it, over less than a quarter of the last column.
      const over = Math.min(cx, shape.width - cx) - edge;
      expect(over, direction).toBeLessThan(direction === 'down' || direction === 'up' ? 0 : (shape.width - 2 * edge) / COLUMNS / 4);
    }
  }
  expect(padAt(shape.width / 2, shape.height - 10, layout)).toBeNull();
  expect(layout.choose.y).toBeGreaterThanOrEqual(shape.over.right);
  expect(layout.buttons[1].y).toBeGreaterThan(shape.over.left);
});

it.each([...STAGES, [716, 336]] as const)('opens the camp with 44 px at least, and never over an arrow: %i x %i', (...stage) => {
  // The page has its button for the help in the corner.
  const { shape } = placeWide({ width: stage[0], height: stage[1] }, module.meta.wide!.height, { width: 48, height: 48 });
  const layout = layoutFor(shape);
  const px = stage[1] / shape.height;
  const { x, width } = layout.choose;
  const middle = x + width / 2;
  const heights = Array.from({ length: Math.ceil(shape.height) }, (_, y) => y).filter((y) => isOnChoose(layout, middle, y));
  expect((heights.at(-1)! - heights[0]) * px).toBeGreaterThanOrEqual(44);
  expect(width * px).toBeGreaterThanOrEqual(44);
  expect(20 * px).toBeGreaterThanOrEqual(12);
  expect(heights[0]).toBeGreaterThanOrEqual(shape.over.right);
  for (const y of heights) for (const at of [x, middle, x + width]) expect(padAt(at, y, layout)).toBeNull();
});

it.each(['2d', '3d'])('hops where the finger says on a wide box in %s', (vue) => {
  for (const stage of STAGES) {
    const shape = shapeOf(stage);
    for (const direction of ['left', 'right', 'up'] as const) {
      const [byFinger, byKey] = [open({ vue }), open({ vue })];
      byFinger.fit!(shape);
      const { x, y, width, height } = padButton(direction, layoutFor(shape));
      tap(byFinger, x + width / 2, y + height / 2);
      press(byKey, direction);
      for (const game of [byFinger, byKey]) advance(game, 0.4);
      const [a, b] = [byFinger, byKey].map((game) => {
        const r = createRecordingRenderer(shape);
        game.render(r);
        return [game.status.value, game.score.value];
      });
      expect(a).toEqual(b);
    }
    // Anywhere else, a tap goes ahead.
    const game = open({ vue });
    game.fit!(shape);
    tap(game, shape.width / 2, shape.height / 2);
    advance(game, 0.4);
    expect(game.score.value).toBe(1);
  }
});

it('opens the camp, goes through it and leaves it with a finger on a wide box', () => {
  for (const vue of ['2d', '3d']) {
    const shape = shapeOf(STAGES[0]);
    const { choose, camp } = layoutFor(shape);
    const game = open({ vue });
    game.fit!(shape);
    tap(game, choose.x + choose.width / 2, choose.y + choose.height / 2);
    const first = game.status.value;
    // The hero at the right of the one in front, as far as the edge of the screen.
    tap(game, shape.width - 120, 300);
    expect(game.status.value).not.toBe(first);
    tap(game, 120, 300);
    expect(game.status.value).toBe(first);
    tap(game, camp.left + 180 * camp.zoom, camp.top + 438 * camp.zoom);
    advance(game, 0.1);
    press(game, 'up');
    advance(game, 0.4);
    expect(game.score.value).toBe(1);
  }
});

it.each(TABLETS)('writes nothing under 12 px, and draws every world within the budget: %i x %i', (...stage) => {
  const shape = shapeOf(stage);
  const px = stage[1] / shape.height;
  for (const { id } of WORLDS) {
    for (const [vue, jeu] of [['2d', 'balade'], ['3d', 'balade'], ['3d', 'geant']]) {
      const game = open({ vue, jeu, monde: id });
      game.fit!(shape);
      for (let turn = 0; turn < 10 && !game.outcome.value; turn++) {
        const r = createRecordingRenderer(shape);
        game.render(r);
        for (const { method, args } of r.calls) if (method === 'text') expect((args[3] as number) * px, String(args[0])).toBeGreaterThanOrEqual(12);
        if (vue === '3d') {
          const { drawCalls, triangles } = createRecordingRenderer3D(shape).record(game).stats();
          expect(drawCalls).toBeLessThanOrEqual(40);
          expect(triangles, `${id}, ${jeu}, turn ${turn}`).toBeLessThanOrEqual(60_000);
        }
        press(game, 'up');
        advance(game, 0.5);
      }
    }
  }
});

it('puts its buttons away on a wide box once the round is over: the page of the end leaves their place open', () => {
  const shape = shapeOf(STAGES[0]);
  for (const vue of ['2d', '3d']) {
    const game = open({ vue, rythme: 'vif' });
    game.fit!(shape);
    // One of the two pieces that no other thing has the size of.
    const buttons = () => {
      const r = createRecordingRenderer(shape);
      game.render(r);
      const { width } = padButton('up', layoutFor(shape));
      return r.calls.filter(({ method, args }) => method === 'rect' && args[2] === width).length;
    };
    expect(buttons()).toBeGreaterThan(0);
    for (let turn = 0; turn < 400 && !game.outcome.value; turn++) {
      if (turn < 2) press(game, 'up');
      advance(game, 0.5);
    }
    expect(game.outcome.value).not.toBeNull();
    expect(buttons()).toBe(0);
  }
});

it('draws less scenery at the sides for a slow device, and always the same path', () => {
  const shape = shapeOf(STAGES[0]);
  for (const { id } of WORLDS) {
    const [high, medium, low, plain] = (['high', 'medium', 'low', 'plain'] as const).map((level) => {
      const game = open({ vue: '3d', monde: id });
      game.fit!(shape);
      const scene = createRecordingRenderer3D({ ...shape, level }).record(game);
      const { camera } = scene;
      const at: MutableVec3 = [0, 0, 0];
      project(camera!, MIDDLE + 1, 0, -3, at);
      return { triangles: scene.stats().triangles, at };
    });
    expect(medium.triangles, id).toBeLessThan(high.triangles * 0.9);
    // The whole picture is lighter since the long lens, by more than what a slow device leaves out: the share is smaller, and the number has its own limit.
    expect(low.triangles, id).toBeLessThan(high.triangles * 0.78);
    expect(low.triangles, id).toBeLessThan(26_000);
    expect(plain).toEqual(low);
    expect(low.at).toEqual(high.at);
  }
});

it('keeps the scenery that is seen when the device gets slower during a round: only the rows that come have less', () => {
  const shape = shapeOf(STAGES[0]);
  const game = open({ vue: '3d', rythme: 'calme' });
  game.fit!(shape);
  const drawn = (level: 'high' | 'low') => createRecordingRenderer3D({ ...shape, level }).record(game).shapes();
  const before = drawn('high');
  expect(drawn('low')).toEqual(before);
  const fresh = open({ vue: '3d', rythme: 'calme' });
  fresh.fit!(shape);
  expect(createRecordingRenderer3D({ ...shape, level: 'low' }).record(fresh).shapes().length).toBeLessThan(before.length);
  // Beyond the rows of that first picture, it is the scenery of a slow device.
  const SEEN = 14;
  for (const one of [game, fresh]) {
    for (let hop = 0; hop < 20; hop++) {
      const { value } = one.score;
      press(one, 'up');
      advance(one, 0.5);
      // Around what stands in the way.
      if (one.score.value === value) press(one, hop % 6 < 3 ? 'right' : 'left');
      advance(one, 0.3);
      createRecordingRenderer3D({ ...shape, level: 'low' }).record(one);
    }
  }
  const [last, same] = [game, fresh].map((one) => createRecordingRenderer3D({ ...shape, level: 'low' }).record(one).shapes().filter(({ position }) => position[2] < -SEEN - 0.6));
  expect(game.score.value).toBeGreaterThan(8);
  expect(last.length).toBeGreaterThan(50);
  expect(last).toEqual(same);
});

it('fills a wide box with land up to its four corners', () => {
  for (const stage of TABLETS) {
    const shape = shapeOf(stage);
    const game = open({ vue: '3d' });
    game.fit!(shape);
    const { camera } = createRecordingRenderer3D(shape).record(game);
    const at: MutableVec3 = [0, 0, 0];
    // The row at the foot of the picture, and the hero in the middle of it.
    expect(pickGround(camera!, shape.width / 2, shape.height - 1, at)).toBe(true);
    expect(-at[2]).toBeLessThan(-1.5);
    project(camera!, MIDDLE, 0, 0, at);
    expect(at[0]).toBeCloseTo(shape.width / 2, 0);
    expect(at[1] / shape.height).toBeGreaterThan(0.7);
    expect(at[1] / shape.height).toBeLessThan(0.85);
  }
  expect(layoutFor({ ...VIEW, wide: false, over: { left: 0, right: 0 } })).toBe(UPRIGHT);
});
