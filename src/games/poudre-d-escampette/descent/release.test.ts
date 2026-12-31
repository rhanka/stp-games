import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { speak } from '../../../core/i18n';
import { createSession, type RoundEvent } from '../../../core/session';
import { createTutorial } from '../../../core/tutorial';
import { createRecordingRenderer, testTheme } from '../../../core/testing';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { Scene } from '../../../gl3d/scene';
import { setup, VIEW } from '../../../gl3d/testContext';
import { createRecordingRenderer3D, sceneStats } from '../../../gl3d/testing';
import { type Bundle, checkBudgets, findKept, findLaters, findPacks, findParts, type GameWeight } from '../../../pwa/packs';
import alpineLater from '../later';
import createCombe from '../parts/combe';
import * as course from './course';
import { createEffects } from './effects';
import { createHand } from './hand';
import { createLand } from './land';
import { drawMap } from './map';
import { createPanorama } from './panorama';
import { DescentRenderer } from './render';
import { DT, start, type Craft } from './rules';
import { setAlpineLater } from './run';
import { createTracks } from './tracks';
import * as views from './view';

beforeEach(() => setAlpineLater(alpineLater));

afterEach(() => {
  setAlpineLater(undefined);
  speak('fr');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, width: 100, height: 200 } });

it('streams terrain in slices with a steady live GPU buffer count downhill and on three replays', () => {
  const { renderer, calls } = setup(true);
  let live = 0;
  let expected: number | undefined;
  for (let round = 0; round < 4; round++) {
    const land = createLand();
    land.prime(0);
    for (let s = 0; s <= course.LENGTH; s += .8) {
      land.prepare(s, round % 2 === 1);
      renderer.frame(() => {}, r => {
        r.begin(camera);
        land.draw(r, s);
      });
      const created = calls.filter(call => call.name === 'createBuffer').length;
      live += created - calls.filter(call => call.name === 'deleteBuffer').length;
      if (s === 0) expected ??= live;
      expect(live).toBe(expected);
      if (s > 0) expect(created).toBe(0);
      calls.length = 0;
    }
  }
  renderer.dispose();
  expect(calls.filter(call => call.name === 'deleteBuffer')).toHaveLength(expected!);
}, 30_000);

it('spreads a strip across calls and retains a coarser mesh at low quality', () => {
  const land = createLand();
  const r = new Scene({ view: VIEW, theme: testTheme, reducedMotion: false });
  land.prime(0);
  const draw = () => {
    r.begin(camera);
    land.draw(r, 0);
    return r.batches.reduce((total, batch) => total + (batch.model?.indices.length ?? 0), 0);
  };
  const initial = draw();
  for (let i = 0; i < 15; i++) land.prepare(0, true);
  expect(draw()).toBe(initial);
  land.prepare(0, false);
  expect(draw()).toBe(initial);
  for (let i = 0; i < 30; i++) land.prepare(0, false);
  expect(draw()).toBeGreaterThan(initial);
  for (let i = 0; i < 30; i++) land.prepare(0, true);
  expect(draw()).toBe(initial);
});

it('projects old grooves only once', () => {
  const ground = vi.spyOn(course.COMBE_COURSE, 'ground');
  const tracks = createTracks(course.COMBE_COURSE);
  const r = createRecordingRenderer3D();
  const ride = start('skis');
  for (let tick = 0; tick < 75; tick++) tracks.step({ ...ride, tick, s: tick });
  const pose = { position: [0, 0, -75] as const, craft: 'skis' as const, crouch: 0, landing: 0, air: false, edge: 0, heading: 0, pitch: 0, fall: 0 };
  ground.mockClear();
  r.begin(camera);
  tracks.draw(r, { ...ride, tick: 75, s: 75 }, 72, pose);
  expect(ground.mock.calls.length).toBeLessThan(220); // Only the current shadow is projected.
  ground.mockClear();
  tracks.draw(r, { ...ride, tick: 75, s: 75 }, 72, pose);
  expect(ground).not.toHaveBeenCalled();
});

