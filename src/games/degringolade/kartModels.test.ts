import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { withParts } from '../../core/parts';
import { advance, createTestContext, testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { MODEL_FLOATS, Scene } from '../../gl3d/scene';
import { addCircuit } from './circuits';
import game from './index';
import { kartModels } from './kartModels';
import { machineEffects } from './machineEffects';
import paris from './parts/paris';
import etoile from './parts/paris-etoile';
import opera from './parts/paris-opera';
import iles from './parts/paris-iles';
import montmartre from './parts/paris-montmartre';
import invalides from './parts/paris-invalides';
import plage from './parts/plage';
import { createRace, step } from './rules';
import { createShow, drawKart, drawShow } from './show';
import { LEVELS } from './state';
import { KART_MODELS, LATER } from './ways';
import { sceneStats } from '../../gl3d/testing';
import { sprintRace } from './testHands';

const grid = [
  { kart: 'comete', pilot: 'remi' }, { kart: 'lame', pilot: 'nox' },
  { kart: 'frelon', pilot: 'croc' }, { kart: 'bulldog', pilot: 'bison' },
  { kart: 'lame', pilot: 'moka' }, { kart: 'frelon', pilot: 'vesper' },
  { kart: 'bulldog', pilot: 'suie' }, { kart: 'comete', pilot: 'moka' },
] as const;
const tracker = { onLine: false };
const files = new URL('../../../public/', import.meta.url);
const requested: string[] = [];
let failCatalogue = true;
let releaseLow: () => void;
const lowGate = new Promise<void>(resolve => { releaseLow = resolve; });
async function fetchFile(url: string) {
  requested.push(url);
  if (failCatalogue && url.endsWith('models.json')) {
    failCatalogue = false;
    return new Response('', { status: 503 });
  }
  if (url.endsWith('flambee-low.car')) await lowGate;
  return new Response(new Uint8Array(await readFile(new URL(url, files))));
}
const scene = new Scene({ view: { width: 640, height: 360 }, theme: testTheme, reducedMotion: false, level: 'medium' });
const camera = createPerspectiveCamera(scene, { distance: 14 });
const start = () => createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: grid });
let early: ReturnType<typeof kartModels.race>;
const effects = LATER.machineEffects;

beforeAll(async () => {
  LATER.machineEffects = machineEffects;
  addCircuit(paris.circuit);
  vi.stubGlobal('location', { href: 'https://games.example/' });
  vi.stubGlobal('navigator', tracker);
  vi.stubGlobal('fetch', fetchFile);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1024, height: 1024 }));
  early = kartModels.race(grid, 0);
  expect(early(scene, 0)).toBeUndefined();
  kartModels.prepare('lame', scene);
  expect(requested).toEqual([]);
  tracker.onLine = true;
  let clock = Date.now() + 2_000;
  const now = vi.spyOn(Date, 'now').mockImplementation(() => clock);
  try {
    kartModels.prepare('lame', scene);
    await vi.waitFor(() => expect(failCatalogue).toBe(false));
    clock += 2_000;
    await vi.waitFor(() => {
      clock += 2_000;
      for (const { kart, pilot } of grid.slice(0, 4)) kartModels.prepare(kart, scene, pilot);
      expect(early(scene, 0)).toBeTypeOf('function');
    });
    const medium = early(scene, 0);
    scene.level = 'low';
    expect(early(scene, 0)).toBe(medium);
    releaseLow();
    await vi.waitFor(() => expect(early(scene, 0)).not.toBe(medium));
    await vi.waitFor(() => expect(grid.every((_, i) => early(scene, i))).toBe(true));
    scene.level = 'medium';
  } finally {
    now.mockRestore();
  }
});

afterAll(() => {
  LATER.machineEffects = effects;
  vi.unstubAllGlobals();
});

it('fits every rival, retries the catalogue and keeps the grid that started before downloads', () => {
  expect(grid.map((_, i) => Boolean(early(scene, i)))).toEqual(grid.map(() => true));
  expect(requested.filter(url => url.endsWith('models.json'))).toHaveLength(2);
  expect(requested.filter(url => url.endsWith('-color.webp'))).toHaveLength(1);
  expect(requested.some(url => url.endsWith('-high.car'))).toBe(false);
});

it.each(['low', 'medium'] as const)('renders both Sprint seats using the same %s meshes as Classic', async (level) => {
  const { race, track } = sprintRace(7);
  scene.level = level;
  kartModels.prepare('lame', scene, 'nox');
  const show = createShow(race, paris);
  const saved = KART_MODELS.peek();
  KART_MODELS.value = kartModels;
  const draw = (running = race) => {
    scene.begin(camera);
    drawShow(scene, show, running, track, 1, { x: -100, z: -100 });
    return scene.batches.filter(({ count, model }) => count && model?.joints).map(({ model }) => model);
  };
  try {
    await vi.waitFor(() => expect(draw()).toHaveLength(4)); // Body and glazing on both seats.
    const sprint = draw();
    expect(draw({ ...race, socks: undefined })).toEqual(sprint);
  } finally {
    KART_MODELS.value = saved;
  }
});

