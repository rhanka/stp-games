import { expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import { createRecordingRenderer, createTestContext, STEP } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { toldBy } from '../../shell/message';
import { placeWide } from '../../shell/placeBoard';
import { createRandom } from '../../core/random';
import { pickGround, project } from '../../gl3d/picking';
import { createHud } from './hud';
import { BONUSES, createRace } from './rules';
import { en, fr } from './texts';
import { createView3D } from './view3d';
import { createWheel } from './controls';
import module from './index';
import { FIELD_HEIGHT, layoutFor, padAt, PADS, VIEW } from './layout';
import { TRACK_IDS } from './tracks';

const screens = [[568, 320], [640, 360], [844, 390], [932, 430], [740, 360], [1280, 800], [1280, 720], [1024, 768]] as const;
const { meta } = module;
const create = (vue: string, circuit = 'potager') => module.create(createTestContext({ meta, seed: 15, options: { vue, circuit } }));
const stage = (width: number, height: number) =>
  placeWide({ width: width - 24, height: height - 24 }, VIEW.height, null, true, meta.wide!.paper);
const upright = { ...VIEW, wide: false, over: { left: 0, right: 0 } };

it('clears the page and the countdown with legible counters and two thumb clusters', () => {
  for (const [w, h] of screens) {
    const { shape, scale, message } = stage(w, h);
    const { width, height, over } = shape;
    const { boxes } = layoutFor(shape);
    const game = create('3d');
    game.fit!(shape);
    const r = createRecordingRenderer(shape);
    game.render(r);
    const [place, map, count] = r.calls.flatMap(call => {
      if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12);
      if (call.method !== 'rect') return [];
      const [x, y, width, height] = call.args;
      return [{ x, y, width, height }];
    });
    expect(map.y).toBeCloseTo(over.right + 8);
    expect(place.y).toBeCloseTo((h <= 430 ? over.right : over.left) + 8);
    expect(place.x > width / 2).toBe(h <= 430);
    expect(boxes[3].x < width / 2 && boxes[1].x > width / 2).toBe(true);
    boxes.forEach(({ x, y, width, height }, i) => {
      expect(Math.min(width, height) * scale).toBeGreaterThanOrEqual(44);
      expect(padAt(x + width / 2, y + height / 2, layoutFor(shape))).toBe(PADS[i]);
    });
    const all: Rect[] = [
      { x: 0, y: 0, width: 272 / scale, height: 108 / scale },
      { x: 0, y: message.top / scale, width: message.width! / scale, height: message.height / scale },
      { x: width - 104 / scale, y: 0, width: 104 / scale, height: over.right },
      place, map, count, ...boxes,
    ];
    for (const [i, a] of all.entries()) {
      expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y + a.height).toBeLessThanOrEqual(height);
      for (const b of all.slice(i + 1)) {
        expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
    }
  }
});

it('steers through the lower gap and lets the drift thumb slide back across the stage', () => {
  const layout = layoutFor(stage(740, 360).shape);
  const wheel = createWheel(() => layout);
  const y = layout.height - 48;
  const x = layout.width / 2;
  wheel.input({ type: 'pointer', phase: 'down', x: x - 32, y });
  wheel.input({ type: 'pointer', phase: 'move', x: x + 32, y });
  expect(wheel.steer).toBe(1);
  wheel.input({ type: 'pointer', phase: 'up', x, y });
  wheel.input({ type: 'pointer', phase: 'down', x: layout.boxes[1].x + 40, y });
  wheel.input({ type: 'pointer', phase: 'move', x, y });
  expect(wheel.drift).toBe(true);
  expect(wheel.steer).toBe(-1);
});

it('uses the full stage with the same vertical sight in both chase cameras', () => {
  for (const circuit of TRACK_IDS) for (const reducedMotion of [false, true]) {
    const game = create('3d', circuit);
    const before = createRecordingRenderer3D({ ...VIEW, reducedMotion }).record(game).camera!.views[0];
    const vertical = before.projection[5];
    const view = [...before.view];
    for (const [w, h] of screens) {
      const { shape } = stage(w, h);
      game.fit!(shape);
      const scene = createRecordingRenderer3D({ ...shape, reducedMotion }).record(game);
      const eye = scene.camera!.views[0];
      expect(eye.area).toEqual({ x: 0, y: 0, width: shape.width, height: shape.height });
      expect(eye.projection[0]).toBeCloseTo(vertical * shape.height / shape.width, 5);
      expect(eye.projection[5]).toBe(vertical);
      expect([...eye.view]).toEqual(view);
      const tiles = scene.shapes('box').filter(box => box.size[0] === 10 && box.size[2] === 10);
      for (const x of [0, shape.width]) for (const y of [shape.height / 3, shape.height]) {
        const point: [number, number, number] = [0, 0, 0];
        expect(pickGround(scene.camera!, x, y, point)).toBe(true);
        expect(tiles.some(({ position: [tx, , tz] }) => Math.abs(tx - point[0]) <= 5 && Math.abs(tz - point[2]) <= 5)).toBe(true);
      }
      expect(scene.stats().drawCalls).toBeLessThanOrEqual(40);
      expect(scene.stats().triangles).toBeLessThanOrEqual(60_000);
    }
  }
});