it('crouches while steering with the thumb and never pops after a cancellation followed by hover', () => {
  const hand = createHand();
  const input = (phase: 'down' | 'move' | 'up' | 'cancel', x: number) =>
    hand.input({ type: 'pointer', phase, x, y: 0 }, 1);
  input('down', 0);
  input('move', 60);
  expect(hand.read()).toMatchObject({ steer: expect.any(Number), crouch: true, pop: false });
  input('up', 60);
  expect(hand.read().pop).toBe(true);
  input('down', 0);
  hand.read();
  input('cancel', 0);
  input('move', 1);
  expect(hand.read()).toEqual({ steer: 0, crouch: false, pop: false });
  // One-hand rule: pressing a key ends an active finger touch without triggering a pop.
  input('down', 0);
  input('move', 60);
  expect(hand.read().crouch).toBe(true);
  hand.input({ type: 'action', phase: 'down', action: 'right' }, 1);
  expect(hand.read()).toEqual({ steer: 1, crouch: false, pop: false });
  hand.input({ type: 'action', phase: 'up', action: 'right' }, 1);
});

it('silences contact sounds in the air and in falls, and all loops on pause, finish and disposal', () => {
  const hold = vi.fn();
  const round = createCombe({ options: { vue: '2d' }, random: () => 0, hold });
  round.input({ type: 'action', phase: 'down', action: 'down' });
  for (let i = 0; i < 24; i++) round.update(DT);
  expect(hold).toHaveBeenCalledWith('rolling', expect.any(Number), expect.any(Number));
  round.input({ type: 'action', phase: 'up', action: 'down' });
  hold.mockClear();
  round.update(DT);
  expect(hold.mock.calls.slice(-2).map(([id, gain]) => [id, gain])).toEqual([['rolling', 0], ['tyres', 0]]);
  const silent = () => expect(hold.mock.calls.slice(-3)).toEqual([['wind', 0], ['rolling', 0], ['tyres', 0]]);
  round.pause?.();
  silent();
  expect(round.saves).toBeUndefined();
  speak('en');
  for (let i = 0; i < 10_000 && !round.outcome.value; i++) {
    round.update(DT);
    if (round.status.value === 'Debout dans un instant') expect(hold.mock.calls.at(-1)?.slice(0, 2)).toEqual(['tyres', 0]);
  }
  expect(round.outcome.value?.message).toMatch(/\d+\.\d\s+s/);
  silent();
  hold.mockClear();
  round.dispose();
  silent();
});

it('ignores obsolete saved Combe positions and starts with the chosen equipment', () => {
  const old = 'combe/1/' + JSON.stringify({ ...start('board'), s: 1200, tick: 3600 });
  const fresh = createCombe({ options: { vue: '2d', materiel: 'skis' }, random: () => 0 });
  const loaded = createCombe({ options: { vue: '2d', materiel: 'skis' }, prepared: old, random: () => 0 });
  const a = createRecordingRenderer();
  const b = createRecordingRenderer();
  fresh.render(a);
  loaded.render(b);
  expect(b.calls).toEqual(a.calls);
  expect(b.texts()).toEqual(['40', 'km/h']);
  const [speed, unit] = b.calls.filter(call => call.method === 'text');
  expect(speed.args[1]).toBeLessThan(unit.args[1]);
  expect(speed.args[5]).toMatchObject({ align: 'right' });
  expect(unit.args[5]).toMatchObject({ align: 'left' });
});

it('keeps camera and pose time fixed on repeated paints of one physics step', () => {
  const draw = vi.fn();
  vi.spyOn(views, 'createView').mockReturnValue({ attach() {}, draw, startAssets() {}, reset() {}, step() {}, dispose() {} });
  const round = createCombe({ options: {}, random: () => 0 });
  const r = createRecordingRenderer3D();
  round.render3d!(r);
  round.update(DT);
  round.render3d!(r);
  round.render3d!(r);
  round.pause?.();
  round.render3d!(r);
  expect(draw.mock.calls.map(([, , dt]) => dt)).toEqual([0, DT, 0, 0]);
});

