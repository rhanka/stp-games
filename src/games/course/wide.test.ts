import { expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import { createRecordingRenderer, createTestContext, STEP } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeWide } from '../../shell/placeBoard';
import { createWheel } from './controls';
import module from './index';
import { FIELD_HEIGHT, layoutFor, padAt, PADS, VIEW } from './layout';
import { TRACK_IDS } from './tracks';

const screens = [[740, 360], [1280, 800], [1280, 720], [1024, 768]] as const;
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
    expect(place.y).toBeCloseTo((w === 740 ? over.right : over.left) + 8);
    expect(place.x > width / 2).toBe(w === 740);
    expect(boxes[3].x < width / 2 && boxes[1].x > width / 2).toBe(true);
    boxes.forEach(({ x, y, width, height }, i) => {
      expect(Math.min(width, height) * scale).toBeGreaterThanOrEqual(44);
      expect(padAt(x + width / 2, y + height / 2, layoutFor(shape))).toBe(PADS[i]);
    });
    const all: Rect[] = [
      { x: 0, y: 0, width: Math.max(272, message.width!) / scale, height: over.left },
      { x: width - 104 / scale, y: 0, width: 104 / scale, height: over.right },
      place, map, count, ...boxes,
    ];
    for (const [i, a] of all.entries()) {
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y + a.height).toBeLessThanOrEqual(height);
      for (const b of all.slice(i + 1)) {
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
  wheel.input({ type: 'pointer', phase: 'down', x: x - 30, y });
  wheel.input({ type: 'pointer', phase: 'move', x: x + 30, y });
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
      expect(eye.projection[5]).toBe(vertical);
      expect([...eye.view]).toEqual(view);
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