it('keeps the central driving field clear and scales the top-down road by height', () => {
  for (const vue of ['2d', '3d']) {
    const game = create(vue);
    const road = (box: typeof VIEW) => {
      const r = createRecordingRenderer(box);
      game.render(r);
      return r.calls.flatMap(call => call.method === 'poly' ? [call.args[0]] : []);
    };
    const start = road(VIEW)[0];
    for (const [w, h] of screens) {
      const { shape } = stage(w, h);
      game.fit!(shape);
      const [left, top, right, , , bottom] = game.field!();
      expect((right - left) * (bottom - top) / (shape.width * shape.height)).toBeGreaterThanOrEqual(0.45);
      if (vue === '3d') continue;
      const zoom = shape.height / FIELD_HEIGHT;
      const expected = start.map((v, i) => i % 2 ? v * zoom : shape.width / 2 + (v - VIEW.width / 2) * zoom);
      expect(road(shape).some(poly => expected.every((v, i) => Math.abs(poly[i] - v) < 0.001))).toBe(true);
    }
  }
});

it('plays the same seeded round step by step and restores every upright drawing call', () => {
  for (const vue of ['2d', '3d']) {
    const a = create(vue);
    const b = create(vue);
    const picture = (game: typeof a) => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      const scene = game.render3d && createRecordingRenderer3D(VIEW).record(game);
      return JSON.stringify([r.calls, scene?.shapes(), scene?.camera?.views]);
    };
    const { shape } = stage(740, 360);
    b.fit!(shape);
    for (let step = 0; step < 180 / STEP && !a.outcome.value; step++) {
      for (const game of [a, b]) {
        if (step % 180 === 0) game.input({ type: 'action', action: 'primary', phase: 'down' });
        if (step % 180 === 15) game.input({ type: 'action', action: 'primary', phase: 'up' });
        game.update(STEP);
      }
      expect([b.status.value, b.tension?.value, b.outcome.value]).toEqual([a.status.value, a.tension?.value, a.outcome.value]);
      if (step % 600 === 0 || a.outcome.value) {
        b.render(createRecordingRenderer(shape));
        if (b.render3d) {
          const stats = createRecordingRenderer3D(shape).record(b).stats();
          expect(stats.drawCalls).toBeLessThanOrEqual(40);
          expect(stats.triangles).toBeLessThanOrEqual(60_000);
        }
        b.fit!(upright);
        expect(picture(b)).toBe(picture(a));
        b.fit!(shape);
      }
    }
    expect(a.outcome.value).not.toBeNull();
  }
});

it('keeps the road within budget along every bend on a long phone', () => {
  const { shape } = stage(932, 430);
  for (const circuit of TRACK_IDS) {
    const race = createRace(createRandom(15), circuit, 'facile', 'loir');
    const view = createView3D(race, fr);
    view.fit(layoutFor(shape));
    const { x, z, heading, count } = race.track;
    for (let i = 0; i < count; i += 6) {
      const eye = { x: x[i], z: z[i], yaw: heading[i], turn: 0 };
      for (const reducedMotion of [false, true]) {
        const r = createRecordingRenderer3D({ ...shape, reducedMotion });
        r.record({ render3d: scene => view.draw(scene, eye, eye, 0) });
        expect(r.stats().drawCalls).toBeLessThanOrEqual(40);
        expect(r.stats().triangles).toBeLessThanOrEqual(60_000);
      }
    }
  }
});

it('keeps both thumbs independent in either order and forgets old coordinates', () => {
  expect(meta.fingers).toBe(2);
  for (const shape of [upright, stage(568, 320).shape]) for (const id of [0, 1] as const) {
    const layout = layoutFor(shape);
    const wheel = createWheel(() => layout);
    const [left, drift, bonus, right] = layout.boxes;
    const touch = (box: Rect, finger: 0 | 1, phase: 'down' | 'move' | 'up', dx = 0) =>
      wheel.input({ type: 'pointer', phase, finger, x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 });
    const other = id === 0 ? 1 : 0;
    if (id === 0) touch(left, id, 'down');
    touch(drift, other, 'down');
    if (id === 1) touch(left, id, 'down');
    touch(left, id, 'move', 6 * layout.pixel);
    expect(wheel).toMatchObject({ steer: -1, drift: true });
    touch(drift, other, 'up');
    touch(bonus, other, 'down');
    touch(bonus, other, 'up');
    wheel.step(STEP);
    expect(wheel).toMatchObject({ steer: -1, bonus: true });
    wheel.step(STEP);
    expect(wheel.bonus).toBe(false);
    wheel.release();
    touch(left, id, 'move', 90);
    expect(wheel).toMatchObject({ steer: 0, drift: false });
    touch(bonus, id, 'down');
    touch(left, id, 'move');
    expect(wheel.steer).toBe(-1);
    if (shape.wide) {
      for (const box of [right, drift, bonus]) {
        expect(padAt(box.x + box.width / 2, box.y - 4 * layout.pixel, layout)).toBe(PADS[layout.boxes.indexOf(box)]);
      }
      expect(padAt(right.x - 2, right.y, layout)).toBe('right');
    }
  }
});