it('shows snow across the slope as well as the corridor, jump and arrival in 2D', () => {
  const r = createRecordingRenderer();
  const ride = { ...start('skis'), s: 545, x: course.centre(545) + 19 };
  drawMap(r, ride, 800, 600, course.COMBE_COURSE);
  expect(r.calls.filter(call => call.method === 'line').length).toBeGreaterThan(50);
  expect(r.calls.filter(call => call.method === 'poly').length).toBeGreaterThan(10);
  const finish = createRecordingRenderer();
  drawMap(finish, { ...ride, s: course.LENGTH - 10 }, 800, 600, course.COMBE_COURSE);
  expect(finish.calls.some(call => call.method === 'poly' && JSON.stringify(call.args).includes('[0.97,0.98,1,1]'))).toBe(true);
});

it('links the alpine shader with wrapped grain gradients and one terrain material page', () => {
  const { sources, renderer } = setup(true, undefined, undefined, VIEW, DescentRenderer);
  const shader = [...sources.values()].join('\n');
  expect(shader).toContain('highp vec2 p = vWorld.xz');
  expect(shader).toContain('textureGrad(grain, fract(uv), dFdx(uv), dFdy(uv))');
  expect(shader).toContain('pow(max(photo.rgb, vec3(1e-6))');
  expect(shader).toContain('mix(fogged, stone, vStone)');
  renderer.dispose();
});

it('retries a failed panorama layer and aborts and closes both decoded images on disposal', async () => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const signals: AbortSignal[] = [];
  const fetch = vi.fn(async (_url: string, { signal }: { signal: AbortSignal }) => {
    signals.push(signal);
    return new Response('photo', { status: signals.length === 1 ? 503 : 200 });
  });
  vi.stubGlobal('fetch', fetch);
  const close = vi.fn();
  const bitmap = vi.fn(async () => ({ close }));
  vi.stubGlobal('createImageBitmap', bitmap);
  const panorama = createPanorama();
  panorama.start();
  await vi.waitFor(() => expect(bitmap).toHaveBeenCalledTimes(1));
  panorama.start();
  expect(fetch).toHaveBeenCalledTimes(2);
  now = 2501;
  panorama.start();
  await vi.waitFor(() => expect(bitmap).toHaveBeenCalledTimes(2));
  panorama.dispose();
  expect(close).toHaveBeenCalledTimes(2);
  expect(signals.every(signal => signal.aborted)).toBe(true);
});

it('trims field() by bottom 64 HUD units in upright and flat viewports and locks reduced-motion camera and particles', () => {
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    const round = createCombe({ options: { vue: '3d', materiel: 'skis' }, random: () => 0 });
    round.fit!({ width, height, wide: width > height, upright: height > width, over: { left: 0, right: 0 } });
    expect(round.field!()).toEqual([0, 0, width, 0, width, height - 64, 0, height - 64]);

    const r2 = createRecordingRenderer({ width, height });
    round.render(r2);
    for (const call of r2.calls.filter((c) => c.method === 'text')) {
      expect(call.args[2] as number).toBeGreaterThan(height * 0.85);
    }

    const r3 = createRecordingRenderer3D({ width, height, reducedMotion: true });
    round.input({ type: 'action', action: 'right', phase: 'down' });
    for (let i = 0; i < 60; i++) round.update(DT);
    const first = [...r3.record(round).camera!.views[0].projection];
    expect(r3.shapes('halo')).toHaveLength(0);
    for (let i = 0; i < 60; i++) round.update(DT);
    const second = [...r3.record(round).camera!.views[0].projection];
    expect(r3.shapes('halo')).toHaveLength(0);
    // Reduced motion locks FOV at 69 deg (constant projection matrix) and 0 deg roll (right vector y = view[4] = 0).
    expect(second).toEqual(first);
    expect(Math.abs(r3.camera!.views[0].view[4])).toBeLessThan(1e-6);
    round.dispose();
  }
});

