import { expect, it, vi } from 'vitest';
import { testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { SceneRenderer } from '../../gl3d/renderer';
import { fakeContext, VIEW } from '../../gl3d/testContext';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { Pen } from './kit';
import { compile } from './physics';
import type { TableView } from './scenes/types';
import { tablePreviews } from './SelectionStage';
import belle from './parts/belle-au-bois-dormant';
import hansel from './parts/hansel-et-gretel';
import jack from './parts/jack-et-le-haricot';
import oz from './parts/magicien-d-oz';
import momotaro from './parts/momotaro';
import theseus from './parts/thesee-et-le-minotaure';
import island from './parts/ile-au-tresor';
import jungle from './parts/livre-de-la-jungle';
import nights from './parts/mille-et-une-nuits';
import worlds from './parts/neuf-mondes';
import odyssey from './parts/odyssee';
import world from './parts/tour-du-monde';
import leagues from './parts/vingt-mille-lieues';

const tables = [island, leagues, world, odyssey, worlds, nights, jungle, hansel, belle, theseus, momotaro, jack, oz];
const camera = createPerspectiveCamera(VIEW, { target: [0, -1, 0], distance: 40, pitch: 0.6, fov: 0.47 });

class MeasuredRenderer extends SceneRenderer {
  get batches() { return this.scene.batches.length; }
}

it('keeps buffers, vertex arrays and batches level over four more return trips past every table', () => {
  const { gl, calls } = fakeContext();
  const renderer = new MeasuredRenderer(gl as unknown as WebGL2RenderingContext, { view: VIEW, theme: testTheme, reducedMotion: true });
  const draw = tablePreviews(index => tables[index]);
  const buffers = new Set();
  const arrays = new Set();
  let traced = 0;
  function counts() {
    for (; traced < calls.length; traced++) {
      const { name, made, args } = calls[traced];
      if (name === 'createBuffer') buffers.add(made);
      if (name === 'deleteBuffer') buffers.delete(args[0]);
      if (name === 'createVertexArray') arrays.add(made);
      if (name === 'deleteVertexArray') arrays.delete(args[0]);
    }
    return { buffers: buffers.size, arrays: arrays.size, batches: renderer.batches };
  }
  const outward = tables.flatMap((_, i) => i ? [i - 0.4, i] : [0]);
  const trip = outward.concat(outward.slice(0, -1).reverse());
  function drawTrip() {
    return trip.map(at => {
      for (let frame = 0; frame < 3; frame++) renderer.record(r => {
        draw(r, { at, settled: Math.round(at), now: 0, camera, direction: 1, spacing: 13, yaw: -0.22 });
      }, testTheme, true);
      return counts();
    });
  }

  const baseline = drawTrip();
  expect(Math.max(...baseline.map(({ batches }) => batches))).toBeGreaterThan(30);
  expect(Math.max(...baseline.map(({ buffers }) => buffers))).toBeGreaterThan(30);
  expect(Math.max(...baseline.map(({ arrays }) => arrays))).toBeGreaterThan(20);
  // Every trip is compared with the first one, count by count: a single thing left behind shows at once.
  for (let i = 0; i < 4; i++) expect(drawTrip()).toEqual(baseline);
  renderer.dispose();
  expect(counts()).toMatchObject({ buffers: 0, arrays: 0 });
}, 60_000);

it('keeps the quay and slope on the round scenery, outside the cabinet preview', () => {
  const renderer = new RecordingRenderer3D();
  const pen = new Pen(renderer);
  const translate = vi.spyOn(pen, 'at');
  const scenery = world.scene(compile(world.table, 'classic'));
  const places = () => translate.mock.calls.map(([x, , z]) => [x, z]);
  const outside = [[-6.5, 0.2], [6.85, 0.6], [-6.6, 5.05], [7, 5]];
  renderer.begin(camera);
  scenery.still(pen);
  expect(places()).toEqual(expect.arrayContaining(outside));
  translate.mockClear();
  renderer.begin(camera);
  scenery.still(pen, false);
  for (const prop of outside) expect(places()).not.toContainEqual(prop);
});

it.each([
  [2, world, ['sledge', 'trunk', 'ship'], 'engine'],
  [3, odyssey, ['dolphin'], 'ship'],
] as const)('draws table %i with its feet on the floor and without its outside moving props', (at, part, outside, fixture) => {
  const renderer = new RecordingRenderer3D({ reducedMotion: true });
  const still = vi.spyOn(renderer, 'still');
  const draw = tablePreviews(index => index === at ? part : undefined);
  draw(renderer, { at, settled: at, now: 0, camera, direction: 1, spacing: 13, yaw: -0.22 });
  const names = still.mock.calls.map(([name]) => name);
  const prefix = `chooser-${part.table.id}-`;
  expect(names).toContain(prefix + fixture);
  for (const prop of outside) expect(names).not.toContain(prefix + prop);

  const boxes = renderer.shapes('box');
  const floor = boxes.find(({ size }) => size[0] === 200)!;
  const contact = floor.position[1] + floor.size[1] / 2;
  const feet = boxes.filter(({ size }) => Math.abs(size[0] - 0.78) < 0.0001 && Math.abs(size[1] - 0.15) < 0.0001);
  expect(feet).toHaveLength(12);
  for (const { position, size, scale } of feet) {
    expect(position[1] - size[1] * scale[1] / 2).toBeCloseTo(contact, 4);
  }
});

it.each([60, 30])('keeps cabinet pose and lamp levels continuous at %i fps through settling and reversal', fps => {
  const draw = tablePreviews(index => index === 0 ? island : undefined);
  const renderer = new RecordingRenderer3D();
  const rotate = vi.spyOn(renderer, 'rotateY');
  const translate = vi.spyOn(renderer, 'translate');
  const scale = vi.spyOn(renderer, 'scale');
  let lamp = 0;
  let lamps: number[] = [];
  const glow = renderer.glow.bind(renderer);
  vi.spyOn(renderer, 'glow').mockImplementation(amount => {
    lamp = amount;
    glow(amount);
  });
  const cylinder = renderer.cylinder.bind(renderer);
  vi.spyOn(renderer, 'cylinder').mockImplementation((...args) => {
    if (args[1] === 0.11 && args[3] === 0.19) lamps.push(lamp);
    cylinder(...args);
  });
  let previous: { angle: number; place: number; size: number; lamps: number[] } | undefined;
  let brightest = 0;
  let moving = false;
  const jump = { angle: 0, place: 0, size: 0, lamp: 0 };
  for (let frame = 0; frame <= fps * 2; frame++) {
    const now = frame * 1000 / fps;
    const at = Math.max(0, 0.15 - now * 0.0025, 0.28 - Math.abs(now - 755) * 0.0025);
    lamps = [];
    rotate.mockClear();
    translate.mockClear();
    scale.mockClear();
    moving = draw(renderer, { at, settled: now < 60 ? 1 : 0, now, camera, direction: 1, spacing: 13, yaw: -0.22 });
    // The neighbour is a placeholder, so each cabinet contributes one top-level transform.
    const sample = { angle: rotate.mock.calls[1][0], place: translate.mock.calls[2][0], size: scale.mock.calls[1][0], lamps };
    if (previous) {
      jump.angle = Math.max(jump.angle, Math.abs(sample.angle - previous.angle));
      jump.place = Math.max(jump.place, Math.abs(sample.place - previous.place));
      jump.size = Math.max(jump.size, Math.abs(sample.size - previous.size));
      sample.lamps.forEach((value, i) => { jump.lamp = Math.max(jump.lamp, Math.abs(value - previous!.lamps[i])); });
    }
    brightest = Math.max(brightest, ...lamps);
    previous = sample;
  }
  expect.soft(jump.angle, 'angle in radians').toBeLessThan(0.025);
  expect.soft(jump.place, 'horizontal position').toBeLessThan(1.1);
  expect.soft(jump.size, 'scale').toBeLessThan(0.016);
  expect.soft(jump.lamp, 'lamp brightness').toBeLessThan(0.23);
  expect(brightest).toBeGreaterThan(0.8);
  expect(moving).toBe(false);
});

it.each([60, 30])('blends the room per frame at %i fps through reversal, late loading and a direct choice', fps => {
  let loaded = false;
  const draw = tablePreviews(index => index === 0 ? island : index === 1 && loaded ? leagues : undefined);
  const renderer = new RecordingRenderer3D();
  vi.spyOn(renderer, 'still').mockImplementation(() => {});
  const box = vi.spyOn(renderer, 'box');
  const sample = (at: number, now: number) => {
    renderer.reset();
    box.mockClear();
    draw(renderer, { at, settled: Math.round(at), now, camera, direction: 1, spacing: 13, yaw: -0.22 });
    const { background, mood } = renderer.look!;
    const floor = box.mock.calls.find(([, , , width]) => width === 200)![6];
    return { wall: background!, key: mood!.key.color, floor, mood: mood! };
  };
  const first = sample(0, -1);
  let previous = first;
  let middle = first;
  for (let frame = 0; frame <= fps; frame++) {
    const now = frame * 1000 / fps;
    // Advance past halfway, reverse briefly, then jump directly to the destination.
    const at = now < 200 ? now / 250 : now < 300 ? 0.8 - (now - 200) / 300 : 1;
    loaded = now >= 100;
    const next = sample(at, now);
    expect(sample(at, now)).toEqual(next);
    for (const [field, limit] of [['wall', 0.026], ['floor', 0.015], ['key', 0.151]] as const) {
      for (const channel of [0, 1, 2] as const) {
        expect(Math.abs(next[field][channel] - previous[field][channel]), field).toBeLessThan(limit);
      }
    }
    expect(Math.abs((next.mood.haze?.density ?? 0) - (previous.mood.haze?.density ?? 0))).toBeLessThan(0.025);
    if (frame === Math.floor(fps * 0.42)) middle = next;
    previous = next;
  }
  expect(middle.wall).not.toEqual(first.wall);
  expect(middle.wall).not.toEqual(previous.wall);
  expect(previous.floor).not.toEqual(first.floor);
  const view: TableView = { time: 0, pace: 1, ball: () => undefined, balls: [], step: 0, since: Infinity, told: -1,
    dark: true, arcade: true, on: () => false, up: () => 0, age: () => Infinity, reached: () => Infinity,
    turns: () => 0, riding: () => undefined, left: () => 1 };
  const target = leagues.scene(compile(leagues.table, 'classic')).moodAt!(view);
  const { backdrop: _backdrop, ...light } = target;
  expect(previous.mood).toEqual(light);
  expect(previous.mood.haze?.density).toBeGreaterThan(0);
  renderer.reducedMotion = true;
  expect(sample(0, 1100)).toEqual(first);
  expect(sample(1, 1101)).toEqual(previous);
  renderer.level = 'plain';
  expect(sample(1, 1102)).toEqual(previous);
  expect(renderer.look?.fog?.far).toBeGreaterThan(renderer.look?.fog?.near ?? Infinity);
});

it.each([
  [4, worlds, ['horse', 'hoof'], 'anvil'],
  [6, jungle, ['monkey', 'monkeyArm'], 'kaaHead'],
  [7, hansel, ['roofL', 'roofR', 'duck'], 'nut'],
  [8, belle, ['grounds', 'sky 0'], 'horseHead'],
  [9, theseus, ['coast', 'dolphin'], 'ship'],
  [10, momotaro, ['banks', 'night'], 'leftPeach'],
  [11, jack, ['dayHills', 'eveningHills'], 'cow'],
  [12, oz, ['fieldDay', 'fieldEvening', 'cyclone', 'girlFarm'], 'bumper'],
] as const)('omits room figures from table %i and keeps its playfield models', (at, part, outside, fixture) => {
  const renderer = new RecordingRenderer3D({ reducedMotion: true });
  const still = vi.spyOn(renderer, 'still').mockImplementation(() => {});
  const draw = tablePreviews(index => index === at ? part : undefined);
  draw(renderer, { at, settled: at, now: 0, camera, direction: 1, spacing: 13, yaw: -0.22 });
  const names = still.mock.calls.map(([name]) => name);
  const prefix = `chooser-${part.table.id}-`;
  expect(names).toContain(prefix + fixture);
  for (const prop of outside) expect(names).not.toContain(prefix + prop);
});

it('keeps Sleeping Beauty’s terraces and dove perches in the chooser cabinet', () => {
  const renderer = new RecordingRenderer3D();
  renderer.begin(camera);
  const pen = new Pen(renderer);
  const place = vi.spyOn(pen, 'at');
  belle.scene(compile(belle.table, 'classic')).still(pen, false);
  const positions = place.mock.calls.map(([x, y, z]) => [x, y, z]);
  expect(positions).toContainEqual([-4.85, 0.31, -0.15]);
  expect(positions).toContainEqual([-1.08, 3.38, -1.34]);
  expect(positions).toContainEqual([1.08, 3.38, -1.34]);
});

it('fastens the shelf under the ship in the Theseus cabinet', () => {
  const renderer = new RecordingRenderer3D();
  renderer.begin(camera);
  const pen = new Pen(renderer);
  const box = vi.spyOn(pen, 'box');
  theseus.scene(compile(theseus.table, 'classic')).still(pen, false);
  const shelf = box.mock.calls.find(([x, y]) => x === 5.15 && y === -0.9);
  expect(shelf).toBeDefined();
  expect(shelf![2] + shelf![5] / 2).toBeGreaterThan(0);
});