it('fits both languages through the countdown, each bonus, arrival and podium', () => {
  for (const texts of [fr, en]) for (const [w, h] of screens) {
    const { shape, scale, message } = stage(w, h);
    const layout = layoutFor(shape);
    const race = createRace(createRandom(15), 'potager', 'facile', 'loir');
    const hud = createHud(race, texts);
    const player = race.karts[0];
    const draw = (cheer = 0) => {
      const r = createRecordingRenderer(shape);
      hud.draw(r, createWheel().pressed, cheer, layout);
      for (const call of r.calls) {
        if (call.method !== 'text') continue;
        const [value, x, y, size, , options] = call.args;
        const width = r.measureText(value, size, options);
        const left = options?.align === 'left' ? x : x - width / 2;
        const top = y - size / 2;
        expect(size * scale).toBeGreaterThanOrEqual(12);
        expect(Math.min(left, top, shape.width - left - width, shape.height - y - size / 2)).toBeGreaterThanOrEqual(0);
        expect(left * scale > 272 || top * scale > 108).toBe(true);
        expect(left * scale > message.width! || top > shape.over.left || (y + size / 2) * scale < message.top).toBe(true);
        expect(top > shape.over.right || (shape.width - left - width) * scale > 48).toBe(true);
        if (y > layout.boxes[0].y && (race.phase === 'race' || race.phase === 'countdown')) {
          const box = layout.boxes[value === texts.drift ? 1 : 2];
          expect(width + 6).toBeLessThanOrEqual(box.width);
          expect(top).toBeGreaterThan(box.y + box.height / 2 + 5);
        }
      }
      if (race.phase === 'race' && race.clock === 0) {
        const panel = r.calls.filter(call => call.method === 'rect')[2];
        const [x, y, width] = panel.args;
        expect(y * scale).toBeGreaterThan(108);
        expect(x * scale).toBeGreaterThan(message.width!);
        expect(x + width).toBeLessThan(layout.place.x > shape.width / 2 ? layout.place.x : layout.map.x);
      }
      return r.texts();
    };
    for (const n of [3, 2, 1]) {
      race.clock = -n;
      expect(draw()).toContain(String(n));
    }
    race.phase = 'race';
    race.clock = 0;
    expect(draw()).toContain(texts.go);
    race.clock = 2;
    for (const [i, bonus] of BONUSES.entries()) {
      player.rank = i + 1;
      player.laps = i % 3;
      player.bonus = bonus;
      expect(draw()).toContain(texts.bonuses[bonus][0]);
    }
    race.phase = 'arrival';
    expect(draw()).toContain(texts.timeUp);
    player.finish = 60;
    expect(draw()).toContain(texts.arrived(texts.rank(player.rank)));
    race.phase = 'podium';
    expect(draw()).toContain(texts.podium);
    expect(draw(1)).toContain(texts.hooray);
    race.phase = 'over';
    expect(draw()).toContain(texts.podium);
    const view = createView3D(race, texts);
    view.fit(layout);
    const eye = { x: 0, z: 0, yaw: 0, turn: 0 };
    const camera = createRecordingRenderer3D(shape).record({ render3d: r => view.draw(r, eye, eye, 0) }).camera!;
    const projection = camera.views[0].projection;
    expect(projection[0]).toBeCloseTo(projection[5] * shape.height / shape.width, 5);
    for (const x of [-1.75, 1.75]) {
      const point: [number, number, number] = [0, 0, 0];
      expect(project(camera, x, 0, 5.2, point)).toBe(true);
      expect(point[1]).toBeLessThan(464);
    }
  }
});

it('keeps lap and rank audible while the page shows the hint between notices', () => {
  const game = create('2d');
  game.fit!(stage(1280, 800).shape);
  for (let i = 0; i < 10 / STEP && !game.written?.value; i++) game.update(STEP);
  expect(game.status.value).toContain('Tour');
  expect(toldBy(game)).toMatchObject({ status: '', hint: expect.stringMatching(/tourner/) });
});

it('submits fewer roadside shapes at each lower quality level', () => {
  const game = create('3d');
  const { shape } = stage(932, 430);
  game.fit!(shape);
  let previous = Infinity;
  for (const level of ['high', 'medium', 'low', 'plain'] as const) {
    const count = createRecordingRenderer3D({ ...shape, level }).record(game).shapes().length;
    expect(count).toBeLessThan(previous);
    previous = count;
  }
});