it('scales spray by surface, triggers wind streaks above 80 km/h, and pauses spray and tracks on rails', () => {
  const countSpray = (s: number, railId: string | null = null) => {
    const effects = createEffects(course.COMBE_COURSE);
    const x = course.centre(s);
    const ride = { ...start('skis'), s, x, y: course.ground(x, s), speed: 25, edge: 0.7, railId };
    for (let i = 0; i < 20; i++) effects.step({ ...ride, tick: i, s: s + i * 0.4 }, false);
    const r = createRecordingRenderer3D();
    const halo = vi.spyOn(r, 'halo');
    r.begin(camera);
    effects.draw(r, { ...ride, s: s + 8 }, s + 4, ride.y + 1.1, x);
    return halo.mock.calls.filter((args) => args[5] !== 'spray').length;
  };
  expect(countSpray(500)).toBeGreaterThan(countSpray(1050) * 5); // powder vs ice at 90 km/h
  expect(countSpray(500, 'rail-1')).toBe(0);

  const countWind = (speedKmh: number) => {
    const effects = createEffects(course.COMBE_COURSE);
    const ride = { ...start('skis'), s: 100, x: course.centre(100), speed: speedKmh / 3.6 };
    const r = createRecordingRenderer3D();
    const halo = vi.spyOn(r, 'halo');
    r.begin(camera);
    effects.draw(r, ride, 96, ride.y + 1.1, ride.x);
    return halo.mock.calls.filter((args) => args[5] === 'spray').length;
  };
  expect(countWind(75)).toBe(0);
  expect(countWind(90)).toBeGreaterThan(0);

  // Tracks pause while on a rail
  const tracks = createTracks(course.COMBE_COURSE);
  const base = start('skis');
  for (let i = 0; i < 10; i++) tracks.step({ ...base, tick: i, s: i * 0.5, railId: 'rail-1' });
  const r = new Scene({ view: VIEW, theme: testTheme, reducedMotion: false });
  r.begin(camera);
  const pose = { position: [0, 0, -5] as const, craft: 'skis' as const, crouch: 0, landing: 0, air: false, edge: 0, heading: 0, pitch: 0, fall: 0 };
  tracks.draw(r, { ...base, tick: 10, s: 5, railId: 'rail-1' }, 2, pose);
  const shadowOnlyTris = sceneStats(r).triangles;
  for (let i = 11; i < 30; i++) tracks.step({ ...base, tick: i, s: i * 0.5, railId: null });
  r.reset();
  r.begin(camera);
  tracks.draw(r, { ...base, tick: 30, s: 15, railId: null }, 12, { ...pose, position: [0, 0, -15] });
  expect(sceneStats(r).triangles).toBeGreaterThan(shadowOnlyTris);
});

it.each<Craft>(['skis', 'board'])('keeps the Bowl within binding draw-call and triangle budgets at medium and low quality on %s', (craft) => {
  const carTris = (detail: 'near' | 'far') => {
    const file = resolve(import.meta.dirname, `assets/sacha-${craft === 'skis' ? 'ski' : 'board'}-${detail}.car`);
    const buf = gunzipSync(readFileSync(file));
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return dv.getUint32(12, true) / 3;
  };
  const nearRiderTris = carTris('near');
  const farRiderTris = carTris('far');
  expect(nearRiderTris).toBeLessThanOrEqual(16_000);
  expect(farRiderTris).toBeLessThanOrEqual(7_000);

  for (const [level, riderTris, maxTris] of [
    ['medium', nearRiderTris, 65_000],
    ['low', farRiderTris, 22_000],
  ] as const) {
    const round = createCombe({ options: { vue: '3d', materiel: craft }, random: () => 0 });
    round.fit!({ width: 390, height: 844, wide: false, upright: true, over: { left: 0, right: 0 } });
    const scene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level });
    // Let initial strips refine to full detail for the active quality level before sampling across the descent.
    for (let i = 0; i < 40; i++) {
      scene.reset();
      round.render3d!(scene);
    }
    let peakCalls = 0;
    let peakTris = 0;
    for (let sample = 0; sample < 60 && !round.outcome.value; sample++) {
      for (let t = 0; t < 90; t++) {
        round.update(DT);
        if (t % 10 === 0) {
          scene.reset();
          round.render3d!(scene);
        }
      }
      scene.reset();
      round.render3d!(scene);
      const { drawCalls, triangles } = sceneStats(scene);
      // Subtract the procedural fallback rider and add the real streamed .car mesh triangles.
      const nonStillTris = triangles - scene.batches.reduce((sum, b) => sum + (b.model && b.count ? (b.count * b.model.indices.length) / 3 : 0), 0);
      const totalWithRider = triangles - nonStillTris + riderTris;
      peakCalls = Math.max(peakCalls, drawCalls);
      peakTris = Math.max(peakTris, totalWithRider);
      expect(drawCalls, `${craft} ${level} sample ${sample}`).toBeLessThanOrEqual(24);
      expect(totalWithRider, `${craft} ${level} sample ${sample}`).toBeLessThanOrEqual(maxTris);
    }
    expect(peakCalls).toBeGreaterThan(0);
    expect(peakTris).toBeGreaterThan(riderTris);
    round.dispose();
  }
});