it.each([
  ['high', 35_000], ['medium', 20_000], ['low', 15_000], ['plain', 15_000],
] as const)('draws eight moving karts within the %s budget', (level, budget) => {
  scene.level = level;
  const peak = { triangles: 0, drawCalls: 0 };
  for (const seat of [0, 1, 2, 3]) {
    const race = start();
    const show = createShow(race, paris);
    const meshes = kartModels.race(race.karts, seat);
    for (const action of ['rest', 'slide 3', 'boost', 'landing'] as const) {
      scene.begin(camera);
      race.karts.forEach((kart, i) => {
        const pose = show.poses[i];
        Object.assign(pose, { action, age: 0.2, steer: 0.35, lean: 0.14, dive: 0.11, spin: 0.9 });
        pose.bounce.fill(0.025);
        if (action === 'boost') { pose.flame = 1; kart.boost = 1; }
        if (action === 'slide 3') { kart.slide = 1; kart.charge = 2.5; }
        scene.push();
        scene.translate(i % 2 * 3 - 1.5, 0, -Math.floor(i / 2) * 4);
        scene.halo(0, 0.06, 0.2, 3, [0, 0, 0, 0.3], true);
        drawKart(scene, kart, pose, 1.7, false, LEVELS.normal.top, i !== seat, meshes(scene, i));
        scene.pop();
      });
      const { triangles, drawCalls } = sceneStats(scene);
      peak.triangles = Math.max(peak.triangles, triangles);
      peak.drawCalls = Math.max(peak.drawCalls, drawCalls);
      const rig = scene.batches.find(({ count, model }) => count && model?.joints)?.model;
      expect(rig).toBeDefined();
      expect(rig!.indices.length / 3).toBeGreaterThan(850);
      expect(rig!.joints!.every(Number.isFinite)).toBe(true);
    }
  }
  console.info(level, peak);
  expect(peak.triangles).toBeLessThanOrEqual(budget);
  expect(peak.drawCalls).toBeLessThanOrEqual(15);
});

it('keeps the simulation identical when a leaning model with steering and suspension is drawn', () => {
  scene.level = 'medium';
  const race = start();
  const reference = start();
  const show = createShow(race, paris);
  const [kart] = race.karts;
  const [pose] = show.poses;
  const mesh = kartModels.race(race.karts, 0)(scene, 0);
  const commands = grid.map(() => null);
  const frame = () => {
    scene.begin(camera);
    drawKart(scene, kart, pose, 0, false, LEVELS.normal.top, false, mesh);
    return scene.batches.find(({ count, model }) => count && model?.joints)!.model!;
  };
  const model = frame();
  for (let i = 0; i < model.vertices.length; i += MODEL_FLOATS) expect(Math.abs(model.vertices[i])).toBeLessThanOrEqual(1.07);
  const rest = model.joints!.slice();
  Object.assign(pose, { steer: 0.4, lean: 0.15, spin: 1.2, dive: 0.1 });
  pose.bounce.fill(0.04);
  for (let i = 0; i < 360; i++) {
    step(race, commands);
    frame();
    step(reference, commands);
  }
  expect(frame()).toBe(model);
  expect(model.joints!.slice(0, 12)).not.toEqual(rest.slice(0, 12));
  expect(model.joints!.slice(12, 24)).not.toEqual(rest.slice(12, 24));
  expect(model.joints!.slice(36, 48)).not.toEqual(rest.slice(36, 48));
  expect(race).toEqual(reference);
});

it.each([
  ['paris', 'lame', 'nox'], ['plage', 'comete', 'remi'],
  ['paris', 'frelon', 'croc'], ['plage', 'bulldog', 'bison'],
] as const)('keeps the whole %s race scene within its frame budget', (circuit, bolide, pilote) => {
  const entry = withParts(game, value => ({ paris, plage })[value]);
  const last = KART_MODELS.peek();
  try {
    for (const level of ['high', 'medium'] as const) {
      const peak = (imported: boolean) => {
        KART_MODELS.value = imported ? kartModels : undefined;
        const instance = entry.create(createTestContext({
          seed: 2, meta: entry.meta, options: { circuit, bolide, pilote, tours: '3', conduite: 'pouce' },
        }));
        const scene = new Scene({ view: entry.meta.view, theme: testTheme, reducedMotion: false, level });
        const draw = () => {
          scene.reset();
          instance.render3d!(scene);
        };
        try {
          draw();
          expect(scene.batches.some(({ model, count }) => count && model?.joints)).toBe(imported);
          const peak = sceneStats(scene);
          for (let i = 0; i < 110 && !instance.status.value.includes('Tour 2'); i++) {
            advance(instance, 0.8);
            draw();
            const { triangles, drawCalls } = sceneStats(scene);
            peak.triangles = Math.max(peak.triangles, triangles);
            peak.drawCalls = Math.max(peak.drawCalls, drawCalls);
          }
          expect(instance.status.value).toContain('Tour 2');
          return { triangles: peak.triangles, drawCalls: peak.drawCalls };
        } finally {
          instance.dispose?.();
        }
      };
      const before = peak(false);
      const after = peak(true);
      console.info(circuit, level, { before, after });
      // At high detail the real baked city can already exceed the 60,000-triangle target.
      expect(after.triangles).toBeLessThanOrEqual(level === 'high' ? 100_000 : 60_000);
      expect(after.drawCalls).toBeLessThanOrEqual(40);
    }
  } finally {
    KART_MODELS.value = last;
  }
});