it('keeps rail, mogul, park and bosses modules out of the Combe import graph', () => {
  const root = resolve(import.meta.dirname, '..');
  const seen = new Set<string>();
  const queue = [resolve(root, 'parts/combe.ts')];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, 'utf8');
    for (const [, spec] of code.matchAll(/^\s*import\s+(?!type\b).*?from\s+['"]([^'"]+)['"]/gm)) {
      if (!spec.startsWith('.')) continue;
      const base = resolve(dirname(file), spec);
      const next = [`${base}.ts`, base].find((p) => existsSync(p) && p.startsWith(root));
      if (next && !seen.has(next)) queue.push(next);
    }
  }
  const rels = [...seen].map((p) => relative(root, p).replaceAll('\\', '/')).sort();
  for (const excluded of [
    'descent/parkRules.ts', 'descent/parkCourse.ts', 'descent/parkDecor.ts', 'descent/parkPart.ts',
    'descent/mogulsRules.ts', 'descent/mogulsCourse.ts', 'descent/bossesPart.ts',
    'stories/park.ts', 'stories/bosses.ts',
  ]) {
    expect(rels, excluded).not.toContain(excluded);
  }
  // No rail/mogul stepping, per-kind scoring, or night-park drawing remains in Combe's shared modules.
  for (const file of ['descent/rules.ts', 'descent/tricks.ts', 'descent/score.ts', 'descent/hud.ts', 'descent/map.ts', 'descent/view.ts', 'descent/snowShader.ts']) {
    const code = readFileSync(resolve(root, file), 'utf8');
    for (const token of ['railBase', 'railHeightAt', 'nightColors', 'mogulBonus', 'mogulDrag', "kind === 'park'", "kind === 'bosses'", 'nightAmb']) {
      expect(code, `${file} should not contain ${token}`).not.toContain(token);
    }
  }
});

it('keeps later.ts disjoint from parts/combe.ts and keeps all 6 alpine art assets inside combe', () => {
  const root = resolve(import.meta.dirname, '..');
  const walk = (entry: string) => {
    const seen = new Set<string>();
    const queue = [resolve(root, entry)];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      if (!file.endsWith('.ts')) continue;
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const [, clause, spec] of code.matchAll(/^\s*(?:import|export)\s+(?!type\b)([^\n;]*?)\s+from\s+['"](\.[^'"]+)['"]/gm)) {
        if (/^\{\s*(?:type\s+\w+(?:\s+as\s+\w+)?\s*,?\s*)*\}$/.test(clause.trim())) continue;
        const base = resolve(dirname(file), spec);
        const next = [`${base}.ts`, base].find((p) => existsSync(p) && p.startsWith(root));
        if (next && !seen.has(next)) queue.push(next);
      }
    }
    return [...seen].map((p) => relative(root, p).replaceAll('\\', '/')).sort();
  };
  const sharedBase = new Set(['maths.ts', 'sculptor.ts', 'sky.ts', 'far3d.ts']);
  const combeGraph = walk('parts/combe.ts');
  const laterGraph = walk('later.ts');
  const overlap = laterGraph.filter((f) => combeGraph.includes(f) && !sharedBase.has(f));
  expect(overlap).toEqual([]);
  for (const deferred of ['later.ts', 'descent/map.ts', 'descent/sacha.ts', 'descent/panorama.ts', 'descent/effects.ts', 'descent/tracks.ts', 'descent/tricks.ts', 'descent/score.ts']) {
    expect(combeGraph, deferred).not.toContain(deferred);
    expect(laterGraph, deferred).toContain(deferred);
  }
  const assets = (list: string[]) => list.filter((f) => !f.endsWith('.ts'));
  expect(assets(combeGraph)).toHaveLength(6);
  expect(assets(laterGraph)).toEqual([]);
  expect(walk('index.ts')).not.toContain('later.ts');
});

it('keeps poudre-d-escampette/later.ts offline in findKept without pulling combe into the app cache', () => {
  const art = [
    'assets/sacha-ski-near-aaaaaaaa.car', 'assets/sacha-ski-far-aaaaaaaa.car',
    'assets/sacha-board-near-aaaaaaaa.car', 'assets/sacha-board-far-aaaaaaaa.car',
    'assets/alpine-ridges-aaaaaaaa.webp', 'assets/alpine-near-aaaaaaaa.webp',
  ];
  const bundle: Bundle = {
    'index.html': { type: 'asset' },
    'assets/index-aaaaaaaa.js': {
      type: 'chunk', isEntry: true, imports: ['assets/core-aaaaaaaa.js'],
      dynamicImports: ['assets/ski-aaaaaaaa.js', 'assets/combe-aaaaaaaa.js', 'assets/later-aaaaaaaa.js', 'assets/descente-aaaaaaaa.js'],
    },
    'assets/core-aaaaaaaa.js': { type: 'chunk' },
    'assets/ski-aaaaaaaa.js': {
      type: 'chunk', facadeModuleId: '/repo/src/games/poudre-d-escampette/index.ts',
      moduleIds: ['/repo/src/games/poudre-d-escampette/index.ts', '/repo/src/games/poudre-d-escampette/maths.ts'],
    },
    'assets/descente-aaaaaaaa.js': {
      type: 'chunk', facadeModuleId: '/repo/src/games/poudre-d-escampette/parts/descente.ts',
      moduleIds: ['/repo/src/games/poudre-d-escampette/parts/descente.ts'],
      imports: ['assets/ski-aaaaaaaa.js'],
    },
    'assets/combe-aaaaaaaa.js': {
      type: 'chunk', facadeModuleId: '/repo/src/games/poudre-d-escampette/parts/combe.ts',
      moduleIds: ['/repo/src/games/poudre-d-escampette/parts/combe.ts', '/repo/src/games/poudre-d-escampette/descent/run.ts'],
      imports: ['assets/ski-aaaaaaaa.js'],
      viteMetadata: { importedCss: new Set(), importedAssets: new Set(art) },
    },
    'assets/later-aaaaaaaa.js': {
      type: 'chunk', facadeModuleId: '/repo/src/games/poudre-d-escampette/later.ts',
      moduleIds: ['/repo/src/games/poudre-d-escampette/later.ts', '/repo/src/games/poudre-d-escampette/descent/map.ts'],
      imports: ['assets/ski-aaaaaaaa.js'],
    },
    ...Object.fromEntries(art.map((a) => [a, { type: 'asset' as const }])),
  };
  const games: readonly GameWeight[] = [{ id: 'poudre-d-escampette', parts: { option: 'mode', first: 'descente' } }];
  const packs = findPacks(bundle, games);
  const laters = findLaters(bundle, ['poudre-d-escampette']);
  const parts = findParts(bundle, games);
  const kept = findKept(bundle, games);
  expect(laters.get('poudre-d-escampette, later')).toEqual(['assets/later-aaaaaaaa.js']);
  expect(parts.get('poudre-d-escampette/combe')).toContain('assets/combe-aaaaaaaa.js');
  expect(kept).toContain('assets/later-aaaaaaaa.js');
  expect(kept).not.toContain('assets/combe-aaaaaaaa.js');
  for (const a of art) expect(kept).not.toContain(a);
  const sizes = new Map<string, number>([
    ['assets/index-aaaaaaaa.js', 5_000], ['assets/core-aaaaaaaa.js', 5_000],
    ['assets/ski-aaaaaaaa.js', 30_000], ['assets/descente-aaaaaaaa.js', 4_000],
    ['assets/combe-aaaaaaaa.js', 13_500], ['assets/later-aaaaaaaa.js', 7_500],
    ...art.map((a) => [a, 75_000] as const),
  ]);
  const report = checkBudgets(10_000, games, packs, sizes, [], [], parts, [], new Map(), [], laters);
  expect(report).toContain('poudre-d-escampette, later');
  expect(report).toContain('poudre-d-escampette/combe');
  expect(report).toContain('alpine artwork');
});