for (const part of [etoile, opera, iles, montmartre, invalides]) it.each([
  ['high', 100_000], ['medium', 60_000], ['low', 35_000], ['plain', 35_000],
] as const)(part.circuit.id + ' finishes the private street race on %s with the downloaded grid', (level, limit) => {
  const before = KART_MODELS.peek();
  const ctx = createTestContext({ seed: 2, meta: game.meta, options: { bolide: 'lame', pilote: 'nox', tours: '3' } });
  const scene = new Scene({ view: { width: 412, height: 915 }, theme: testTheme, reducedMotion: false, level });
  KART_MODELS.value = kartModels;
  const race = game.create({ ...ctx, options: { ...ctx.options, circuit: part.circuit.id }, part });
  try {
    let peak = 0, calls = 0;
    for (let i = 0; i < 360 && !race.outcome.value; i++) {
      scene.reset();
      race.render3d!(scene);
      if (!i) expect(scene.batches.some(({ model, count }) => count && model?.joints)).toBe(true);
      const { triangles, drawCalls } = sceneStats(scene);
      peak = Math.max(peak, triangles);
      calls = Math.max(calls, drawCalls);
      advance(race, 1);
    }
    console.info('loaded', level, peak, calls);
    expect(race.outcome.value?.result).toBe('finished');
    expect(peak).toBeLessThanOrEqual(limit);
    expect(calls).toBeLessThanOrEqual(40);
  } finally {
    race.dispose?.();
    KART_MODELS.value = before;
  }
});

it('starts drawing the loaded grid when the model module arrives after the first frame', () => {
  const before = KART_MODELS.peek();
  const entry = withParts(game, value => ({ paris, plage })[value]);
  const instance = entry.create(createTestContext({ seed: 2, meta: entry.meta,
    options: { circuit: 'paris', bolide: 'comete', pilote: 'nox', tours: '1', conduite: 'pouce' } }));
  const imported = () => {
    scene.reset();
    instance.render3d!(scene);
    return scene.batches.filter(({ model, count }) => count && model?.joints).length;
  };
  try {
    KART_MODELS.value = undefined;
    expect(imported()).toBe(0);
    KART_MODELS.value = kartModels;
    expect(imported()).toBeGreaterThan(0);
  } finally {
    instance.dispose?.();
    KART_MODELS.value = before;
  }
});

it('moves Croc’s tail with his body and turns it into the slide in the same draw', () => {
  const race = start();
  const show = createShow(race, paris);
  const i = 2;
  const mesh = early(scene, i);
  const frame = () => {
    scene.reset();
    scene.begin(camera);
    drawKart(scene, race.karts[i], show.poses[i], 0, false, LEVELS.normal.top, false, mesh);
    return scene.batches.find(({ count, model }) => count && model?.joints)?.model;
  };
  const model = frame()!;
  const rest = model.joints!.slice(15 * 12);
  const pose = show.poses[i];
  pose.lean = 0.17;
  pose.sway = -0.9;
  pose.action = 'slide 3';
  expect(frame()).toBe(model);
  expect(model.joints!.slice(15 * 12)).not.toEqual(rest);
  expect(scene.batches.filter(({ count, model }) => count && model?.joints)).toHaveLength(1);
});

it('keeps both inflatable arms animated when Bras-en-l’Air has a rider without a tail', () => {
  const race = start();
  const show = createShow(race, paris);
  const i = 5;
  scene.reset();
  scene.begin(camera);
  const pose = show.poses[i];
  pose.life.throttle = 0.85;
  drawKart(scene, race.karts[i], pose, 0.3, false, LEVELS.normal.top, false, early(scene, i));
  const joints = scene.batches.find(({ count, model }) => count && model?.joints)?.model?.joints;
  expect(joints).toHaveLength(15 * 12);
  expect(joints!.slice(14 * 12).some(value => value !== 0)).toBe(true);
});