it('starts 3D immediately before later.ts arrives, then attaches deferred modules, and holds 2D/lessons until later.ts resolves', async () => {
  setAlpineLater(undefined);
  let resolveLater!: (m: typeof alpineLater) => void;
  const pending = new Promise<typeof alpineLater>((r) => { resolveLater = r; });
  const deferred = () => pending;

  // 3D round paints frame 0 immediately with fallback rider & HUD before later.ts resolves
  const hold = vi.fn();
  const round3d = createCombe({ options: { vue: '3d', materiel: 'board' }, random: () => 0, hold, later: deferred });
  const r3 = createRecordingRenderer3D({ width: 390, height: 844 });
  round3d.render3d!(r3);
  expect(r3.shapes().length).toBeGreaterThan(0);
  const hud0 = createRecordingRenderer({ width: 390, height: 844 });
  round3d.render(hud0);
  expect(hud0.texts()).toEqual(['40', 'km/h']);

  // Dispose a second round before later.ts resolves: no leak or throw when it arrives
  const earlyDisposed = createCombe({ options: { vue: '3d', materiel: 'skis' }, random: () => 0, later: deferred });
  earlyDisposed.dispose();

  // 2D round waits cleanly while later.ts is pending
  let resolve2d!: (m: typeof alpineLater) => void;
  const round2d = createCombe({ options: { vue: '2d', materiel: 'skis' }, random: () => 0, later: () => new Promise((r) => { resolve2d = r; }) });
  const pre2d = createRecordingRenderer({ width: 390, height: 844 });
  round2d.update(DT);
  round2d.render(pre2d);
  expect(pre2d.calls.filter((c) => c.method === 'poly')).toHaveLength(0);

  // Lesson waits while later.ts is pending, then places rider airborne at lesson:trick
  let resolveLesson!: (m: typeof alpineLater) => void;
  const did: string[] = [];
  const lesson = createCombe({ options: { vue: '2d', materiel: 'board' }, prepared: 'lesson:trick', random: () => 0, did: (a) => did.push(a), later: () => new Promise((r) => { resolveLesson = r; }) });
  lesson.input({ type: 'action', action: 'right', phase: 'down' });
  for (let i = 0; i < 10; i++) lesson.update(DT);
  expect(did).toEqual([]);

  // Resolve later.ts for all rounds
  resolveLater(alpineLater);
  resolve2d(alpineLater);
  resolveLesson(alpineLater);
  await Promise.resolve();
  await Promise.resolve();

  // 3D round now drives audio, trick scoring, and trick HUD callout
  round3d.input({ type: 'action', action: 'down', phase: 'down' });
  for (let i = 0; i < 20; i++) round3d.update(DT);
  round3d.input({ type: 'action', action: 'down', phase: 'up' });
  round3d.update(DT);
  round3d.input({ type: 'action', action: 'primary', phase: 'down' });
  for (let i = 0; i < 55; i++) round3d.update(DT);
  round3d.input({ type: 'action', action: 'primary', phase: 'up' });
  expect(hold).toHaveBeenCalledWith('wind', expect.any(Number), expect.any(Number));
  expect(round3d.score.value).toBeGreaterThan(0);
  const hudTrick = createRecordingRenderer({ width: 390, height: 844 });
  round3d.render(hudTrick);
  expect(hudTrick.texts().some((t) => t.startsWith('+'))).toBe(true);
  round3d.dispose();

  // 2D round now draws the full map and advances
  round2d.update(DT);
  const post2d = createRecordingRenderer({ width: 390, height: 844 });
  round2d.render(post2d);
  expect(post2d.calls.filter((c) => c.method === 'poly').length).toBeGreaterThan(5);
  round2d.dispose();

  // Lesson now runs at lesson:trick and completes 'tricked'
  for (let i = 0; i < 20; i++) lesson.update(DT);
  expect(did).toContain('tricked');
  lesson.dispose();
});

it('holds 3D progression until later.ts arrives so no unfair score is given, and fails the session cleanly when later.ts is refused', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setAlpineLater(undefined);
  let resolveLater!: (m: typeof alpineLater) => void;

  // A 3D round that runs before later.ts arrives must not finish with a fallback 1-star score or drop early tricks.
  const round3d = createCombe({
    options: { vue: '3d', materiel: 'skis' },
    random: () => 0,
    later: () => new Promise((r) => { resolveLater = r; }),
  });
  for (let i = 0; i < 10_000 && !round3d.outcome.value; i++) round3d.update(DT);
  expect(round3d.outcome.value).toBeNull();
  expect(round3d.score.value).toBeNull();

  // Once later.ts arrives, the round runs normally and finishes with real Combe scoring and formatted time outcome.
  resolveLater(alpineLater);
  await Promise.resolve();
  await Promise.resolve();
  for (let i = 0; i < 10_000 && !round3d.outcome.value; i++) round3d.update(DT);
  expect(round3d.outcome.value).toMatchObject({ result: 'won', message: expect.stringMatching(/\d+,\d\s+s/) });
  expect(round3d.outcome.value!.score).toBeGreaterThan(1000);
  expect(round3d.stars!.value).toBeGreaterThanOrEqual(1);
  round3d.dispose();

  // When later.ts is refused, 2D and 3D rounds fail the session (no endless round, no unfair score, standard app failure state).
  const options = [
    { id: 'vue', label: 'Vue', default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
    { id: 'materiel', label: 'Matériel', default: 'skis', choices: [{ value: 'skis', label: 'Skis' }, { value: 'board', label: 'Snowboard' }] },
  ];
  for (const vue of ['2d', '3d'] as const) {
    setAlpineLater(undefined);
    const events: RoundEvent[] = [];
    const hold = vi.fn();
    const mod = {
      meta: { id: 'poudre-d-escampette', title: 'Ski', summary: '', learning: '', rules: [], players: 1 as const, view: VIEW, options, ...createCombe.meta },
      create: createCombe,
      later: () => Promise.reject(new Error('offline')),
    };
    const session = createSession(mod, { policy: { refusal: () => null, record: (e) => events.push(e) }, hold });
    session.start({ vue, materiel: 'skis' });
    expect(session.state.value.phase === 'playing' && Boolean(session.state.value.game.render3d), vue).toBe(vue === '3d');
    await Promise.resolve();
    await Promise.resolve();
    session.tick(DT);
    expect(session.state.value, vue).toEqual({ phase: 'failed' });
    expect(events.at(-1), vue).toMatchObject({ type: 'round-end', outcome: null });
  }

  // A tutorial whose later.ts is refused also fails cleanly so HowToPlay falls back to the rules screen.
  setAlpineLater(undefined);
  const tutorial = createTutorial({
    meta: { id: 'poudre-d-escampette', title: 'Ski', summary: '', learning: '', rules: [], players: 1, view: VIEW, options, ...createCombe.meta },
    create: createCombe,
    later: () => Promise.reject(new Error('offline')),
  }, '2d')!;
  await Promise.resolve();
  await Promise.resolve();
  tutorial.session.tick(DT);
  expect(tutorial.session.state.value).toEqual({ phase: 'failed' });
  tutorial.stop();
});
